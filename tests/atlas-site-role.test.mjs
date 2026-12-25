// The side a person is on, chosen by them from the account page.
//
// A role decides what an account sees, so it is theirs to say - among the roles a person may take.
// A reviewer is appointed by the owner, and this route refuses to overwrite an appointment.
import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost as signup } from '../functions/api/auth/signup.js';
import { onRequestPost as role } from '../functions/api/auth/role.js';
import { onRequestPost as signin } from '../functions/api/auth/signin.js';
import { getSiteRole } from '../functions/api/auth/_lib.mjs';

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

const env = () => ({ ATLAS_ACCOUNTS_KV: memKV(), ATLAS_ACCOUNTS_DB: memDb(), ATLAS_SIGNUP_TENANTS: 'dentaloop,homzdoctor,customs' });
const post = (path, body, cookie) => new Request(BASE + path, {
  method: 'POST', headers: { origin: BASE, 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
  body: JSON.stringify(body),
});
const cookieOf = (response) => String(response.headers.get('set-cookie') || '').split(';')[0];
const person = { email: 'mina@example.com', name: 'Mina', password: 'a-long-password' };

test('a DentaLoop account can move from clinic to lab, from the page', async () => {
  const e = env();
  const created = await signup({ request: post('/api/auth/signup', { tenant: 'dentaloop', role: 'clinic', ...person }), env: e });
  assert.equal(created.status, 201);
  const cookie = cookieOf(created);
  const changed = await role({ request: post('/api/auth/role', { tenant: 'dentaloop', role: 'lab' }, cookie), env: e });
  assert.equal(changed.status, 200);
  assert.deepEqual(await changed.json(), { tenant: 'dentaloop', role: 'lab', status: 'active' });
});

test('choosing doctor needs a licence, and lands unverified', async () => {
  const e = env();
  const created = await signup({ request: post('/api/auth/signup', { tenant: 'homzdoctor', role: 'patient', ...person }), env: e });
  const cookie = cookieOf(created);
  const noLicence = await role({ request: post('/api/auth/role', { tenant: 'homzdoctor', role: 'doctor' }, cookie), env: e });
  assert.equal(noLicence.status, 400);
  assert.equal((await noLicence.json()).error, 'licence_required');
  const withLicence = await role({
    request: post('/api/auth/role', { tenant: 'homzdoctor', role: 'doctor', licence_no: 'EG-DERM-12345', licence_country: 'Egypt' }, cookie), env: e,
  });
  assert.equal(withLicence.status, 200);
  const body = await withLicence.json();
  assert.equal(body.role, 'doctor');
  assert.equal(body.status, 'invited', 'a doctor is a claim until the owner checks the licence');
});

test('a reviewer cannot be chosen, and an appointed role cannot be overwritten', async () => {
  const e = env();
  const created = await signup({ request: post('/api/auth/signup', { tenant: 'homzdoctor', role: 'patient', ...person }), env: e });
  const cookie = cookieOf(created);
  const reviewer = await role({ request: post('/api/auth/role', { tenant: 'homzdoctor', role: 'reviewer' }, cookie), env: e });
  assert.equal(reviewer.status, 400, 'a reviewer is appointed, never chosen');

  /* The owner appoints a reviewer; the page must not be able to turn that back into a patient. */
  const user = e.ATLAS_ACCOUNTS_DB.raw.prepare('SELECT id FROM users').get();
  e.ATLAS_ACCOUNTS_DB.raw.prepare("UPDATE site_roles SET role = 'reviewer', status = 'active' WHERE user_id = ?").run(user.id);
  const downgrade = await role({ request: post('/api/auth/role', { tenant: 'homzdoctor', role: 'patient' }, cookie), env: e });
  assert.equal(downgrade.status, 403);
  assert.equal((await downgrade.json()).error, 'role_appointed');
  assert.equal((await getSiteRole(e, 'homzdoctor', user.id)).role, 'reviewer', 'the appointment stands');
});

test('a site with one role has nothing to choose, and a signed-out page cannot choose at all', async () => {
  const e = env();
  const created = await signup({ request: post('/api/auth/signup', { tenant: 'customs', ...person }), env: e });
  const cookie = cookieOf(created);
  const oneRole = await role({ request: post('/api/auth/role', { tenant: 'customs', role: 'member' }, cookie), env: e });
  assert.equal(oneRole.status, 404);
  assert.equal((await oneRole.json()).error, 'one_role');
  const anonymous = await role({ request: post('/api/auth/role', { tenant: 'dentaloop', role: 'lab' }), env: e });
  assert.equal(anonymous.status, 401);
});

test('the choice survives a sign-out and a sign-in, because it is the account, not the session', async () => {
  const e = env();
  const created = await signup({ request: post('/api/auth/signup', { tenant: 'dentaloop', role: 'clinic', ...person }), env: e });
  await role({ request: post('/api/auth/role', { tenant: 'dentaloop', role: 'lab' }, cookieOf(created)), env: e });
  const again = await signin({ request: post('/api/auth/signin', { tenant: 'dentaloop', email: person.email, password: person.password }), env: e });
  assert.equal(again.status, 200);
  assert.equal((await again.json()).role, 'lab');
});
