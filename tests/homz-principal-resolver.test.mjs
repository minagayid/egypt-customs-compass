// The resolver a route calls to turn a request into a person, a tenant, a role and its cases.
//
// The three outcomes have to be three different answers, because a route that cannot tell them
// apart tells a signed-in person to sign in again when the store is down, and tells a stranger the
// service is broken when they simply have no session. "I could not check" is not "you are not
// signed in": the first throws, the second and third are named reasons.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveClinician, assignedClinician } from '../functions/api/homz/clinic/_access.mjs';
import { issueSession, StoreMissing } from '../functions/api/homz/_lib.mjs';
import { issueSession as accountSession } from '../functions/api/auth/_lib.mjs';

const ORIGIN = 'https://synthetic-pilot.example.test';
const CASE_A = 'aaaaaaaa-0000-4000-8000-00000000000a';
const DOCTOR = { id: 'user-doctor-a', email: 'doctor-a@example.test', name: 'Doctor A' };

function store() {
  const map = new Map();
  return {
    map,
    async get(k) { return map.has(k) ? map.get(k) : null; },
    async put(k, v) { map.set(k, v); },
    async delete(k) { map.delete(k); },
    async list({ prefix = '', limit = 1000 } = {}) {
      return { keys: [...map.keys()].filter((k) => k.startsWith(prefix)).slice(0, limit).map((name) => ({ name })), list_complete: true };
    },
  };
}

async function fixture(extra = {}) {
  const pilot = store();
  const env = {
    HOMZ_MODE: 'clinic', HOMZ_KV: store(),
    HOMZ_PILOT_MODE: 'synthetic-only', HOMZ_PILOT_KV: pilot,
    HOMZ_PILOT_ORIGIN: ORIGIN, ATLAS_ACCOUNTS_KV: pilot,
    HOMZ_CLINIC_GRANTS: JSON.stringify({ version: 1, grants: [
      { email: DOCTOR.email, clinicianId: DOCTOR.id, tenant: 'tenant-a', cases: [CASE_A] },
    ] }),
    ...extra,
  };
  pilot.map.set('clinic:' + DOCTOR.email, JSON.stringify({ email: DOCTOR.email, name: DOCTOR.name, epoch: 0 }));
  pilot.map.set('user:' + DOCTOR.id, JSON.stringify({ id: DOCTOR.id, email: DOCTOR.email, name: DOCTOR.name, epoch: 0 }));
  pilot.map.set('member:homzdoctor:' + DOCTOR.id, JSON.stringify({ tenant: 'homzdoctor', user_id: DOCTOR.id, role: 'reviewer', joined_at: '2026-12-20T00:00:00.000Z' }));
  const cookie = (await accountSession(env, { id: DOCTOR.id, email: DOCTOR.email, name: DOCTOR.name, epoch: 0 }, 'homzdoctor')).split(';')[0];
  return { pilot, env, cookie };
}

const request = (cookie) => new Request(ORIGIN + '/api/homz/clinic/cases', { headers: cookie ? { cookie } : {} });

test('a signed-in account resolves to its person, tenant, role and granted ids', async () => {
  const f = await fixture();
  const out = await resolveClinician(f.env, request(f.cookie));
  assert.equal(out.ok, true);
  assert.equal(out.person.email, DOCTOR.email);
  assert.equal(out.person.clinicianId, DOCTOR.id, 'the grant id and the account id agree');
  assert.equal(out.person.tenant, 'tenant-a');
  assert.equal(out.person.role, 'reviewer');
  assert.deepEqual([...out.person.ids], [CASE_A]);
});

test('no session is a named reason, not an exception and not a person', async () => {
  const f = await fixture();
  const out = await resolveClinician(f.env, request(null));
  assert.deepEqual(out, { ok: false, reason: 'no_session' });
});

test('signed in with no grant is a different named reason', async () => {
  const f = await fixture();
  f.pilot.map.set('clinic:' + DOCTOR.email, JSON.stringify({ email: 'nobody@example.test', name: 'Nobody', epoch: 0 }));
  f.env.HOMZ_CLINIC_GRANTS = JSON.stringify({ version: 1, grants: [
    { email: 'someone-else@example.test', clinicianId: 'user-other', tenant: 'tenant-a', cases: [] },
  ] });
  const out = await resolveClinician(f.env, request(f.cookie));
  assert.deepEqual(out, { ok: false, reason: 'no_grant' });
});

test('a store that cannot be read throws, and is not reported as a stranger', async () => {
  const env = { HOMZ_MODE: 'clinic', HOMZ_CLINIC_GRANTS: JSON.stringify({ version: 1, grants: [
    { email: DOCTOR.email, clinicianId: DOCTOR.id, tenant: 'tenant-a', cases: [CASE_A] },
  ] }) };
  // No KV binding at all: the deployment is misconfigured, not the visitor.
  await assert.rejects(() => resolveClinician(env, request('homz_clinic=abc.def')), (error) => error instanceof StoreMissing);
  // And the route-level resolver does not turn it into "signed out" either.
  await assert.rejects(() => assignedClinician(env, request('homz_clinic=abc.def')), (error) => error instanceof StoreMissing);
});

test('the older clinic cookie still resolves, through the same answer', async () => {
  const f = await fixture();
  // A clinic cookie for the same address: the path written before accounts existed.
  const clinicCookie = (await issueSession(f.env, { email: DOCTOR.email, name: DOCTOR.name, epoch: 0 })).split(';')[0];
  f.pilot.map.delete('user:' + DOCTOR.id);
  f.pilot.map.delete('member:homzdoctor:' + DOCTOR.id);
  const out = await resolveClinician(f.env, request(clinicCookie));
  assert.equal(out.ok, true);
  assert.equal(out.person.email, DOCTOR.email);
  assert.equal(out.person.tenant, 'tenant-a');
  assert.deepEqual([...out.person.ids], [CASE_A]);
});
