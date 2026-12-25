// A doctor's write is authorised by the session and the grant, never by the id in the request.
//
// The audit found a write route that took the case id from the body and never asked whose case it
// was: a clinician granted one case could decide a prescription on any case whose id they held,
// including one in another tenant. That is fixed, and this file is the proof the audit asks for,
// on every write route a clinician can reach rather than only the one that was broken.
//
// Two synthetic doctors, two tenants, two synthetic cases. A's session, B's case id, on each route
// in turn: refused, and B's record byte-identical afterwards. Then the same request with the right
// session, so the test shows a working route and not only a wall.
import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { issueSession, getCase, putCase } from '../functions/api/homz/_lib.mjs';
import { onRequestPost as clinicReview } from '../functions/api/homz/clinic/review.js';
import { onRequestPost as prescription } from '../functions/api/homz/clinic/prescription.js';
import { onRequestPost as sourceReview } from '../functions/api/homz/clinic/source-review.js';
import { onRequestPatch as patientPatch } from '../functions/api/homz/case.js';

const ORIGIN = 'https://synthetic-pilot.example.test';
const A = { id: 'doctor-a', email: 'doctor-a@example.test', name: 'Doctor A', tenant: 'tenant-a' };
const B = { id: 'doctor-b', email: 'doctor-b@example.test', name: 'Doctor B', tenant: 'tenant-b' };
const CASE_A = 'aaaaaaaa-0000-4000-8000-00000000000a';
const CASE_B = 'bbbbbbbb-0000-4000-8000-00000000000b';

function store() {
  const map = new Map();
  return {
    map,
    async get(k, t) {
      if (!map.has(k)) return null;
      const v = map.get(k);
      if (t === 'arrayBuffer') return new TextEncoder().encode(v).buffer;
      return v;
    },
    async put(k, v) { map.set(k, v); },
    async delete(k) { map.delete(k); },
    async list({ prefix = '', limit = 1000 } = {}) {
      return { keys: [...map.keys()].filter((k) => k.startsWith(prefix)).slice(0, limit).map((name) => ({ name })), list_complete: true };
    },
  };
}

const draft = () => ({
  status: 'draft',
  items: [{ drug: 'synthetic medicine', dose: '1', route: 'oral', frequency: 'daily', duration: '1 day', notes: '' }],
  prepared_at: '2026-12-25T09:00:00.000Z', prepared_by: 'synthetic-model',
});

const caseRecord = (id, tenant, extra = {}) => ({
  id, revision: 1, status: 'waiting', clinic_tenant: tenant,
  fixture_class: 'operator_seeded_synthetic',
  intake: { story: 'FICTIONAL', age: '18-64' },
  triage: { level: 'routine', matches: [] },
  story_read: { summary: 'fictional' }, labs: [], completeness: { ok: true },
  prescription: draft(),
  ...extra,
});

async function fixture() {
  const pilot = store();
  const production = store();
  const env = {
    HOMZ_MODE: 'clinic',
    HOMZ_KV: production,
    HOMZ_PILOT_MODE: 'synthetic-only',
    HOMZ_PILOT_KV: pilot,
    HOMZ_PILOT_ORIGIN: ORIGIN,
    HOMZ_CLINICAL_RELEASE: 'synthetic-pilot-only',
    HOMZ_PRESCRIPTION_RELEASE: 'synthetic-pilot-only',
    ATLAS_ACCOUNTS_KV: pilot, ATLAS_ACCOUNTS_DB: memDb(),
    HOMZ_CLINIC_GRANTS: JSON.stringify({ version: 1, grants: [
      { email: A.email, clinicianId: A.id, tenant: A.tenant, cases: [CASE_A] },
      { email: B.email, clinicianId: B.id, tenant: B.tenant, cases: [CASE_B] },
    ] }),
  };
  for (const doctor of [A, B]) {
    pilot.map.set('clinic:' + doctor.email, JSON.stringify({ email: doctor.email, name: doctor.name, epoch: 0, salt: 's', iterations: 1, hash: 'h' }));
  }
  await putCase(env, caseRecord(CASE_A, A.tenant));
  await putCase(env, caseRecord(CASE_B, B.tenant));
  const session = async (doctor) => (await issueSession(env, { email: doctor.email, name: doctor.name, epoch: 0 })).split(';')[0];
  return { pilot, env, cookieA: await session(A), cookieB: await session(B) };
}

