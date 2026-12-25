// What the sign-in says, and what it must not say.
//
// Two rules survived every version of this model. A wrong password and an unknown address get the
// same sentence, so the form cannot be used to find out who has an account. And a correct password
// is never told it does not match one: the person proved who they are, and the next question - has
// this site been joined, is this clinician verified - is a different question with its own answer.
import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost as signin } from '../functions/api/auth/signin.js';
import { onRequestPost as signup } from '../functions/api/auth/signup.js';

const BASE = 'https://atlasworkbench.pages.dev';

function memKV() {
  const map = new Map();
  return {
    async get(k) { const e = map.get(k); if (!e) return null; if (e.exp && e.exp <= Date.now()) { map.delete(k); return null; } return e.value; },
    async put(k, v, o = {}) { map.set(k, { value: String(v), exp: o.expirationTtl ? Date.now() + o.expirationTtl * 1000 : 0 }); },
    async delete(k) { map.delete(k); },
    async list({ prefix = '', limit = 1000 } = {}) { return { keys: [...map.keys()].filter((k) => k.startsWith(prefix)).slice(0, limit).map((name) => ({ name })), list_complete: true }; },
  };
}

const env = () => ({ ATLAS_ACCOUNTS_KV: memKV(), ATLAS_ACCOUNTS_DB: memDb(), ATLAS_SIGNUP_TENANTS: 'homzdoctor,innovator,customs' });
const person = { email: 'mina@example.com', name: 'Mina', password: 'a-long-password' };

const post = (path, body) => new Request(BASE + path, {
  method: 'POST', headers: { origin: BASE, 'content-type': 'application/json' }, body: JSON.stringify(body),
});

test('a correct password signs in on a site the account has never used', async () => {
  const e = env();
  const created = await signup({ request: post('/api/auth/signup', { tenant: 'customs', ...person }), env: e });
  assert.equal(created.status, 201);
  const elsewhere = await signin({ request: post('/api/auth/signin', { tenant: 'innovator', email: person.email, password: person.password }), env: e });
  /* One account, six sites, nothing to approve. The answer says which state the account is in
     rather than refusing at the door, because there is no door. */
  assert.equal(elsewhere.status, 200);
  const body = await elsewhere.json();
  assert.equal(body.signed_in, true);
  assert.equal(body.email, person.email);
  assert.match(String(elsewhere.headers.get('set-cookie')), /^atlas_innovator=/, 'a session for the site they are on');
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
  assert.equal(wrong.headers.has('set-cookie'), false);
  assert.equal(unknown.headers.has('set-cookie'), false);
});

test('signing up with an address that already has an account stays neutral and creates nothing', async () => {
  const e = env();
  await signup({ request: post('/api/auth/signup', { tenant: 'customs', ...person }), env: e });
  const again = await signup({ request: post('/api/auth/signup', { tenant: 'innovator', role: 'member', ...person }), env: e });
  assert.equal(again.status, 409);
  const body = await again.json();
  assert.equal(body.error, 'account_exists');
  assert.doesNotMatch(body.message, /already has an Atlas account/, 'it does not confirm the account');
  assert.equal(e.ATLAS_ACCOUNTS_DB.raw.prepare('SELECT COUNT(*) AS n FROM users').get().n, 1);
});

test('two sign-ups for one address at the same time leave exactly one account', async () => {
  const e = env();
  /* The read that checks for an existing account is not what protects this: both requests pass
     it. The database refuses the second INSERT, and the route turns that into the same neutral
     answer, so the race is a race the store wins. */
  const [a, b] = await Promise.all([
    signup({ request: post('/api/auth/signup', { tenant: 'customs', ...person }), env: e }),
    signup({ request: post('/api/auth/signup', { tenant: 'innovator', role: 'member', ...person }), env: e }),
  ]);
  const statuses = [a.status, b.status].sort();
  assert.deepEqual(statuses, [201, 409], 'one creates, one is refused');
  assert.equal(e.ATLAS_ACCOUNTS_DB.raw.prepare('SELECT COUNT(*) AS n FROM users').get().n, 1, 'one account');
  assert.equal(e.ATLAS_ACCOUNTS_DB.raw.prepare('SELECT COUNT(*) AS n FROM site_roles').get().n, 0, 'and no orphaned role row');
});
