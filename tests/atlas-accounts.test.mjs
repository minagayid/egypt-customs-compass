// Per-site accounts: one account, one membership per site, one session per site. The tests
// that matter are the ones about separation and about what the store is allowed to hold.
import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost as signup, onRequestGet as signupStatus } from '../functions/api/auth/signup.js';
import { onRequestPost as signin } from '../functions/api/auth/signin.js';
import { onRequestPost as signout } from '../functions/api/auth/signout.js';
import { onRequestGet as me } from '../functions/api/auth/me.js';
import { onRequestPost as event } from '../functions/api/auth/event.js';
import { tenantCounts, findUserByEmail, addMembership } from '../functions/api/auth/_lib.mjs';

const BASE = 'https://atlasworkbench.pages.dev';

function memKV() {
  const map = new Map();
  return {
    map,
    async get(k) { const e = map.get(k); if (!e) return null; if (e.exp && e.exp <= Date.now()) { map.delete(k); return null; } return e.value; },
    async put(k, v, o = {}) { map.set(k, { value: String(v), meta: o.metadata || null, exp: o.expirationTtl ? Date.now() + o.expirationTtl * 1000 : 0 }); },
    async delete(k) { map.delete(k); },
    async list({ prefix = '', limit = 1000 } = {}) { return { keys: [...map.keys()].filter((k) => k.startsWith(prefix)).slice(0, limit).map((name) => ({ name })), list_complete: true }; },
  };
}

// Registration is open in these tests because they exercise the account system itself.
// The gate that closes it in production has its own tests in atlas-signup-gate.test.mjs.
const env = () => ({ ATLAS_ACCOUNTS_KV: memKV(), ATLAS_ACCOUNTS_DB: memDb(), ATLAS_SIGNUP_TENANTS: 'customs,homzdoctor,genopedia' });

const post = (path, body, cookie, headers = {}) => new Request(BASE + path, {
  method: 'POST',
  headers: { origin: BASE, 'content-type': 'application/json', ...(cookie ? { cookie } : {}), ...headers },
  body: JSON.stringify(body),
});
const get = (path, cookie) => new Request(BASE + path, { headers: cookie ? { cookie } : {} });
const cookieOf = (response) => String(response.headers.get('set-cookie') || '').split(';')[0];

const person = { email: 'm@example.com', name: 'Mina', org: 'Atlas', password: 'a-long-password' };

test('a sign-up creates one account, one membership, one session', async () => {
  const e = env();
  const response = await signup({ request: post('/api/auth/signup', { tenant: 'customs', ...person }), env: e });
  assert.equal(response.status, 201);
  const cookie = cookieOf(response);
  assert.match(cookie, /^atlas_customs=/);
  const who = await (await me({ request: get('/api/auth/me?tenant=customs', cookie), env: e })).json();
  assert.equal(who.signed_in, true);
  assert.equal(who.email, person.email);
  assert.equal(who.org, 'Atlas');
});

test('the store holds account and usage fields and nothing that could hold a patient', async () => {
  const e = env();
  /* HomzDoctor offers two signup roles now, so the choice is required rather than defaulted. */
  await signup({ request: post('/api/auth/signup', { tenant: 'homzdoctor', role: 'patient', ...person }), env: e });
  /* The columns are the schema in db/atlas-accounts.sql: a fixed list, so nothing a person types
     can reach the store as a new field. */
  const user = e.ATLAS_ACCOUNTS_DB.raw.prepare('SELECT * FROM users').get();
  assert.deepEqual(Object.keys(user).sort(), [
    'created_at', 'email', 'email_hash', 'epoch', 'hash', 'id', 'iterations', 'name', 'org', 'reset_at', 'salt', 'verified_at',
  ]);
  const memberships = e.ATLAS_ACCOUNTS_DB.raw.prepare('SELECT tenant FROM site_roles').all();
  assert.equal(memberships.length, 1);
  assert.equal(memberships[0].tenant, 'homzdoctor', 'the membership is scoped to the one site');
});

