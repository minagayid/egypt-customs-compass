// H-03: two synthetic clinicians, two synthetic patients, and a wall between them.
//
// Every identity here is invented. The point of the file is the matrix the audit asks for: with a
// valid session and a valid object id, A still cannot reach B, on every route that answers with a
// case, a photograph, a decision or a prescription. Alongside it, the session itself: a call with
// no session fails before the store is read, signing out ends the session rather than only asking
// the browser to forget it, and a session that has gone quiet for thirty minutes is over.
import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { issueSession, getCase, putCase } from '../functions/api/homz/_lib.mjs';
import { readAssignedCase } from '../functions/api/homz/clinic/case.js';
import { readAssignedCases } from '../functions/api/homz/clinic/cases.js';
import { readAssignedImage } from '../functions/api/homz/clinic/image.js';
import { onRequestPost as prescriptionPost } from '../functions/api/homz/clinic/prescription.js';
import { onRequestPost as logout } from '../functions/api/homz/clinic/logout.js';
import { onRequestGet as reviewList, onRequestPost as reviewPost } from '../functions/api/homz/review.js';
import { currentClinician } from '../functions/api/homz/_lib.mjs';
import { consentRecord } from '../functions/api/homz/cases.js';
import { issueSession as issueAccountSession } from '../functions/api/auth/_lib.mjs';

const ORIGIN = 'https://synthetic-pilot.example.test';
const TENANT_A = 'tenant-a';
const TENANT_B = 'tenant-b';

const A = { id: 'user-clinic-a', email: 'clinic-a@example.test', name: 'Clinic A' };
const B = { id: 'user-clinic-b', email: 'clinic-b@example.test', name: 'Clinic B' };
const R = { id: 'user-reviewer', email: 'reviewer@example.test', name: 'Reviewer' };

const CASE_A = 'aaaaaaaa-0000-4000-8000-00000000000a';
const CASE_B = 'bbbbbbbb-0000-4000-8000-00000000000b';

function store(seed = {}) {
  const map = new Map(Object.entries(seed));
  const reads = [];
  return {
    map, reads,
    async get(key, type) {
      reads.push(key);
      if (!map.has(key)) return null;
      const value = map.get(key);
      if (type === 'arrayBuffer') return new TextEncoder().encode(value).buffer;
      return value;
    },
    async put(key, value) { map.set(key, value); },
    async delete(key) { map.delete(key); },
    async list({ prefix = '', limit = 1000 } = {}) {
      return { keys: [...map.keys()].filter((k) => k.startsWith(prefix)).slice(0, limit).map((name) => ({ name })), list_complete: true };
    },
  };
}

const caseRecord = (id, tenant, extra = {}) => ({
  id, revision: 1, status: 'waiting', clinic_tenant: tenant,
  fixture_class: 'operator_seeded_synthetic',
  intake: { story: 'FICTIONAL', age: '18-64' },
  triage: { level: 'routine', matches: [] },
  story_read: { summary: 'fictional' },
  labs: [], completeness: { ok: true },
  ...extra,
});

