// The approval mechanism: a clinician's decision is what releases a medicine to the person.
//
// Mina's rule is that anything not verified as over the counter appears only after a doctor's
// review. That makes the approval the release, so it is built to the same standard as the rest of
// the clinical surface: it exists on a pilot, it is shut until the deployment declares the release,
// and when it is shut nothing is recorded and the person sees no medicine.
import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

import { CLINICAL_RELEASE_DECLARATION } from '../functions/api/homz/_lib.mjs';
import { onRequestPost as prescriptionPost } from '../functions/api/homz/clinic/prescription.js';
import { onRequestPost as reviewPost } from '../functions/api/homz/clinic/review.js';
import { issueSession } from '../functions/api/auth/_lib.mjs';

const O = 'https://pilot.example.test';
const CASE = 'aaaaaaaa-0000-4000-8000-00000000000a';
const REVIEWER = 'reviewer@example.test';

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

const caseRecord = () => ({
  id: CASE, clinic_tenant: 'tenant-a', revision: 1, status: 'waiting',
  intake: { main: 'fictional', allergies: 'none known', meds: ['metformin'] },
  fixture_class: 'operator_seeded_synthetic',
  triage: { level: 'routine' }, story_read: {}, labs: [], completeness: { ok: true },
  prescription: {
    status: 'draft', prepared_at: '2026-12-25T08:00:00.000Z', prepared_by: 'model · test',
    items: [{ drug: 'Amoxicillin', dose: '500 mg', route: 'oral', frequency: 'three times a day', duration: '7 days', notes: '' }],
    basis: 'fictional', reviewed_by: null, reviewed_at: null, note: '', history: [],
  },
});

async function fixture(declarations = {}) {
  const store = memKV();
  const accounts = memKV();
  await store.put('case:' + CASE, JSON.stringify(caseRecord()));
  const env = {
    HOMZ_MODE: 'clinic', HOMZ_PILOT_MODE: 'synthetic-only', HOMZ_PILOT_ORIGIN: O,
    HOMZ_PILOT_KV: store, HOMZ_KV: memKV(), ATLAS_ACCOUNTS_KV: accounts, ATLAS_ACCOUNTS_DB: memDb(),
    HOMZ_CLINIC_GRANTS: JSON.stringify({ version: 1, grants: [
      { email: REVIEWER, clinicianId: 'doctor-reviewer', tenant: 'tenant-a', cases: [CASE] },
    ] }),
    ...declarations,
  };
  const user = { id: 'user-reviewer-1', email: REVIEWER, name: 'Fictional Reviewer', org: '', salt: 'x', iterations: 1, hash: 'x', epoch: 0, created_at: '2026-12-20T00:00:00.000Z', verified_at: null };
  await accounts.put('user:user-reviewer-1', JSON.stringify(user));
  await accounts.put('member:homzdoctor:user-reviewer-1', JSON.stringify({ tenant: 'homzdoctor', user_id: 'user-reviewer-1', role: 'reviewer', joined_at: '2026-12-20T00:00:00.000Z' }));
  const cookie = (await issueSession(env, user, 'homzdoctor')).split(';')[0];
  return { env, store, cookie };
}

const post = (handler, env, cookie, path, body) => handler({
  env,
  request: new Request(O + path, { method: 'POST', headers: { origin: O, 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) }),
});

const APPROVED = { HOMZ_CLINICAL_RELEASE: CLINICAL_RELEASE_DECLARATION, HOMZ_PRESCRIPTION_RELEASE: CLINICAL_RELEASE_DECLARATION };

test('with the flag off nothing is approved and nothing is recorded', async () => {
  const f = await fixture();
  const rx = await post(prescriptionPost, f.env, f.cookie, '/api/homz/clinic/prescription', { id: CASE, decision: 'approved' });
  assert.equal(rx.status, 403);
  assert.equal((await rx.json()).error, 'clinical_release_disabled');
  // The case-level approval is the same decision by another door.
  const review = await post(reviewPost, f.env, f.cookie, '/api/homz/clinic/review', { id: CASE, decision: 'approved' });
  assert.equal(review.status, 403);
  assert.equal((await review.json()).error, 'clinical_release_disabled');
  const kept = JSON.parse(await f.store.get('case:' + CASE));
  assert.equal(kept.prescription.status, 'draft', 'a refused approval changed the prescription');
  assert.equal(kept.status, 'waiting', 'a refused approval moved the case');
  assert.equal(kept.review, undefined, 'a refused approval wrote a decision');
});

test('with the flag on, the clinician approves and the medicine is released', async () => {
  const f = await fixture(APPROVED);
  const rx = await post(prescriptionPost, f.env, f.cookie, '/api/homz/clinic/prescription', { id: CASE, decision: 'approved', note: 'Fictional approval.' });
  assert.equal(rx.status, 200);
  const kept = JSON.parse(await f.store.get('case:' + CASE));
  assert.equal(kept.prescription.status, 'approved');
  assert.equal(kept.status, 'approved', 'the case status did not follow the approval');
  assert.equal(kept.prescription.reviewed_by.id, 'doctor-reviewer', 'the decision names no reviewer');
  assert.ok(kept.prescription.reviewed_at);
  // The person's page prints the approved medicine, and only now.
  globalThis.document = { documentElement: { lang: 'en' } };
  const { prescriptionCard } = await import('../atlas-homz/homzdoctor/render.js');
  const html = prescriptionCard(kept);
  assert.match(html, /Amoxicillin/);
  assert.match(html, /500 mg/);
  assert.match(html, /data-status="approved"/);
});

test('a draft prints the medicine nowhere until a clinician approves it', async () => {
  globalThis.document = { documentElement: { lang: 'en' } };
  const { prescriptionCard } = await import('../atlas-homz/homzdoctor/render.js');
  const html = prescriptionCard(caseRecord());
  assert.equal(/Amoxicillin/.test(html), false, 'the draft printed the medicine');
  assert.equal(/500 mg/.test(html), false, 'the draft printed the dose');
  assert.match(html, /data-flag="unknown"/);
});

test('corrections still work with the flag off: the pilot keeps what it always did', async () => {
  const f = await fixture();
  const res = await post(reviewPost, f.env, f.cookie, '/api/homz/clinic/review', {
    id: CASE, decision: 'corrections', note: 'Fictional note.', corrections: [{ field: 'main', text: 'Say it again.' }],
  });
  assert.equal(res.status, 200);
  const kept = JSON.parse(await f.store.get('case:' + CASE));
  assert.equal(kept.status, 'corrections');
  assert.equal(kept.review.decision, 'corrections');
});