test('signing in to one site does not sign you in to another', async () => {
  const e = env();
  const created = await signup({ request: post('/api/auth/signup', { tenant: 'customs', ...person }), env: e });
  const customsCookie = cookieOf(created);
  const other = await (await me({ request: get('/api/auth/me?tenant=homzdoctor', customsCookie), env: e })).json();
  assert.equal(other.signed_in, false, 'a Customs cookie is nothing at HomzDoctor');
  const same = await (await me({ request: get('/api/auth/me?tenant=customs', customsCookie), env: e })).json();
  assert.equal(same.signed_in, true);
});

test('signing in on a site that has not been joined issues a session and says so', async () => {
  const e = env();
  await signup({ request: post('/api/auth/signup', { tenant: 'customs', ...person }), env: e });
  const second = await signin({ request: post('/api/auth/signin', { tenant: 'procad', email: person.email, password: person.password }), env: e });
  /* The password is right, so this is a sign-in. Whether the account has joined this project is
     the next question, and it is answered in the body rather than by refusing at the door: there
     is no owner to ask, so the person joins from the account page. */
  assert.equal(second.status, 200);
  const body = await second.json();
  assert.equal(body.signed_in, true);
  assert.equal(body.member, false, 'signed in, not yet a member of this site');
  assert.equal(body.role, null);
  assert.match(cookieOf(second), /^atlas_procad=/, 'the session is for the site they signed in on');
  /* Customs has one role, so there is no role row at all: being signed in is being in. */
  assert.deepEqual(e.ATLAS_ACCOUNTS_DB.raw.prepare('SELECT tenant FROM site_roles').all(), []);
});
test('a deliberately granted membership retains access', async () => {
  const e = env();
  await signup({ request: post('/api/auth/signup', { tenant: 'customs', ...person }), env: e });
  const user = await findUserByEmail(e, person.email);
  await addMembership(e, 'procad', user.id);
  const approved = await signin({ request: post('/api/auth/signin', { tenant: 'procad', email: person.email, password: person.password }), env: e });
  assert.equal(approved.status, 200);
  assert.match(cookieOf(approved), /^atlas_procad=/);
});

test('a wrong password and an unknown address give the same answer', async () => {
  const e = env();
  await signup({ request: post('/api/auth/signup', { tenant: 'customs', ...person }), env: e });
  const wrong = await signin({ request: post('/api/auth/signin', { tenant: 'customs', email: person.email, password: 'not-the-password' }), env: e });
  const unknown = await signin({ request: post('/api/auth/signin', { tenant: 'customs', email: 'nobody@example.com', password: 'not-the-password' }), env: e });
  assert.equal(wrong.status, 401);
  assert.equal(unknown.status, 401);
  const a = await wrong.json();
  const b = await unknown.json();
  assert.deepEqual({ error: a.error, message: a.message }, { error: b.error, message: b.message });
});

test('a second sign-up with the same address answers neutrally and creates nothing', async () => {
  const e = env();
  await signup({ request: post('/api/auth/signup', { tenant: 'customs', ...person }), env: e });
  const again = await signup({ request: post('/api/auth/signup', { tenant: 'genopedia', ...person }), env: e });
  assert.equal(again.status, 409);
  const body = await again.json();
  assert.equal(body.error, 'account_exists');
  assert.match(body.message, /already have access to this site, sign in/);
  assert.equal(e.ATLAS_ACCOUNTS_DB.raw.prepare('SELECT COUNT(*) AS n FROM users').get().n, 1);
  assert.equal(e.ATLAS_ACCOUNTS_DB.raw.prepare('SELECT COUNT(*) AS n FROM site_roles').get().n, 0, 'and no second account is created anywhere');
});