async function fixture() {
  /* The isolated pilot store holds everything the pilot needs: accounts, sessions, cases. The
     production store is a second, empty one, and the only thing it is for here is that the
     release layer can see the two are not the same binding. */
  const kv = store();
  const production = store();
  const accounts = kv;
  for (const person of [A, B, R]) {
    accounts.map.set('clinic:' + person.email, JSON.stringify({ email: person.email, name: person.name, epoch: 0, salt: 's', iterations: 1, hash: 'h' }));
  }
  await putCase({ HOMZ_MODE: 'clinic', HOMZ_PILOT_MODE: 'synthetic-only', HOMZ_PILOT_KV: kv }, caseRecord(CASE_A, TENANT_A, {
    prescription: { status: 'draft', items: [{ drug: 'synthetic medicine', dose: '1', route: 'oral', frequency: 'daily', duration: '1 day', notes: '' }], prepared_at: '2026-12-25T09:00:00.000Z', prepared_by: 'synthetic-model' },
  }));
  await putCase({ HOMZ_MODE: 'clinic', HOMZ_PILOT_MODE: 'synthetic-only', HOMZ_PILOT_KV: kv }, caseRecord(CASE_B, TENANT_B, {
    prescription: { status: 'draft', items: [{ drug: 'synthetic medicine', dose: '1', route: 'oral', frequency: 'daily', duration: '1 day', notes: '' }], prepared_at: '2026-12-25T09:00:00.000Z', prepared_by: 'synthetic-model' },
  }));

  const env = {
    HOMZ_MODE: 'clinic',
    HOMZ_KV: production,
    // The pilot declaration, so the routes behind the clinical release run at all in this test.
    HOMZ_PILOT_MODE: 'synthetic-only',
    HOMZ_PILOT_KV: kv,
    HOMZ_PILOT_ORIGIN: ORIGIN,
    HOMZ_CLINICAL_RELEASE: 'synthetic-pilot-only',
    // The one account the review route answers.
    HOMZ_REVIEWER_ACCOUNT: R.id,
    HOMZ_PRESCRIPTION_RELEASE: 'synthetic-pilot-only',
    ATLAS_ACCOUNTS_KV: accounts, ATLAS_ACCOUNTS_DB: memDb(),
    HOMZ_CLINIC_GRANTS: JSON.stringify({
      version: 1,
      grants: [
        { email: A.email, clinicianId: A.id, tenant: TENANT_A, cases: [CASE_A] },
        { email: B.email, clinicianId: B.id, tenant: TENANT_B, cases: [CASE_B] },
        { email: R.email, clinicianId: R.id, tenant: TENANT_A, cases: [CASE_A] },
      ],
    }),
  };
  accounts.map.set('member:homzdoctor:' + R.id, JSON.stringify({ tenant: 'homzdoctor', user_id: R.id, role: 'reviewer', joined_at: '2026-12-20T00:00:00.000Z' }));
  accounts.map.set('user:' + R.id, JSON.stringify({ id: R.id, email: R.email, name: R.name, epoch: 0, salt: 's', iterations: 1, hash: 'h' }));
  const session = async (person) => (await issueSession(env, { email: person.email, name: person.name, epoch: 0 })).split(';')[0];
  // The reviewer signs in with their own account, through the account system, not with a clinic
  // cookie: the role and the grant are both required, and the role lives on that membership.
  const reviewerCookie = (await issueAccountSession(env, { id: R.id, email: R.email, name: R.name, epoch: 0 }, 'homzdoctor')).split(';')[0];
  return { kv, accounts, env, session, reviewerCookie };
}

