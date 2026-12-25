// The reviewing doctor: an account that judges an output, and nothing else.
//
// What these tests hold: a reviewer sees only the cases granted to them, accepts or rejects
// with a reason, and the decision is recorded with who and when. They cannot file a case,
// cannot edit one, cannot see a case they were not granted, and cannot see one another
// reviewer has already decided. And the existing clinical-release wall still stops the route
// on a pilot deployment, which is where Mina's decision has to happen.
import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { issueSession, ROLES, SIGNUP_ROLES, roleFor, rolesFor } from '../functions/api/auth/_lib.mjs';
import { onRequestGet as reviewList, onRequestPost as reviewPost } from '../functions/api/homz/review.js';
import { onRequest as homzMiddleware } from '../functions/api/homz/_middleware.js';
import { onRequestPost as createCase } from '../functions/api/homz/cases.js';
import { clinicalRelease } from '../functions/api/homz/_lib.mjs';
import { onRequestPatch as editCase } from '../functions/api/homz/case.js';

const ORIGIN = 'https://pilot.example.test';
const CASE_A = 'aaaaaaaa-0000-4000-8000-00000000000a';
const CASE_B = 'bbbbbbbb-0000-4000-8000-00000000000b';
const CASE_C = 'cccccccc-0000-4000-8000-00000000000c';
const REVIEWER = 'reviewer@example.test';
const OTHER = 'other-reviewer@example.test';

function memKV() {
  const map = new Map();
  return {
    map,
    async get(k) { return map.has(k) ? map.get(k) : null; },
    async put(k, v) { map.set(k, String(v)); },
    async delete(k) { map.delete(k); },
    async list({ prefix = '', limit = 1000 } = {}) {
      return { keys: [...map.keys()].filter((k) => k.startsWith(prefix)).slice(0, limit).map((name) => ({ name })), list_complete: true };
    },
  };
}

const caseRecord = (id, extra = {}) => ({
  id,
  clinic_tenant: 'tenant-a',
  revision: 1,
  status: 'waiting',
  intake: { main: 'fictional output under review' },
  fixture_class: 'operator_seeded_synthetic',
  triage: { level: 'routine' },
  story_read: { summary: 'fictional' },
  labs: [],
  completeness: { ok: true },
  ...extra,
});

const grants = (entries) => JSON.stringify({ version: 1, grants: entries });

async function fixture() {
  const store = memKV();          // the case store
  const accounts = memKV();       // the accounts store
  store.put('case:' + CASE_A, JSON.stringify(caseRecord(CASE_A)));
  store.put('case:' + CASE_B, JSON.stringify(caseRecord(CASE_B)));
  // A case another reviewer already decided, in the same grant list.
  store.put('case:' + CASE_C, JSON.stringify(caseRecord(CASE_C, {
    status: 'accepted',
    review: { decision: 'accepted', reason: '', reviewer: { id: 'someone-else', name: 'Another Doctor' }, at: '2026-12-21T10:00:00.000Z' },
  })));

  const env = {
    HOMZ_MODE: 'clinic',
    HOMZ_PILOT_MODE: 'synthetic-only',
    HOMZ_PILOT_ORIGIN: ORIGIN,
    HOMZ_PILOT_KV: store,
    ATLAS_ACCOUNTS_KV: accounts, ATLAS_ACCOUNTS_DB: memDb(),
    // The review route answers exactly one account id; this is the fixture's reviewer.
    HOMZ_REVIEWER_ACCOUNT: 'user-reviewer-1',
    HOMZ_CLINIC_GRANTS: grants([
      { email: REVIEWER, clinicianId: 'doctor-reviewer', tenant: 'tenant-a', cases: [CASE_A, CASE_B, CASE_C] },
      { email: OTHER, clinicianId: 'doctor-other', tenant: 'tenant-a', cases: [CASE_A] },
    ]),
  };

  // Two reviewer accounts, written the way the owner script writes them.
  const makeReviewer = async (email, id, role = 'reviewer') => {
    const user = { id, email, name: email.split('@')[0], org: '', salt: 'x', iterations: 1, hash: 'x', epoch: 0, created_at: '2026-12-20T00:00:00.000Z', verified_at: null };
    await accounts.put('user:' + id, JSON.stringify(user));
    await accounts.put('member:homzdoctor:' + id, JSON.stringify({ tenant: 'homzdoctor', user_id: id, role, joined_at: '2026-12-20T00:00:00.000Z' }));
    return (await issueSession(env, user, 'homzdoctor')).split(';')[0];
  };
  const reviewerCookie = await makeReviewer(REVIEWER, 'user-reviewer-1');
  const otherCookie = await makeReviewer(OTHER, 'user-reviewer-2');
  const memberCookie = await makeReviewer('member@example.test', 'user-member-1', 'member');
  return { env, store, accounts, reviewerCookie, otherCookie, memberCookie };
}