test('signing out revokes the session, not just the cookie', async () => {
  const e = env();
  const created = await signup({ request: post('/api/auth/signup', { tenant: 'customs', ...person }), env: e });
  const cookie = cookieOf(created);
  const out = await signout({ request: post('/api/auth/signout?tenant=customs', {}, cookie), env: e });
  assert.equal(out.status, 200);
  assert.equal((await out.json()).revoked, true);
  const replay = await (await me({ request: get('/api/auth/me?tenant=customs', cookie), env: e })).json();
  assert.equal(replay.signed_in, false, 'the same cookie replayed after a sign-out gets nothing');
});

test('usage is recorded as a fixed kind, and free text is refused', async () => {
  const e = env();
  const created = await signup({ request: post('/api/auth/signup', { tenant: 'customs', ...person }), env: e });
  const cookie = cookieOf(created);
  const good = await event({ request: post('/api/auth/event', { tenant: 'customs', kind: 'estimate' }, cookie), env: e });
  assert.equal(good.status, 201);
  const freeText = await event({ request: post('/api/auth/event', { tenant: 'customs', kind: 'patient has a fever' }, cookie), env: e });
  assert.equal(freeText.status, 400);
  const wrongTenantKind = await event({ request: post('/api/auth/event', { tenant: 'customs', kind: 'intake' }, cookie), env: e });
  assert.equal(wrongTenantKind.status, 400, 'a HomzDoctor action is not a Customs action');
  const signedOut = await event({ request: post('/api/auth/event', { tenant: 'customs', kind: 'estimate' }, null), env: e });
  assert.equal(signedOut.status, 401);
});

test('counts are per site, and the numbers are the ones a YC form would quote', async () => {
  const e = env();
  const created = await signup({ request: post('/api/auth/signup', { tenant: 'customs', ...person }), env: e });
  const cookie = cookieOf(created);
  await event({ request: post('/api/auth/event', { tenant: 'customs', kind: 'estimate' }, cookie), env: e });
  await event({ request: post('/api/auth/event', { tenant: 'customs', kind: 'estimate' }, cookie), env: e });
  await event({ request: post('/api/auth/event', { tenant: 'customs', kind: 'worksheet' }, cookie), env: e });
  const customs = await tenantCounts(e, 'customs');
  assert.equal(customs.members, 1);
  assert.deepEqual(customs.events, { estimate: 2, worksheet: 1 });
  const procad = await tenantCounts(e, 'procad');
  assert.equal(procad.members, 0);
  assert.deepEqual(procad.events, {});
});

test('with no account store bound, nothing is served and nothing is written', async () => {
  // The gate is open here so the request reaches the storage check behind it: a closed
  // gate answers 403 without revealing whether the store exists, which is the right order.
  const e = { ATLAS_SIGNUP_TENANTS: 'customs,homzdoctor,genopedia' };
  const response = await signup({ request: post('/api/auth/signup', { tenant: 'customs', ...person }), env: e });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error, 'storage_unavailable');
});

test('the sign-up status endpoint tells a page whether the visitor is already signed in', async () => {
  const e = env();
  const before = await (await signupStatus({ request: get('/api/auth/signup?tenant=customs'), env: e })).json();
  assert.equal(before.signed_in, false);
  const created = await signup({ request: post('/api/auth/signup', { tenant: 'customs', ...person }), env: e });
  const after = await (await signupStatus({ request: get('/api/auth/signup?tenant=customs', cookieOf(created)), env: e })).json();
  assert.equal(after.signed_in, true);
  assert.equal(after.email, person.email);
});

test('an account can be found by address and the lookup is by hash, not by a plaintext key', async () => {
  const e = env();
  await signup({ request: post('/api/auth/signup', { tenant: 'customs', ...person }), env: e });
  const found = await findUserByEmail(e, person.email.toUpperCase());
  assert.equal(found.email, person.email, 'the address is normalised before the lookup');
  const keys = [...e.ATLAS_ACCOUNTS_KV.map.keys()];
  assert.ok(!keys.some((k) => k.includes(person.email)), 'no key contains the address itself');
});
