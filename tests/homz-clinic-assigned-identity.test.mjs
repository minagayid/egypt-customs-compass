// The clinician page and the reviewer route have to agree about who the clinician is.
//
// They did not: the clinic page's routes resolved the person from a clinic cookie and the old
// clinic: account records, while the reviewer route resolved an account, its `reviewer` role and
// its grant. A reviewer signed in through the account system was refused by the page that exists
// for him, and the same password worked on the account page - filed as #89.
//
// What this holds, from outside the handlers a browser reaches: a reviewer reads a case that is
// stored, the id on his correction is his account id, and the older clinic account still works.
import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

import { issueSession } from '../functions/api/auth/_lib.mjs';
import { issueSession as issueClinicSession } from '../functions/api/homz/_lib.mjs';
import { readAssignedCases } from '../functions/api/homz/clinic/cases.js';
import { onRequestPost as reviewPost } from '../functions/api/homz/clinic/review.js';

const O = 'https://pilot.example.test';
const CASE = 'aaaaaaaa-0000-4000-8000-000000000001';
const ACCOUNT = 'dc2d2768-bee3-40e6-9531-806737c58f68';
const EMAIL = 'reviewer@example.test';
const OLD_EMAIL = 'clinician@example.test';
const TENANT = 'staging-clinic';

function store(seed = {}) {
  const map = new Map(Object.entries(seed));
  return {
    map,
    async get(k) { return map.has(k) ? map.get(k) : null; },
    async put(k, v) { map.set(k, v); },
    async delete(k) { map.delete(k); },
    async list({ prefix = '' } = {}) { return { keys: [...map.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })) }; },
  };
}

const record = () => ({ id: CASE, clinic_tenant: TENANT, revision: 1, status: 'waiting',
  fixture_class: 'operator_seeded_synthetic', intake: { main: 'fictional' }, triage: { level: 'routine', matches: [] } });

const grants = JSON.stringify({ version: 1, grants: [
  { email: EMAIL, clinicianId: ACCOUNT, tenant: TENANT, cases: [CASE] },
  { email: OLD_EMAIL, clinicianId: 'clin-staging-1', tenant: TENANT, cases: [CASE] },
] });

async function fixture() {
  const pilot = store({
    ['case:' + CASE]: JSON.stringify(record()),
    ['clinic:' + OLD_EMAIL]: JSON.stringify({ email: OLD_EMAIL, name: 'Old Clinic Account' }),
    'meta:session_key': 'clinic-secret',
  });
  const accounts = store({
    ['user:' + ACCOUNT]: JSON.stringify({ id: ACCOUNT, email: EMAIL, name: 'Beshoy Gayid', epoch: 0 }),
    ['member:homzdoctor:' + ACCOUNT]: JSON.stringify({ tenant: 'homzdoctor', user_id: ACCOUNT, role: 'reviewer' }),
    'meta:session_key': 'accounts-secret',
  });
  const env = { HOMZ_MODE: 'clinic', HOMZ_PILOT_MODE: 'synthetic-only', HOMZ_PILOT_ORIGIN: O,
    HOMZ_CLINIC_GRANTS: grants, HOMZ_PILOT_KV: pilot, ATLAS_ACCOUNTS_KV: accounts, ATLAS_ACCOUNTS_DB: memDb() };
  const accountCookie = (await issueSession(env, { id: ACCOUNT, email: EMAIL, name: 'Beshoy Gayid' }, 'homzdoctor')).split(';')[0];
  const clinicCookie = (await issueClinicSession(env, { email: OLD_EMAIL, name: 'Old Clinic Account' })).split(';')[0];
  return { env, pilot, accountCookie, clinicCookie };
}

// readAssignedCases takes (env, request) directly; the review route takes the Pages context.
const get = (env, cookie, url) => readAssignedCases(env, new Request(O + url, { method: 'GET', headers: { cookie } }));

const post = (env, cookie, body) => reviewPost({ env,
  request: new Request(O + '/api/homz/clinic/review', { method: 'POST',
    headers: { cookie, 'content-type': 'application/json', origin: O }, body: JSON.stringify(body) }),
  next: () => new Response('delegate', { status: 200 }) });

test('a reviewer signed in through the account system reads the stored case', async () => {
  const { env, accountCookie } = await fixture();
  const response = await get(env, accountCookie, '/api/homz/clinic/cases');
  const body = await response.json();
  assert.equal(response.status, 200, JSON.stringify(body));
  assert.equal(body.clinician.name, 'Beshoy Gayid');
  assert.equal(body.cases.length, 1, 'the reviewer was shown no case');
  assert.equal(body.cases[0].id, CASE);
  assert.equal(body.counts.waiting, 1);
});

