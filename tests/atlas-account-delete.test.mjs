// Deleting an account, by the person who owns it.
//
// The test that matters is not that the row goes: it is that nothing is left that names the person
// - no session on any site, no role, no provider link, no usage record - and that a delete cannot
// happen by a stray click or a wrong password.
import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost as signup } from '../functions/api/auth/signup.js';
import { onRequestPost as signin } from '../functions/api/auth/signin.js';
import { onRequestPost as del } from '../functions/api/auth/delete.js';
import { onRequestGet as me } from '../functions/api/auth/me.js';
import { onRequestPost as event } from '../functions/api/auth/event.js';

const BASE = 'https://atlasworkbench.pages.dev';

function memKV() {
  const map = new Map();
  return {
    map,
    async get(k) { const e = map.get(k); if (!e) return null; if (e.exp && e.exp <= Date.now()) { map.delete(k); return null; } return e.value; },
    async put(k, v, o = {}) { map.set(k, { value: String(v), exp: o.expirationTtl ? Date.now() + o.expirationTtl * 1000 : 0 }); },
    async delete(k) { map.delete(k); },
    async list({ prefix = '', limit = 1000 } = {}) { return { keys: [...map.keys()].filter((k) => k.startsWith(prefix)).slice(0, limit).map((name) => ({ name })), list_complete: true }; },
  };
}

const env = () => ({ ATLAS_ACCOUNTS_KV: memKV(), ATLAS_ACCOUNTS_DB: memDb(), ATLAS_SIGNUP_TENANTS: 'customs,homzdoctor,dentaloop' });
const post = (path, body, cookie) => new Request(BASE + path, {
  method: 'POST', headers: { origin: BASE, 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
  body: JSON.stringify(body),
});
const get = (path, cookie) => new Request(BASE + path, { headers: cookie ? { cookie } : {} });
const cookieOf = (response) => String(response.headers.get('set-cookie') || '').split(';')[0];
const person = { email: 'mina@example.com', name: 'Mina', password: 'a-long-password' };
const counts = (e) => ({
  users: e.ATLAS_ACCOUNTS_DB.raw.prepare('SELECT COUNT(*) AS n FROM users').get().n,
  roles: e.ATLAS_ACCOUNTS_DB.raw.prepare('SELECT COUNT(*) AS n FROM site_roles').get().n,
  links: e.ATLAS_ACCOUNTS_DB.raw.prepare('SELECT COUNT(*) AS n FROM provider_links').get().n,
});

test('a wrong word or a wrong password removes nothing', async () => {
  const e = env();
  const created = await signup({ request: post('/api/auth/signup', { tenant: 'customs', ...person }), env: e });
  const cookie = cookieOf(created);
  const noWord = await del({ request: post('/api/auth/delete', { tenant: 'customs', password: person.password }, cookie), env: e });
  assert.equal(noWord.status, 400);
  assert.equal((await noWord.json()).error, 'confirm_required');
  const wrongWord = await del({ request: post('/api/auth/delete', { tenant: 'customs', confirm: 'yes', password: person.password }, cookie), env: e });
  assert.equal(wrongWord.status, 400);
  const wrongPassword = await del({ request: post('/api/auth/delete', { tenant: 'customs', confirm: 'delete', password: 'not-the-password' }, cookie), env: e });
  assert.equal(wrongPassword.status, 403);
  assert.equal((await wrongPassword.json()).error, 'bad_password');
  assert.deepEqual(counts(e), { users: 1, roles: 0, links: 0 }, 'nothing was removed');
});

test('the account, its roles, its links, its sessions and its usage records all go', async () => {
  const e = env();
  const created = await signup({ request: post('/api/auth/signup', { tenant: 'homzdoctor', role: 'doctor', licence_no: 'EG-1', licence_country: 'Egypt', ...person }), env: e });
  const homzCookie = cookieOf(created);
  const elsewhere = await signin({ request: post('/api/auth/signin', { tenant: 'customs', email: person.email, password: person.password }), env: e });
  const customsCookie = cookieOf(elsewhere);
  await event({ request: post('/api/auth/event', { tenant: 'customs', kind: 'estimate' }, customsCookie), env: e });
  assert.deepEqual(counts(e), { users: 1, roles: 1, links: 0 });

  const removed = await del({ request: post('/api/auth/delete', { tenant: 'homzdoctor', confirm: 'delete', password: person.password }, homzCookie), env: e });
  assert.equal(removed.status, 200);
  const body = await removed.json();
  assert.equal(body.deleted, true);
  assert.equal(body.removed.roles, 1);
  assert.equal(body.removed.sessions, 2, 'both sites, not just the one the delete was made from');
  assert.equal(body.removed.events, 1);
  assert.match(body.survives, /counts of people/i, 'and what is left is named');

  assert.deepEqual(counts(e), { users: 0, roles: 0, links: 0 });
  const afterHomz = await (await me({ request: get('/api/auth/me?tenant=homzdoctor', homzCookie), env: e })).json();
  const afterCustoms = await (await me({ request: get('/api/auth/me?tenant=customs', customsCookie), env: e })).json();
  assert.equal(afterHomz.signed_in, false, 'the cookie from this site is dead');
  assert.equal(afterCustoms.signed_in, false, 'and so is the one from the other site');
  assert.equal([...e.ATLAS_ACCOUNTS_KV.map.keys()].filter((k) => k.startsWith('event:')).length, 0, 'no usage record names the account');
});

test('an account with no password proves itself with its address instead', async () => {
  const e = env();
  const created = await signup({ request: post('/api/auth/signup', { tenant: 'customs', ...person }), env: e });
  const cookie = cookieOf(created);
  /* The shape a Google-only account has: no salt, no hash. */
  e.ATLAS_ACCOUNTS_DB.raw.prepare('UPDATE users SET salt = NULL, hash = NULL').run();
  const noAddress = await del({ request: post('/api/auth/delete', { tenant: 'customs', confirm: 'delete' }, cookie), env: e });
  assert.equal(noAddress.status, 400);
  assert.equal((await noAddress.json()).error, 'email_required');
  const wrongAddress = await del({ request: post('/api/auth/delete', { tenant: 'customs', confirm: 'delete', email: 'someone@else.com' }, cookie), env: e });
  assert.equal(wrongAddress.status, 400);
  const right = await del({ request: post('/api/auth/delete', { tenant: 'customs', confirm: 'delete', email: person.email }, cookie), env: e });
  assert.equal(right.status, 200);
  assert.deepEqual(counts(e), { users: 0, roles: 0, links: 0 });
});

test('a signed-out request deletes nothing', async () => {
  const e = env();
  await signup({ request: post('/api/auth/signup', { tenant: 'customs', ...person }), env: e });
  const anonymous = await del({ request: post('/api/auth/delete', { tenant: 'customs', confirm: 'delete', password: person.password }), env: e });
  assert.equal(anonymous.status, 401);
  assert.deepEqual(counts(e), { users: 1, roles: 0, links: 0 });
});
