// The server-side safety layer, tested at the handler boundary rather than inside a helper.
//
// Three questions, in the order they matter:
//   1. Does a request reach any record or model I/O when clinical release is off? It must not. The
//      deny is the first thing after the demo check, and the fake store below records every key it
//      is asked for, so a deny that happens after a read is visible as a read.
//   2. Does a signed-in clinician reach a case they are not assigned to? They must not, and the
//      token path must not become the back door that answers for them.
//   3. Does the demo deployment behave exactly as it did before this layer existed? It must.
//
// The last test is structural and says so: it checks that the deny is still the first statement
// after the demo refusal in each handler, because the behavioural tests below can only prove the
// deny is on today.
import test from 'node:test';
import assert from 'node:assert/strict';

import { b64url, sign } from '../functions/api/homz/_lib.mjs';
import { loadAuthorised, onRequestGet as assessGet, onRequestPost as assessPost } from '../functions/api/homz/assess.js';
import { onRequestPost as prescriptionPost } from '../functions/api/homz/clinic/prescription.js';
import { readFileSync } from 'node:fs';

const CASE_ID = '11111111-2222-3333-4444-555555555555';
const OTHER_ID = '99999999-8888-7777-6666-555555555555';
const TENANT = 'homz-pilot';
const EMAIL = 'clinician@example.test';
const SECRET = 'test-session-secret';

function fakeStore(seed = {}) {
  const map = new Map(Object.entries(seed));
  const reads = [];
  return {
    reads,
    map,
    async get(key) { reads.push(key); return map.has(key) ? map.get(key) : null; },
    async put(key, value) { map.set(key, value); },
    async delete(key) { map.delete(key); },
    async list({ prefix = '' } = {}) {
      return { keys: [...map.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })) };
    },
  };
}

const caseRecord = (id, extra = {}) => ({
  id, revision: 1, status: 'waiting', clinic_tenant: TENANT, fixture_class: 'operator_seeded_synthetic',
  intake: { story: 'FICTIONAL', age: '18-64' }, triage: { level: 'routine', matches: [] }, ...extra,
});

function grants(ids) {
  return JSON.stringify({ version: 1, grants: [{ email: EMAIL, clinicianId: 'clin-1', tenant: TENANT, cases: ids }] });
}

/* A session is a record on the server now, not only a signed cookie: the cookie names the record,
   and a cookie naming one that is absent is refused. So the helper writes the record it signs. */
async function sessionCookie(store, email = EMAIL, epoch = 0) {
  const sid = 'sid-' + Math.random().toString(36).slice(2, 12);
  if (store && store.map) {
    store.map.set('sess:' + sid, JSON.stringify({ email, sid, created_at: Date.now(), seen_at: Date.now() }));
  }
  const payload = b64url(new TextEncoder().encode(JSON.stringify({ sub: email, sid, exp: Date.now() + 3600_000, ep: epoch })));
  return `homz_clinic=${payload}.${await sign(SECRET, payload)}`;
}

function envWith(store, extra = {}) {
  // HOMZ_MODE=clinic is the mode that keeps a case; anything else is the demonstration, and the
  // demonstration refuses before this layer runs.
  return { HOMZ_MODE: 'clinic', HOMZ_KV: store, ...extra };
}

const post = (body, headers = {}) => new Request('https://pilot.example.test/api/homz/assess', {
  method: 'POST',
  headers: { 'content-type': 'application/json', origin: 'https://pilot.example.test', ...headers },
  body: JSON.stringify(body),
});

test('assessment refuses before it touches a record or a model', async () => {
  const store = fakeStore();
  const response = await assessPost({ request: post({ id: CASE_ID }), env: envWith(store) });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error, 'clinical_release_disabled');
  assert.deepEqual(store.reads, [], 'a refusal that reads the store first is not a refusal');
});

test('the boot probe answers the disabled state, and looks nothing up to do it', async () => {
  // The page asks this route whether the model is configured and who is signed in. With the release
  // layer off it must say that, rather than claiming the AI is missing, and it must not read a
  // session or a case to find out.
  const store = fakeStore({ ['case:' + CASE_ID]: JSON.stringify(caseRecord(CASE_ID)) });
  const request = new Request('https://pilot.example.test/api/homz/assess', { method: 'GET' });
  const response = await assessGet({ request, env: envWith(store) });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(body, { configured: false, clinical_release_disabled: true, clinician: null });
  assert.deepEqual(store.reads, [], 'the probe read something it cannot need');
});

test('a prescription decision refuses before it reads the case', async () => {
  const store = fakeStore({ ['case:' + CASE_ID]: JSON.stringify(caseRecord(CASE_ID)) });
  const response = await prescriptionPost({ request: post({ id: CASE_ID, decision: 'approved' }), env: envWith(store) });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error, 'clinical_release_disabled');
  assert.deepEqual(store.reads, []);
});