test('his account id is what lands on the correction', async () => {
  const { env, pilot, accountCookie } = await fixture();
  const response = await post(env, accountCookie, { id: CASE, decision: 'corrections',
    note: 'the dose line needs the route', corrections: [{ field: 'other', text: 'say how it is taken' }] });
  const body = await response.json();
  assert.equal(response.status, 200, JSON.stringify(body));
  const stored = JSON.parse(pilot.map.get('case:' + CASE));
  assert.equal(stored.review.reviewer.id, ACCOUNT, 'the correction does not carry the account id');
  assert.equal(stored.review.reviewer.role, 'clinician');
  assert.equal(stored.review.reviewer.name, 'Beshoy Gayid');
  assert.ok(!('email' in stored.review.reviewer), 'the review record kept the address');
});

test('the older clinic account still reads and still decides', async () => {
  const { env, pilot, clinicCookie } = await fixture();
  const read = await get(env, clinicCookie, '/api/homz/clinic/cases');
  const body = await read.json();
  assert.equal(read.status, 200, JSON.stringify(body));
  assert.equal(body.cases.length, 1, 'the old clinic account lost its case');
  const response = await post(env, clinicCookie, { id: CASE, decision: 'corrections',
    note: 'still works', corrections: [{ field: 'other', text: 'same rule' }] });
  assert.equal(response.status, 200);
  const stored = JSON.parse(pilot.map.get('case:' + CASE));
  assert.equal(stored.review.reviewer.id, 'clin-staging-1', 'the old account id changed shape');
});

test('a signed-out request still gets nothing', async () => {
  const { env } = await fixture();
  const response = await get(env, '', '/api/homz/clinic/cases');
  assert.equal(response.status, 401, 'a request with no session read the queue');
});

test('a stored case with the older, thinner shape still lists', async () => {
  // The seeded staging fixture was written before the intake shape existed: no intake, no triage,
  // no revision. The queue answered 500 the first time the release layer opened, which took the
  // whole waiting list down for one record. A record is listed as it is, or it is skipped, but it
  // does not break the list.
  const { env, pilot, accountCookie } = await fixture();
  pilot.map.set('case:' + CASE, JSON.stringify({ id: CASE, clinic_tenant: TENANT, status: 'submitted',
    fixture_class: 'operator_seeded_synthetic', synthetic: true, patient_data: false }));
  const response = await get(env, accountCookie, '/api/homz/clinic/cases');
  const body = await response.json();
  assert.equal(response.status, 200, JSON.stringify(body));
  assert.equal(body.cases.length, 1, 'the thin record was dropped from the queue');
  assert.equal(body.cases[0].main, undefined);
  assert.equal(body.cases[0].triage, '');
  assert.equal(body.cases[0].labs_flagged, 0);
});

/* The page's reason for a shut approve control depends on the account, not only on the pilot.
   An invited doctor who reads "approval is not open on this pilot" asks about the product; the
   true answer is that their own licence has not been checked yet. */
test('the queue tells the page whether this account is verified', async () => {
  const { readAssignedCases } = await import('../functions/api/homz/clinic/cases.js');
  const env = {
    HOMZ_MODE: 'clinic',
    HOMZ_CLINICAL_RELEASE: 'on',
    HOMZ_CLINIC_GRANTS: JSON.stringify({ version: 1, grants: [{ email: 'doc@clinic.test', clinicianId: 'user-doc', tenant: 'homzdoctor', cases: [] }] }),
    HOMZ_KV: store(),
    ATLAS_ACCOUNTS_KV: store(), ATLAS_ACCOUNTS_DB: memDb(),
  };
  const user = { id: 'user-doc', email: 'doc@clinic.test', name: 'Doc', org: '', salt: 's', iterations: 1, hash: 'h', epoch: 0, created_at: '2026-12-20T00:00:00.000Z', verified_at: null };
  await env.ATLAS_ACCOUNTS_KV.put('user:user-doc', JSON.stringify(user));

  // Invited: a doctor who signed up and is waiting for the owner.
  await env.ATLAS_ACCOUNTS_KV.put('member:homzdoctor:user-doc', JSON.stringify({ tenant: 'homzdoctor', user_id: 'user-doc', role: 'doctor', status: 'invited', joined_at: '2026-12-20T00:00:00.000Z' }));
  const cookie = (await issueSession(env, user, 'homzdoctor')).split(';')[0];
  const request = () => new Request('https://pilot.example.test/api/homz/clinic/cases', { headers: { cookie } });
  const invited = await (await readAssignedCases(env, request())).json();
  assert.equal(invited.clinician.verified, false, 'an invited doctor must not read as verified');
  assert.equal(invited.clinician.role, 'doctor');

  // Verified: the owner has checked the licence.
  await env.ATLAS_ACCOUNTS_KV.put('member:homzdoctor:user-doc', JSON.stringify({ tenant: 'homzdoctor', user_id: 'user-doc', role: 'doctor', status: 'active', joined_at: '2026-12-20T00:00:00.000Z' }));
  const verified = await (await readAssignedCases(env, request())).json();
  assert.equal(verified.clinician.verified, true);
});