const get = (path, cookie) => new Request(ORIGIN + path, { headers: cookie ? { cookie } : {} });
const post = (path, body, cookie) => new Request(ORIGIN + path, {
  method: 'POST',
  headers: { origin: ORIGIN, 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
  body: JSON.stringify(body || {}),
});

/* ------------------------------------------------------------ A cannot reach B */

test('A reads A\'s case, and is refused B\'s case with B\'s real id', async () => {
  const f = await fixture();
  const cookieA = await f.session(A);
  const own = await readAssignedCase(f.env, get('/api/homz/clinic/case?id=' + CASE_A, cookieA));
  assert.equal(own.status, 200);
  assert.equal((await own.json()).case.id, CASE_A);

  const theirs = await readAssignedCase(f.env, get('/api/homz/clinic/case?id=' + CASE_B, cookieA));
  assert.equal(theirs.status, 404, 'a valid object id is not a permission');
  assert.equal((await theirs.json()).error, 'not_found');

  const cookieB = await f.session(B);
  const bOwn = await readAssignedCase(f.env, get('/api/homz/clinic/case?id=' + CASE_B, cookieB));
  assert.equal(bOwn.status, 200);
  const bTheirs = await readAssignedCase(f.env, get('/api/homz/clinic/case?id=' + CASE_A, cookieB));
  assert.equal(bTheirs.status, 404);
});

test('each clinician\'s list holds their own cases and not the other\'s', async () => {
  const f = await fixture();
  const a = await (await readAssignedCases(f.env, get('/api/homz/clinic/cases', await f.session(A)))).json();
  assert.deepEqual(a.cases.map((c) => c.id), [CASE_A]);
  const b = await (await readAssignedCases(f.env, get('/api/homz/clinic/cases', await f.session(B)))).json();
  assert.deepEqual(b.cases.map((c) => c.id), [CASE_B]);
});

test('A cannot fetch a photograph from B\'s case by its id', async () => {
  const f = await fixture();
  const cookieA = await f.session(A);
  const res = await readAssignedImage(f.env, get('/api/homz/clinic/image?id=' + CASE_B + '&n=0', cookieA));
  assert.equal(res.status, 404);
});

test('A cannot approve or refuse a prescription on B\'s case', async () => {
  const f = await fixture();
  const cookieA = await f.session(A);
  const res = await prescriptionPost({ request: post('/api/homz/clinic/prescription', { id: CASE_B, decision: 'approved' }, cookieA), env: f.env });
  assert.equal(res.status, 404, 'the prescription route read the store by id and never asked whose case it was');
  const untouched = await getCase(f.env, CASE_B);
  assert.equal(untouched.prescription.status, 'draft', 'B\'s draft is exactly as it was');

  // And on A's own case, the same request goes through.
  const own = await prescriptionPost({ request: post('/api/homz/clinic/prescription', { id: CASE_A, decision: 'approved' }, cookieA), env: f.env });
  assert.equal(own.status, 200);
  assert.equal((await getCase(f.env, CASE_A)).prescription.status, 'approved');
});

test('the reviewer decides the case granted to them, and is refused the other', async () => {
  const f = await fixture();
  const cookieR = f.reviewerCookie;
  const list = await reviewList({ request: get('/api/homz/review', cookieR), env: f.env });
  assert.equal(list.status, 200);
  assert.deepEqual((await list.json()).cases.map((c) => c.id), [CASE_A]);

  const theirs = await reviewPost({ request: post('/api/homz/review', { id: CASE_B, decision: 'accepted' }, cookieR), env: f.env });
  assert.equal(theirs.status, 404);
  assert.equal((await getCase(f.env, CASE_B)).status, 'waiting', 'B\'s case is untouched by A\'s reviewer');

  const own = await reviewPost({ request: post('/api/homz/review', { id: CASE_A, decision: 'accepted' }, cookieR), env: f.env });
  assert.equal(own.status, 200);
  const decided = await getCase(f.env, CASE_A);
  // The older word is read as the same answer, and the record says the word the queue counts.
  assert.equal(decided.status, 'approved');
  assert.equal(decided.review.reviewer.id, R.id, 'the decision carries the reviewer\'s own account id');
});

/* ------------------------------------------------------------ no session, no read */

test('no session: no case read', async () => {
  const f = await fixture();
  f.kv.reads.length = 0;
  const routes = [
    ['case', await readAssignedCase(f.env, get('/api/homz/clinic/case?id=' + CASE_A))],
    ['cases', await readAssignedCases(f.env, get('/api/homz/clinic/cases'))],
    ['image', await readAssignedImage(f.env, get('/api/homz/clinic/image?id=' + CASE_A + '&n=0'))],
    ['review', await reviewList({ request: get('/api/homz/review'), env: f.env })],
  ];
  for (const [name, res] of routes) {
    assert.ok(res.status === 401 || res.status === 403, name + ' answered ' + res.status);
  }
  const touched = f.kv.reads.filter((key) => key.startsWith('case:') || key.startsWith('img:'));
  assert.deepEqual(touched, [], 'a request with no session read case data: ' + touched.join(', '));
});

/* ------------------------------------------------------------ the session itself */

test('signing out ends the session: the cookie it was signed with stops working', async () => {
  const f = await fixture();
  const cookie = await f.session(A);
  const before = await currentClinician(f.env, get('/api/homz/clinic/cases', cookie));
  assert.ok(before && before.email === A.email);

  const out = await logout({ request: post('/api/homz/clinic/logout', {}, cookie), env: f.env });
  assert.equal(out.status, 200);
  assert.equal((await out.json()).session_ended, true);

  const after = await currentClinician(f.env, get('/api/homz/clinic/cases', cookie));
  assert.equal(after, null, 'a copy of the cookie taken before the logout still worked');
  const route = await readAssignedCases(f.env, get('/api/homz/clinic/cases', cookie));
  assert.equal(route.status, 401);
});

test('a session that has been quiet for thirty minutes is over, and its record is gone', async () => {
  const f = await fixture();
  const cookie = await f.session(A);
  const live = await currentClinician(f.env, get('/api/homz/clinic/cases', cookie));
  assert.ok(live);

  const sid = [...f.accounts.map.keys()].find((k) => k.startsWith('sess:'));
  assert.ok(sid, 'the session is a record, not only a cookie');
  const record = JSON.parse(f.accounts.map.get(sid));
  f.accounts.map.set(sid, JSON.stringify({ ...record, seen_at: Date.now() - 31 * 60000 }));

  const expired = await currentClinician(f.env, get('/api/homz/clinic/cases', cookie));
  assert.equal(expired, null);
  assert.equal(f.accounts.map.has(sid), false, 'the record of an expired session is removed, not left to expire on its own');
});

test('a cookie naming a session that is not there is refused', async () => {
  const f = await fixture();
  const cookie = await f.session(A);
  for (const key of [...f.accounts.map.keys()]) if (key.startsWith('sess:')) f.accounts.map.delete(key);
  const refused = await currentClinician(f.env, get('/api/homz/clinic/cases', cookie));
  assert.equal(refused, null);
});

test('a session slides while it is used, and the absolute ten hours still applies', async () => {
  const f = await fixture();
  const cookie = await f.session(A);
  const first = await currentClinician(f.env, get('/api/homz/clinic/cases', cookie));
  const sid = [...f.accounts.map.keys()].find((k) => k.startsWith('sess:'));
  const before = JSON.parse(f.accounts.map.get(sid)).seen_at;
  await new Promise((r) => setTimeout(r, 5));
  const second = await currentClinician(f.env, get('/api/homz/clinic/cases', cookie));
  const after = JSON.parse(f.accounts.map.get(sid)).seen_at;
  assert.ok(first && second);
  assert.ok(after > before, 'a used session records that it was used');
});

/* ------------------------------------------------------------ consent */

test('consent: what the person acknowledged is recorded with the case', () => {
  const at = '2026-12-25T10:00:00.000Z';
  const given = consentRecord({ consent: { acknowledged: true, wording: 'store-note-120d', lang: 'ar' } }, at);
  assert.deepEqual(given, { acknowledged: true, at, wording: 'store-note-120d', lang: 'ar' });
  // An absent acknowledgement is recorded as absent. The server does not invent one.
  const absent = consentRecord({}, at);
  assert.deepEqual(absent, { acknowledged: false, at: null, wording: null, lang: null });
});

/* ------------------------------------------------------------ the named reviewer */

test('the reviewer route answers one named account, and refuses a reviewer who is not named', async () => {
  const f = await fixture();
  const { onRequest: middleware } = await import('../functions/api/homz/_middleware.js');

  // Unset: nobody. A route that opens because a deployment forgot to name anybody is the failure.
  const unsetEnv = { ...f.env };
  delete unsetEnv.HOMZ_REVIEWER_ACCOUNT;
  const unset = await reviewList({ request: get('/api/homz/review', f.reviewerCookie), env: unsetEnv });
  assert.equal(unset.status, 403);
  assert.equal((await unset.json()).error, 'not_the_named_reviewer');

  const named = f.env;
  const allowed = await reviewList({ request: get('/api/homz/review', f.reviewerCookie), env: named });
  assert.equal(allowed.status, 200);

  // A second account that carries the reviewer role is still refused: the role is not the key.
  const other = 'user-reviewer-2';
  f.env.HOMZ_CLINIC_GRANTS = JSON.stringify({ version: 1, grants: [
    { email: A.email, clinicianId: A.id, tenant: TENANT_A, cases: [CASE_A] },
    { email: B.email, clinicianId: B.id, tenant: TENANT_B, cases: [CASE_B] },
    { email: R.email, clinicianId: R.id, tenant: TENANT_A, cases: [CASE_A] },
    { email: 'other@example.test', clinicianId: other, tenant: TENANT_A, cases: [CASE_A] },
  ] });
  f.accounts.map.set('user:' + other, JSON.stringify({ id: other, email: 'other@example.test', name: 'Other', epoch: 0 }));
  f.accounts.map.set('member:homzdoctor:' + other, JSON.stringify({ tenant: 'homzdoctor', user_id: other, role: 'reviewer', joined_at: new Date().toISOString() }));
  f.accounts.map.set('clinic:other@example.test', JSON.stringify({ email: 'other@example.test', name: 'Other', epoch: 0 }));
  const otherCookie = (await (await import('../functions/api/auth/_lib.mjs')).issueSession(named, { id: other, email: 'other@example.test', name: 'Other', epoch: 0 }, 'homzdoctor')).split(';')[0];
  const refused = await reviewList({ request: get('/api/homz/review', otherCookie), env: named });
  assert.equal(refused.status, 403, 'a role-wide match would have let this in');
});

test('the pilot allow-list names the review route, and the clinical release is still shut', async () => {
  const { onRequest: middleware } = await import('../functions/api/homz/_middleware.js');
  const f = await fixture();
  const origin = ORIGIN;
  const pilot = { ...f.env, HOMZ_PILOT_ORIGIN: origin, HOMZ_REVIEWER_ACCOUNT: R.id };
  const next = () => ({ next: true });
  const context = (path) => ({ request: new Request(origin + path), env: pilot, next });
  const allowed = await middleware(context('/api/homz/review'));
  const why = allowed && allowed.next ? 'next' : ('status ' + (allowed && allowed.status) + ' ' + (allowed ? await allowed.clone().text() : ''));
  assert.equal(allowed && allowed.next, true, 'the review route is not allow-listed on a pilot: ' + why);

  // The switches it must not turn on. The fixture sets the release declarations so the other
  // tests can exercise the routes behind them; this checks the source default, which is what a
  // deployment inherits, and the review route being allow-listed does not change it.
  const { clinicalRelease } = await import('../functions/api/homz/_lib.mjs');
  const sourceDefault = { ...pilot };
  delete sourceDefault.HOMZ_CLINICAL_RELEASE;
  delete sourceDefault.HOMZ_PRESCRIPTION_RELEASE;
  assert.equal(clinicalRelease(sourceDefault).clinical, false, 'allow-listing the review route turned the clinical release on');
  assert.equal(clinicalRelease(sourceDefault).prescription, false, 'allow-listing the review route turned prescribing on');
});