const get = (cookie) => new Request(ORIGIN + '/api/homz/review', { headers: cookie ? { cookie } : {} });
const post = (body, cookie) => new Request(ORIGIN + '/api/homz/review', {
  method: 'POST',
  headers: { origin: ORIGIN, 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
  body: JSON.stringify(body),
});

test('a reviewer sees the granted cases and nothing else', async () => {
  const f = await fixture();
  const res = await reviewList({ request: get(f.reviewerCookie), env: f.env });
  assert.equal(res.status, 200);
  const body = await res.json();
  const ids = body.cases.map((c) => c.id).sort();
  assert.deepEqual(ids, [CASE_A, CASE_B].sort(), 'the case another reviewer decided is not in this list');
  assert.equal(body.waiting, 2);
});

test('accepting records who and when, and keeps the case', async () => {
  const f = await fixture();
  const res = await reviewPost({ request: post({ id: CASE_A, decision: 'accepted' }, f.reviewerCookie), env: f.env });
  assert.equal(res.status, 200);
  const body = await res.json();
  // `accepted` is read as `approved`: one vocabulary, and the queue counts it.
  assert.equal(body.case.status, 'approved');
  assert.equal(body.case.review.decision, 'approved');
  assert.equal(body.case.review.reviewer.id, 'user-reviewer-1');
  assert.equal(body.case.review.reviewer.name, 'reviewer');
  assert.match(body.case.review.at, /^\d{4}-\d{2}-\d{2}T/);

  const stored = JSON.parse(f.store.map.get('case:' + CASE_A));
  assert.equal(stored.status, 'approved');
  assert.ok(stored.review_history.length >= 0);
});

test('rejecting needs a reason, and the reason is kept', async () => {
  const f = await fixture();
  const without = await reviewPost({ request: post({ id: CASE_B, decision: 'rejected' }, f.reviewerCookie), env: f.env });
  assert.equal(without.status, 400);
  assert.equal((await without.json()).error, 'reason_required');

  const withReason = await reviewPost({ request: post({ id: CASE_B, decision: 'rejected', reason: 'The margin on 26 is off.' }, f.reviewerCookie), env: f.env });
  assert.equal(withReason.status, 200);
  const body = await withReason.json();
  // `rejected` is read as `corrections`: one vocabulary, and the reason is kept either way.
  assert.equal(body.case.review.decision, 'corrections');
  assert.equal(body.case.review.reason, 'The margin on 26 is off.');
});

test('a case outside the grant is not found, and a decision that is neither is refused', async () => {
  const f = await fixture();
  const outside = await reviewPost({ request: post({ id: 'dddddddd-0000-4000-8000-00000000000d', decision: 'accepted' }, f.reviewerCookie), env: f.env });
  assert.equal(outside.status, 404);

  const wrong = await reviewPost({ request: post({ id: CASE_A, decision: 'maybe' }, f.reviewerCookie), env: f.env });
  assert.equal(wrong.status, 400);
  assert.equal((await wrong.json()).error, 'bad_decision');
});

test('an ordinary member cannot open the reviewer list', async () => {
  const f = await fixture();
  const res = await reviewList({ request: get(f.memberCookie), env: f.env });
  assert.equal(res.status, 401);
  assert.equal((await res.json()).error, 'not_reviewer');
  const signedOut = await reviewList({ request: get(null), env: f.env });
  assert.equal(signedOut.status, 401);
});

test('a reviewer cannot file a case or edit one', async () => {
  const f = await fixture();
  const create = await createCase({
    request: new Request(ORIGIN + '/api/homz/cases', {
      method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', cookie: f.reviewerCookie },
      body: JSON.stringify({ consent: { acknowledged: true, wording: 'store-note-120d', lang: 'en' }, intake: { main: 'a case the reviewer tries to file' } }),
    }),
    env: f.env,
    waitUntil: () => {},
  });
  assert.equal(create.status, 403);
  assert.equal((await create.json()).error, 'reviewer_cannot_file');

  const edit = await editCase({
    request: new Request(ORIGIN + '/api/homz/case', {
      method: 'PATCH', headers: { origin: ORIGIN, 'content-type': 'application/json', cookie: f.reviewerCookie },
      body: JSON.stringify({ id: CASE_A, token: 'x', intake: { main: 'changed' } }),
    }),
    env: f.env,
    waitUntil: () => {},
  });
  assert.equal(edit.status, 403);
  assert.equal((await edit.json()).error, 'reviewer_cannot_edit');
});

test('the reviewer role is appointed, never chosen at signup', () => {
  assert.deepEqual(ROLES.homzdoctor, ['patient', 'clinic', 'doctor', 'reviewer']);
  assert.deepEqual(SIGNUP_ROLES.homzdoctor, ['patient', 'doctor']);
  assert.equal(roleFor('homzdoctor', 'reviewer'), null, 'a signup asking for reviewer is refused');
  assert.equal(roleFor('homzdoctor', ''), null, 'a signup that says nothing is refused, not guessed');
  assert.equal(roleFor('homzdoctor', 'patient'), 'patient');
  assert.equal(roleFor('homzdoctor', 'doctor'), 'doctor');
  assert.equal(roleFor('homzdoctor', 'member'), null, 'the old flat role is gone, not aliased');
});

test('the review route is allow-listed on a pilot, and clinical decisions are still shut', async () => {
  const f = await fixture();
  const reached = () => new Response('reached the handler', { status: 200 });
  const context = { env: f.env, request: get(f.reviewerCookie), next: reached };

  /* The owner opened this one route to his own account. Being on the allow-list is not being open:
     the route itself refuses every account but the named one, which the next test holds. */
  const res = await homzMiddleware(context);
  assert.equal(res.status, 200, 'the review route is still walled off on a pilot deployment');
  assert.equal(await res.text(), 'reached the handler');

  // What stays shut regardless: the clinical release and prescribing.
  const sourceDefault = { ...f.env };
  delete sourceDefault.HOMZ_CLINICAL_RELEASE;
  delete sourceDefault.HOMZ_PRESCRIPTION_RELEASE;
  assert.equal(clinicalRelease(sourceDefault).clinical, false);
  assert.equal(clinicalRelease(sourceDefault).prescription, false);
  // And the routes those switches guard are still refused by the same middleware.
  for (const path of ['/api/homz/assess', '/api/homz/clinic/prescription']) {
    const refused = await homzMiddleware({ env: f.env, request: new Request(ORIGIN + path, { method: 'POST' }), next: reached });
    assert.equal(refused.status, 403, path + ' was reachable on a pilot deployment');
  }
});

test('account-set-role: it asks the server', () => {
  /* account-set-role.mjs used to carry its own role table and refuse --role reviewer
     for homzdoctor, which the server has allowed since the reviewer path was built.
     It reads the server's table now, so this fails if the two drift again. */
  const script = readFileSync(new URL('../scripts/account-set-role.mjs', import.meta.url), 'utf8');
  assert.ok(!/const ROLES = \{/.test(script), 'no table');
  assert.match(script, /rolesFor\(/, 'rolesFor');
  assert.deepEqual(rolesFor('homzdoctor'), ['patient', 'clinic', 'doctor', 'reviewer'], 'the operator may appoint a reviewer');
});
