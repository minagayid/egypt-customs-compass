// The resolver a route calls to turn a request into a person, a tenant, a role and its cases.
//
// The three outcomes have to be three different answers, because a route that cannot tell them
// apart tells a signed-in person to sign in again when the store is down, and tells a stranger the
// service is broken when they simply have no session. "I could not check" is not "you are not
// signed in": the first throws, the second and third are named reasons.
import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveClinician, assignedClinician, mayReview } from '../functions/api/homz/clinic/_access.mjs';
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
    HOMZ_PILOT_ORIGIN: ORIGIN, ATLAS_ACCOUNTS_KV: pilot, ATLAS_ACCOUNTS_DB: memDb(),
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

/* ------------------------------------------------------------ the guard the routes have today */

test('a plain member with a grant is refused by every clinic route, and mayReview is why', async () => {
  /* The resolver answers who is asking and deliberately does not check the role; the route asks
     `mayReview`. This pins the guard where it now lives: a member with a case grant must not read
     the queue, a case, a photograph or the decisions, and the refusal must come from `mayReview`
     rather than from the resolver's silence. The second arm matters as much as the first: the
     accounts written before accounts existed carry role 'clinician', and they must still get in. */
  const f = await fixture();
  const member = { id: 'user-member', email: 'member@example.test', name: 'Member' };
  f.pilot.map.set('clinic:' + member.email, JSON.stringify({ email: member.email, name: member.name, epoch: 0 }));
  f.pilot.map.set('user:' + member.id, JSON.stringify({ id: member.id, email: member.email, name: member.name, epoch: 0 }));
  f.pilot.map.set('member:homzdoctor:' + member.id, JSON.stringify({ tenant: 'homzdoctor', user_id: member.id, role: 'member', joined_at: '2026-12-20T00:00:00.000Z' }));
  f.env.HOMZ_CLINIC_GRANTS = JSON.stringify({ version: 1, grants: [
    { email: DOCTOR.email, clinicianId: DOCTOR.id, tenant: 'tenant-a', cases: [CASE_A] },
    { email: member.email, clinicianId: member.id, tenant: 'tenant-a', cases: [CASE_A] },
  ] });
  f.env.HOMZ_CLINICAL_RELEASE = 'synthetic-pilot-only';
  const memberCookie = (await accountSession(f.env, { id: member.id, email: member.email, name: member.name, epoch: 0 }, 'homzdoctor')).split(';')[0];

  // The resolver says who they are: a member, with a grant - and the role check is not its job.
  const resolved = await resolveClinician(f.env, request(memberCookie));
  assert.equal(resolved.ok, true);
  assert.equal(resolved.person.role, 'member');
  assert.equal(mayReview(resolved.person), false, 'mayReview let a plain member through');
  // The compatibility arm: an account written before accounts existed carries 'clinician'.
  assert.equal(mayReview({ ...resolved.person, role: 'clinician' }), true, 'mayReview locked out the pre-accounts clinician');
  assert.equal(mayReview({ ...resolved.person, role: 'reviewer' }), true);

  const { readAssignedCases } = await import('../functions/api/homz/clinic/cases.js');
  const { readAssignedCase } = await import('../functions/api/homz/clinic/case.js');
  const { readAssignedImage } = await import('../functions/api/homz/clinic/image.js');
  const { listDecisions } = await import('../functions/api/homz/clinic/decisions.js');
  const routes = [
    ['cases', await readAssignedCases(f.env, request(memberCookie))],
    ['case', await readAssignedCase(f.env, new Request(ORIGIN + '/api/homz/clinic/case?id=' + CASE_A, { headers: { cookie: memberCookie } }))],
    ['image', await readAssignedImage(f.env, new Request(ORIGIN + '/api/homz/clinic/image?id=' + CASE_A + '&n=0', { headers: { cookie: memberCookie } }))],
    ['decisions', await listDecisions(f.env, new Request(ORIGIN + '/api/homz/clinic/decisions', { headers: { cookie: memberCookie } }))],
  ];
  for (const [name, res] of routes) {
    assert.ok(res.status === 401 || res.status === 403, name + ' answered a plain member with ' + res.status);
  }
});

test('the pre-accounts clinician arm still reaches the queue', async () => {
  /* The other half of the pin: an account written before accounts existed has no membership role,
     signs in with the clinic cookie, and resolves with role 'clinician'. It must not be refused by
     the same check that refuses a plain member. */
  const f = await fixture();
  const clinicCookie = (await issueSession(f.env, { email: DOCTOR.email, name: DOCTOR.name, epoch: 0 })).split(';')[0];
  // The account path is not available to this person: no homzdoctor membership, no account record.
  f.pilot.map.delete('member:homzdoctor:' + DOCTOR.id);
  f.pilot.map.delete('user:' + DOCTOR.id);
  f.env.HOMZ_CLINICAL_RELEASE = 'synthetic-pilot-only';

  const resolved = await resolveClinician(f.env, request(clinicCookie));
  assert.equal(resolved.ok, true);
  assert.equal(resolved.person.role, 'clinician');
  assert.equal(mayReview(resolved.person), true);

  const { readAssignedCases } = await import('../functions/api/homz/clinic/cases.js');
  const res = await readAssignedCases(f.env, request(clinicCookie));
  assert.equal(res.status, 200, 'the pre-accounts clinician was refused the queue');
});