test('the demonstration deployment keeps its own answer', async () => {
  // Demo behaviour is untouched by this layer: the demo refusal comes first and keeps its code.
  const store = fakeStore();
  const env = envWith(store, { HOMZ_MODE: 'demo' });
  const response = await assessPost({ request: post({ id: CASE_ID }), env });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error, 'demo_read_only');
});

test('an unauthenticated request with no token reads nothing', async () => {
  const store = fakeStore();
  const found = await loadAuthorised(envWith(store), post({ id: CASE_ID }), { id: CASE_ID });
  assert.equal(found, null);
  assert.deepEqual(store.reads, [], 'no session and no token must not reach the case store');
});

test('the legacy token path still answers for its own case, and only its own', async () => {
  const { sha256Hex } = await import('../functions/api/homz/_lib.mjs');
  const token = 'patient-token-1';
  const store = fakeStore({
    ['case:' + CASE_ID]: JSON.stringify(caseRecord(CASE_ID, { token_hash: await sha256Hex(token) })),
  });
  const good = await loadAuthorised(envWith(store), post({ id: CASE_ID }), { id: CASE_ID, token });
  assert.equal(good && good.id, CASE_ID);
  const wrong = await loadAuthorised(envWith(store), post({ id: CASE_ID }), { id: CASE_ID, token: 'not-it' });
  assert.equal(wrong, null);
});

test('a clinician reads a case they are assigned, and nothing else', async () => {
  const { sha256Hex } = await import('../functions/api/homz/_lib.mjs');
  const token = 'patient-token-1';
  const store = fakeStore({
    ['meta:session_key']: SECRET,
    ['clinic:' + EMAIL]: JSON.stringify({ email: EMAIL, name: 'Clinician', epoch: 0 }),
    ['case:' + CASE_ID]: JSON.stringify(caseRecord(CASE_ID, { token_hash: await sha256Hex(token) })),
    ['case:' + OTHER_ID]: JSON.stringify(caseRecord(OTHER_ID, { token_hash: await sha256Hex(token) })),
  });
  const env = envWith(store, { HOMZ_CLINIC_GRANTS: grants([CASE_ID]) });
  const cookie = await sessionCookie(store);

  const assigned = await loadAuthorised(env, post({ id: CASE_ID }, { cookie }), { id: CASE_ID });
  assert.equal(assigned && assigned.id, CASE_ID);

  // Not assigned, and a valid patient token in the same request: still nothing. The recognised
  // clinician path must not fall through to a raw lookup.
  const notAssigned = await loadAuthorised(env, post({ id: OTHER_ID }, { cookie }), { id: OTHER_ID, token });
  assert.equal(notAssigned, null, 'an assigned clinician fell through to a raw case lookup');
});

test('a clinician the grant list does not know gets no case, token or not', async () => {
  const { sha256Hex } = await import('../functions/api/homz/_lib.mjs');
  const token = 'patient-token-1';
  const store = fakeStore({
    ['meta:session_key']: SECRET,
    ['clinic:stranger@example.test']: JSON.stringify({ email: 'stranger@example.test', name: 'Stranger', epoch: 0 }),
    ['case:' + CASE_ID]: JSON.stringify(caseRecord(CASE_ID, { token_hash: await sha256Hex(token) })),
  });
  const env = envWith(store, { HOMZ_CLINIC_GRANTS: grants([CASE_ID]) });
  const cookie = await sessionCookie(store, 'stranger@example.test');
  const found = await loadAuthorised(env, post({ id: CASE_ID }, { cookie }), { id: CASE_ID });
  assert.equal(found, null);
});

test('a case in another tenant is not the assigned case', async () => {
  const store = fakeStore({
    ['meta:session_key']: SECRET,
    ['clinic:' + EMAIL]: JSON.stringify({ email: EMAIL, name: 'Clinician', epoch: 0 }),
    ['case:' + CASE_ID]: JSON.stringify(caseRecord(CASE_ID, { clinic_tenant: 'someone-else' })),
  });
  const env = envWith(store, { HOMZ_CLINIC_GRANTS: grants([CASE_ID]) });
  const cookie = await sessionCookie(store);
  assert.equal(await loadAuthorised(env, post({ id: CASE_ID }, { cookie }), { id: CASE_ID }), null);
});

