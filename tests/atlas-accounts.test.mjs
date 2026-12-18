// Per-site accounts: one account, one membership per site, one session per site. The tests
// that matter are the ones about separation and about what the store is allowed to hold.
import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost as signup, onRequestGet as signupStatus } from '../functions/api/auth/signup.js';
import { onRequestPost as signin } from '../functions/api/auth/signin.js';
import { onRequestPost as signout } from '../functions/api/auth/signout.js';
import { onRequestGet as me } from '../functions/api/auth/me.js';
import { onRequestPost as event } from '../functions/api/auth/event.js';
import { tenantCounts, findUserByEmail, addMembership, sessionKey, SESSION_SECONDS } from '../functions/api/auth/_lib.mjs';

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
const env = () => ({ ATLAS_ACCOUNTS_KV: memKV(), ATLAS_SIGNUP: 'on' });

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
  assert.match(response.headers.get('set-cookie'), /HttpOnly; Secure; SameSite=Lax/);
  assert.match(response.headers.get('set-cookie'), new RegExp('Max-Age=' + SESSION_SECONDS));
  const cookie = cookieOf(response);
  assert.match(cookie, /^atlas_customs=/);
  const who = await (await me({ request: get('/api/auth/me?tenant=customs', cookie), env: e })).json();
  assert.equal(who.signed_in, true);
  assert.equal(who.email, person.email);
  assert.equal(who.org, 'Atlas');
});

test('the store holds account and usage fields and nothing that could hold a patient', async () => {
  const e = env();
  await signup({ request: post('/api/auth/signup', { tenant: 'homzdoctor', ...person }), env: e });
  const userKey = [...e.ATLAS_ACCOUNTS_KV.map.keys()].find((k) => k.startsWith('user:'));
  const user = JSON.parse(e.ATLAS_ACCOUNTS_KV.map.get(userKey).value);
  assert.deepEqual(Object.keys(user).sort(), [
    'created_at', 'email', 'epoch', 'hash', 'id', 'iterations', 'name', 'org', 'salt', 'verified_at',
  ]);
  const memberKeys = [...e.ATLAS_ACCOUNTS_KV.map.keys()].filter((k) => k.startsWith('member:'));
  assert.equal(memberKeys.length, 1);
  assert.ok(memberKeys[0].startsWith('member:homzdoctor:'), 'the membership is scoped to the one site');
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

test('a second site requires an owner-provisioned membership and reuses the identity', async () => {
  const e = env();
  await signup({ request: post('/api/auth/signup', { tenant: 'customs', ...person }), env: e });
  const form = { tenant: 'procad', email: person.email, password: person.password };
  const blocked = await signin({ request: post('/api/auth/signin', form), env: e });
  assert.equal(blocked.status, 403);
  assert.equal(blocked.headers.get('set-cookie'), null);
  assert.equal((await blocked.json()).error, 'membership_required');
  assert.equal((await tenantCounts(e, 'procad')).members, 0);
  await addMembership(e, 'procad', (await findUserByEmail(e, person.email)).id);
  const second = await signin({ request: post('/api/auth/signin', form), env: e });
  assert.equal(second.status, 200);
  const procadCookie = cookieOf(second);
  assert.match(procadCookie, /^atlas_procad=/);
  const who = await (await me({ request: get('/api/auth/me?tenant=procad', procadCookie), env: e })).json();
  assert.equal(who.signed_in, true);
  const members = [...e.ATLAS_ACCOUNTS_KV.map.keys()].filter((k) => k.startsWith('member:'));
  assert.equal(members.length, 2, 'one account, two memberships');
  const users = [...e.ATLAS_ACCOUNTS_KV.map.keys()].filter((k) => k.startsWith('user:'));
  assert.equal(users.length, 1, 'still one account');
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
  assert.match(body.message, /ask the Atlas owner for access/);
  assert.equal([...e.ATLAS_ACCOUNTS_KV.map.keys()].filter((k) => k.startsWith('user:')).length, 1);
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
  const e = { ATLAS_SIGNUP: 'on' };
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

test('an existing session over the new absolute cap is invalid', async () => {
  const e = env();
  const created = await signup({ request: post('/api/auth/signup', { tenant: 'customs', ...person }), env: e });
  const cookie = cookieOf(created);
  const [entry] = [...e.ATLAS_ACCOUNTS_KV.map].filter(([k]) => k.startsWith('session:'));
  const session = JSON.parse(entry[1].value);
  session.created_at = new Date(Date.now() - SESSION_SECONDS * 1000 - 60000).toISOString();
  await e.ATLAS_ACCOUNTS_KV.put(sessionKey('customs', session.sid), JSON.stringify(session));
  const response = await me({ request: get('/api/auth/me?tenant=customs', cookie), env: e });
  assert.equal((await response.json()).signed_in, false);
});