const post = (path, body, cookie) => new Request(ORIGIN + path, {
  method: 'POST',
  headers: { origin: ORIGIN, 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
  body: JSON.stringify(body || {}),
});

async function unchanged(f, id, run) {
  const before = JSON.stringify(await getCase(f.env, id));
  const result = await run();
  const after = JSON.stringify(await getCase(f.env, id));
  return { result, same: before === after };
}

test('a prescription decision: A cannot write to B\'s case, and can write to its own', async () => {
  const f = await fixture();
  const theirs = await unchanged(f, CASE_B, () => prescription({ request: post('/api/homz/clinic/prescription', { id: CASE_B, decision: 'approved' }, f.cookieA), env: f.env }));
  assert.equal(theirs.result.status, 404, 'A decided a prescription on B\'s case');
  assert.ok(theirs.same, 'B\'s case changed');

  const own = await unchanged(f, CASE_A, () => prescription({ request: post('/api/homz/clinic/prescription', { id: CASE_A, decision: 'approved' }, f.cookieA), env: f.env }));
  assert.equal(own.result.status, 200, 'the route refused the right doctor too');
  assert.equal((await getCase(f.env, CASE_A)).prescription.status, 'approved');
});

test('a case review: A cannot accept or reject B\'s case', async () => {
  const f = await fixture();
  const theirs = await unchanged(f, CASE_B, () => clinicReview({ request: post('/api/homz/clinic/review', { id: CASE_B, decision: 'approved' }, f.cookieA), env: f.env }));
  assert.equal(theirs.result.status, 404);
  assert.ok(theirs.same);

  const own = await unchanged(f, CASE_A, () => clinicReview({ request: post('/api/homz/clinic/review', { id: CASE_A, decision: 'approved' }, f.cookieA), env: f.env }));
  assert.equal(own.result.status, 200);
});

test('a source review: A cannot reach B\'s fixture by id', async () => {
  const f = await fixture();
  const theirs = await unchanged(f, CASE_B, () => sourceReview({ request: post('/api/homz/clinic/source-review?id=' + CASE_B, { rows: [] }, f.cookieA), env: f.env }));
  assert.equal(theirs.result.status, 404);
  assert.ok(theirs.same);
});

test('a patient write: A\'s session with B\'s case id and no patient token is refused', async () => {
  const f = await fixture();
  const theirs = await unchanged(f, CASE_B, () => patientPatch({
    request: new Request(ORIGIN + '/api/homz/case', {
      method: 'PATCH',
      headers: { origin: ORIGIN, 'content-type': 'application/json', cookie: f.cookieA },
      body: JSON.stringify({ id: CASE_B, intake: { story: 'overwritten by another doctor' } }),
    }),
    env: f.env,
  }));
  assert.equal(theirs.result.status, 404, 'a clinician session wrote to a case it does not hold');
  assert.ok(theirs.same, 'B\'s case changed');
});

test('two tenants: the same id in the other tenant is not the same case', async () => {
  const f = await fixture();
  // B's case id presented by A, and A's case id presented by B, in both directions.
  for (const [cookie, id, tenant] of [[f.cookieA, CASE_B, B.tenant], [f.cookieB, CASE_A, A.tenant]]) {
    const res = await prescription({ request: post('/api/homz/clinic/prescription', { id, decision: 'rejected', note: 'synthetic' }, cookie), env: f.env });
    assert.equal(res.status, 404, 'a session reached a case in ' + tenant);
  }
  assert.equal((await getCase(f.env, CASE_A)).prescription.status, 'draft');
  assert.equal((await getCase(f.env, CASE_B)).prescription.status, 'draft');
});

/* ------------------------------------------------------------ decisions, both conditions */

import { DECISIONS_KEY, rowsForClinician, readDecisions } from '../functions/api/homz/clinic/decisions.js';
import { onRequestGet as decisionsList, onRequestPost as decisionsPost } from '../functions/api/homz/clinic/decisions.js';
import { canonicalDecision } from '../functions/api/homz/clinic/_review-vocabulary.mjs';

const decisionRow = (id, tenant, clinician, extra = {}) => ({
  id, tenant, clinician,
  question_en: 'FICTIONAL question', question_ar: 'سؤال',
  options: [{ value: 'a', label_en: 'A', label_ar: 'أ' }, { value: 'b', label_en: 'B', label_ar: 'ب' }],
  decision: null, history: [], ...extra,
});

async function decisionFixture() {
  const f = await fixture();
  f.pilot.map.set(DECISIONS_KEY, JSON.stringify([
    decisionRow('for-a', A.tenant, A.id),
    decisionRow('for-b', B.tenant, B.id),
    // The same tenant as A, raised for someone else: the second condition.
    decisionRow('for-other-in-a', A.tenant, 'doctor-c'),
    // Nobody named: answerable by nobody, not by everybody.
    { ...decisionRow('unowned', A.tenant, A.id), tenant: undefined, clinician: undefined },
  ]));
  return f;
}

test('a decision row is answerable by its tenant and its doctor, and by nobody else', async () => {
  const f = await decisionFixture();

  const list = await (await decisionsList({ request: new Request(ORIGIN + '/api/homz/clinic/decisions', { headers: { cookie: f.cookieA } }), env: f.env })).json();
  assert.deepEqual(list.decisions.map((d) => d.id), ['for-a'], 'A saw rows that are not A\'s');

  for (const id of ['for-b', 'for-other-in-a', 'unowned']) {
    const res = await decisionsPost({ request: post('/api/homz/clinic/decisions', { id, value: 'a' }, f.cookieA), env: f.env });
    assert.equal(res.status, 404, id + ' was answerable by the wrong doctor');
    assert.equal((await res.json()).error, 'not_found', 'the refusal says which of the three it was');
  }

  // The row is still unanswered: a refusal is not a decision.
  const rows = readDecisions(f.pilot.map.get(DECISIONS_KEY));
  assert.ok(rows.every((r) => !r.decision), 'a refused answer was recorded anyway');

  const own = await decisionsPost({ request: post('/api/homz/clinic/decisions', { id: 'for-a', value: 'a' }, f.cookieA), env: f.env });
  assert.equal(own.status, 200);
  const after = readDecisions(f.pilot.map.get(DECISIONS_KEY)).find((r) => r.id === 'for-a');
  assert.equal(after.decision.value, 'a');
  assert.equal(after.decision.by.id, A.id);
});

test('a row that names neither a tenant nor a doctor is answerable by nobody', () => {
  const rows = readDecisions(JSON.stringify([decisionRow('unowned', undefined, undefined)]));
  assert.deepEqual(rowsForClinician(rows, { clinicianId: A.id, tenant: A.tenant }), []);
  assert.deepEqual(rowsForClinician(rows, { clinicianId: B.id, tenant: B.tenant }), []);
});

test('one vocabulary: the same two answers on both routes, and the older words read as them', () => {
  assert.equal(canonicalDecision('approved'), 'approved');
  assert.equal(canonicalDecision('corrections'), 'corrections');
  // A page written against the reviewer route's older wording still works, and records the same
  // two answers the queue counts.
  assert.equal(canonicalDecision('accepted'), 'approved');
  assert.equal(canonicalDecision('rejected'), 'corrections');
  assert.equal(canonicalDecision('anything else'), null);
});