test('the deny is still the first statement after the demo refusal in both handlers', () => {
  const assess = readFileSync(new URL('../functions/api/homz/assess.js', import.meta.url), 'utf8');
  const prescription = readFileSync(new URL('../functions/api/homz/clinic/prescription.js', import.meta.url), 'utf8');
  const afterDemo = (source, handler) => {
    const at = source.indexOf('export async function ' + handler);
    assert.ok(at >= 0, handler + ' is missing');
    const body = source.slice(at);
    const demo = body.indexOf('demoRefusal()');
    const deny = body.indexOf('clinicalRelease(env)');
    assert.ok(demo >= 0 && deny > demo, handler + ' does not deny after the demo check');
    const between = body.slice(demo, deny);
    assert.ok(!between.includes('getKV') && !between.includes('getCase'), handler + ' does work between the demo check and the deny');
  };
  afterDemo(assess, 'onRequestPost');
  afterDemo(prescription, 'onRequestPost');
  // The read path does not deny, it answers the disabled state, so the check is that it decides
  // before it looks anything up.
  const get = assess.slice(assess.indexOf('export async function onRequestGet'));
  const flag = get.indexOf('clinicalRelease(env)');
  const lookup = get.indexOf('currentClinician');
  assert.ok(flag >= 0 && lookup > flag, 'the read path looks up a session before it checks the flag');
});

// The four routes that passed the middleware and then answered 401 on their own session check.
// A single check between a stranger and clinical case data is the hole main named; these routes now
// take both, with the release layer outside the session check.
import { onRequestGet as clinicCaseGet, readAssignedCase } from '../functions/api/homz/clinic/case.js';
import { onRequestGet as clinicCasesGet } from '../functions/api/homz/clinic/cases.js';
import { onRequestGet as clinicImageGet } from '../functions/api/homz/clinic/image.js';
import { onRequestGet as sourceReviewGet, onRequestPost as sourceReviewPost } from '../functions/api/homz/clinic/source-review.js';

function seeded() {
  return {
    ['meta:session_key']: SECRET,
    ['clinic:' + EMAIL]: JSON.stringify({ email: EMAIL, name: 'Clinician', epoch: 0 }),
    ['case:' + CASE_ID]: JSON.stringify(caseRecord(CASE_ID)),
  };
}

const clinicGet = (path, headers = {}) => new Request('https://pilot.example.test' + path, { method: 'GET', headers });

test('every clinical case route refuses before its session check', async () => {
  const store = fakeStore(seeded());
  const env = envWith(store, { HOMZ_CLINIC_GRANTS: grants([CASE_ID]) });
  const cookie = await sessionCookie(store);
  const cases = [
    ['clinic/case', clinicCaseGet, clinicGet('/api/homz/clinic/case?id=' + CASE_ID, { cookie })],
    ['clinic/cases', clinicCasesGet, clinicGet('/api/homz/clinic/cases', { cookie })],
    ['clinic/image', clinicImageGet, clinicGet('/api/homz/clinic/image?id=' + CASE_ID + '&n=0', { cookie })],
    ['clinic/source-review GET', sourceReviewGet, clinicGet('/api/homz/clinic/source-review?id=' + CASE_ID, { cookie })],
    ['clinic/source-review POST', sourceReviewPost, post({ id: CASE_ID }, { cookie })],
  ];
  for (const [name, handler, request] of cases) {
    const response = await handler({ request, env });
    assert.equal(response.status, 403, name + ' answered ' + response.status);
    assert.equal((await response.json()).error, 'clinical_release_disabled', name);
  }
  assert.ok(!store.reads.some((key) => key.startsWith('case:')), 'a refused route read a case');
});

test('a signed-out stranger gets the layer refusal, not a 401 that invites a guess', async () => {
  const store = fakeStore(seeded());
  const env = envWith(store, { HOMZ_CLINIC_GRANTS: grants([CASE_ID]) });
  const response = await clinicCaseGet({ request: clinicGet('/api/homz/clinic/case?id=' + CASE_ID), env });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error, 'clinical_release_disabled');
});

test('behind the gate, the case route behaves exactly as it did', async () => {
  // The gate is a const in source, so the way to show that closing it changed nothing underneath is
  // to call what sits behind it. Same three answers as before the layer existed.
  const store = fakeStore(seeded());
  const env = envWith(store, { HOMZ_CLINIC_GRANTS: grants([CASE_ID]) });

  const signedOut = await readAssignedCase(env, clinicGet('/api/homz/clinic/case?id=' + CASE_ID));
  assert.equal(signedOut.status, 401);
  assert.equal((await signedOut.json()).error, 'signed_out');

  const cookie = await sessionCookie(store);
  const assigned = await readAssignedCase(env, clinicGet('/api/homz/clinic/case?id=' + CASE_ID, { cookie }));
  assert.equal(assigned.status, 200);
  assert.equal((await assigned.json()).case.id, CASE_ID);

  const notMine = await readAssignedCase(env, clinicGet('/api/homz/clinic/case?id=' + OTHER_ID, { cookie }));
  assert.equal(notMine.status, 404);
});
