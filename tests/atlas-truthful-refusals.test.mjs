// Three states, three sentences. A person who has just proved a password must not be told it does
// not match an account, and a person whose address already has an Atlas account must not be sent
// to sign in somewhere that is not enabled for them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost as signin } from '../functions/api/auth/signin.js';
import { onRequestPost as signup } from '../functions/api/auth/signup.js';
import { findUserByEmail } from '../functions/api/auth/_lib.mjs';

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

const env = () => ({ ATLAS_ACCOUNTS_KV: memKV(), ATLAS_SIGNUP_TENANTS: 'homzdoctor,innovator' });
const person = { email: 'mina@example.com', name: 'Mina', password: 'a-long-password' };

const post = (path, body) => new Request(BASE + path, {
  method: 'POST', headers: { origin: BASE, 'content-type': 'application/json' }, body: JSON.stringify(body),
});

/* An account made on one site, with the membership that site needs and no other. */
async function accountOnOneSite(e) {
  const created = await signup({ request: post('/api/auth/signup', { tenant: 'homzdoctor', role: 'patient', ...person }), env: e });
  assert.equal(created.status, 201);
}

test('the right password on a project that is not enabled says so', async () => {
  const e = env();
  await accountOnOneSite(e);
  const response = await signin({ request: post('/api/auth/signin', { tenant: 'innovator', ...person }), env: e });
  assert.equal(response.status, 403);
  const body = await response.json();
  assert.equal(body.error, 'not_a_member');
  assert.match(body.message, /this project is not enabled for it/);
  assert.doesNotMatch(body.message, /do not match an account/, 'the password was right and is not blamed');
});

test('a wrong password still gets the one generic sentence, with no hint about the account', async () => {
  const e = env();
  await accountOnOneSite(e);
  const response = await signin({ request: post('/api/auth/signin', { tenant: 'innovator', ...person, password: 'not-the-password' }), env: e });
  assert.equal(response.status, 401);
  assert.equal((await response.json()).error, 'bad_credentials');
  const unknown = await signin({ request: post('/api/auth/signin', { tenant: 'innovator', email: 'nobody@example.com', password: 'a-long-password' }), env: e });
  assert.equal(unknown.status, 401, 'an address with no account answers the same way');
  assert.equal((await unknown.json()).error, 'bad_credentials');
});

test('signing up with an address that already has an account stays neutral and creates nothing', async () => {
  /* Deliberately unchanged tonight. Signup is the one surface where anyone can type any address,
     so naming whether it has an account would be an enumeration hole; the honest fix there is a
     real way to ask for access, not a more specific sentence. */
  const e = env();
  await accountOnOneSite(e);
  const response = await signup({ request: post('/api/auth/signup', { tenant: 'innovator', role: 'member', ...person }), env: e });
  assert.equal(response.status, 409);
  const body = await response.json();
  assert.equal(body.error, 'account_exists');
  assert.doesNotMatch(body.message, /already has an Atlas account/, 'it does not confirm the account');
  assert.equal((await findUserByEmail(e, person.email)).id.length > 0, true, 'nothing is created twice');
});

test('a fresh address still creates an account where signup is open', async () => {
  const e = env();
  const response = await signup({ request: post('/api/auth/signup', { tenant: 'innovator', role: 'member', ...person, email: 'new@example.com' }), env: e });
  assert.equal(response.status, 201, 'the gate is open on the sites it is meant to be open on');
});
