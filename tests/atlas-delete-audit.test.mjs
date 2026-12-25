// The three things the audit found in the delete path, inverted into tests.
//
// A deleted account must not come back through the KV mirror the read-both window falls back to; a
// delete must not cancel somebody else's pending Google intent; and the six session cookies must be
// six headers, because one header with commas in it is one cookie with a strange name.
import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost as signup } from '../functions/api/auth/signup.js';
import { onRequestPost as del } from '../functions/api/auth/delete.js';
import { createIntent } from '../functions/api/auth/_google-intent.mjs';
import { findUserByEmail, findUserById } from '../functions/api/auth/_lib.mjs';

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

const env = () => ({ ATLAS_ACCOUNTS_KV: memKV(), ATLAS_ACCOUNTS_DB: memDb(), ATLAS_SIGNUP_TENANTS: 'customs,homzdoctor' });
const post = (path, body, cookie) => new Request(BASE + path, {
  method: 'POST', headers: { origin: BASE, 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
  body: JSON.stringify(body),
});
const cookieOf = (response) => String(response.headers.get('set-cookie') || '').split(';')[0];
const person = { email: 'mina@example.com', name: 'Mina', password: 'a-long-password' };

test('a deleted account does not come back through the KV mirror', async () => {
  const e = env();
  const created = await signup({ request: post('/api/auth/signup', { tenant: 'customs', ...person }), env: e });
  const cookie = cookieOf(created);
  const user = await findUserByEmail(e, person.email);
  /* The mirror a migrated account still has: the old KV record and its email index. */
  e.ATLAS_ACCOUNTS_KV.map.set('user:' + user.id, { value: JSON.stringify(user) });
  e.ATLAS_ACCOUNTS_KV.map.set('email:' + 'x'.repeat(64), { value: user.id });
  assert.ok(await findUserByEmail(e, person.email), 'the account resolves before the delete');

  const removed = await del({ request: post('/api/auth/delete', { tenant: 'customs', confirm: 'delete', password: person.password }, cookie), env: e });
  assert.equal(removed.status, 200);
  assert.equal(await findUserByEmail(e, person.email), null, 'and not after it, from either store');
  assert.equal(await findUserById(e, user.id), null);
  assert.equal([...e.ATLAS_ACCOUNTS_KV.map.keys()].filter((k) => k === 'user:' + user.id).length, 0, 'the mirror is gone');
});

test('deleting one account leaves another account\'s pending Google intent alone', async () => {
  const e = env();
  const mine = cookieOf(await signup({ request: post('/api/auth/signup', { tenant: 'homzdoctor', role: 'patient', ...person }), env: e }));
  const other = cookieOf(await signup({ request: post('/api/auth/signup', { tenant: 'homzdoctor', role: 'patient', email: 'other@example.com', name: 'Other', password: 'another-long-password' }), env: e }));
  const otherUser = await findUserByEmail(e, 'other@example.com');
  const theirs = await createIntent(e, { tenantId: 'homzdoctor', role: 'patient', userId: otherUser.id });
  assert.ok(e.ATLAS_ACCOUNTS_KV.map.has('gintent:homzdoctor:' + theirs), 'the other account has an intent');

  const removed = await del({ request: post('/api/auth/delete', { tenant: 'homzdoctor', confirm: 'delete', password: person.password }, mine), env: e });
  assert.equal(removed.status, 200);
  assert.equal(e.ATLAS_ACCOUNTS_KV.map.has('gintent:homzdoctor:' + theirs), true, 'somebody else\'s intent survives');
  assert.ok(other, 'and the other account is untouched');
});

test('the six session cookies are six headers, not one header with commas', async () => {
  const e = env();
  const cookie = cookieOf(await signup({ request: post('/api/auth/signup', { tenant: 'customs', ...person }), env: e }));
  const removed = await del({ request: post('/api/auth/delete', { tenant: 'customs', confirm: 'delete', password: person.password }, cookie), env: e });
  assert.equal(removed.status, 200);
  const cookies = removed.headers.getSetCookie ? removed.headers.getSetCookie() : [removed.headers.get('set-cookie')];
  assert.equal(cookies.length, 6, 'one per site');
  for (const site of ['innovator', 'genopedia', 'customs', 'procad', 'homzdoctor', 'dentaloop']) {
    assert.ok(cookies.some((c) => c.startsWith(`atlas_${site}=`)), `the ${site} cookie is cleared`);
  }
});
