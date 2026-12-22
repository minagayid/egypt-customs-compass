// A human doctor will review HomzDoctor's outputs. The case side of that has to be honest about
// who decided: an account id and a role on the review record, a refusal when either is missing, and
// the person's page showing the name and the time and never the reviewer's address.
//
// The refusal is the point of the patch, so it is tested from outside — through the same handlers a
// browser reaches — rather than by trusting the guard inside them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { issueSession, publicCase, caseSummary } from '../functions/api/homz/_lib.mjs';
import { reviewerFrom } from '../functions/api/homz/clinic/_access.mjs';
import { onRequestPost as review } from '../functions/api/homz/clinic/review.js';

const O = 'https://pilot.example.test';
const A = 'aaaaaaaa-0000-4000-8000-000000000001';
const aid = 'alpha@example.test';
const grant = (email, clinicianId, tenant, cases) => ({ email, clinicianId, tenant, cases });
const grants = (clinicianId = 'doctor-a') => JSON.stringify({ version: 1, grants: [grant(aid, clinicianId, 'tenant-a', [A])] });
const record = (id) => ({ id, clinic_tenant: 'tenant-a', revision: 1, status: 'waiting', fixture_class: 'operator_seeded_synthetic',
  intake: { main: 'fictional' }, triage: { level: 'routine', matches: [] } });

async function fixture(clinicianId = 'doctor-a') {
  const map = new Map([['clinic:' + aid, JSON.stringify({ email: aid, name: 'Fictional A' })], ['case:' + A, JSON.stringify(record(A))]]);
  const env = { HOMZ_MODE: 'clinic', HOMZ_PILOT_MODE: 'synthetic-only', HOMZ_PILOT_ORIGIN: O,
    HOMZ_CLINIC_GRANTS: grants(clinicianId),
    HOMZ_PILOT_KV: { get: async (k) => map.get(k) ?? null, put: async (k, v) => { map.set(k, v); }, list: async () => ({ keys: [] }) } };
  const cookie = (await issueSession(env, { email: aid, name: 'Fictional A' })).split(';')[0];
  return { env, map, cookie };
}

const call = (handler, { env, cookie }, body) => handler({
  env,
  request: new Request(O + '/api/homz/clinic/review', { method: 'POST', headers: { cookie, 'content-type': 'application/json', origin: O }, body: JSON.stringify(body) }),
  next: () => new Response('delegate', { status: 200 }),
});

test('the identity has an account id, a role and a name, and no address', () => {
  const reviewer = reviewerFrom({ clinicianId: 'doctor-a', name: 'Fictional A', email: aid });
  assert.deepEqual(reviewer, { id: 'doctor-a', role: 'clinician', name: 'Fictional A' });
  assert.equal(reviewerFrom({ name: 'Fictional A' }), null, 'a person with no account id is not a reviewer');
  assert.equal(reviewerFrom({ clinicianId: '', name: 'Fictional A' }), null);
  assert.equal(reviewerFrom(null), null);
});

test('a decision is recorded with the account id and the role', async () => {
  const p = await fixture();
  const response = await call(review, p, { id: A, decision: 'corrections', note: 'the dose line needs the route', corrections: [{ field: 'other', text: 'say how it is taken' }] });
  const body = await response.json();
  assert.equal(response.status, 200, JSON.stringify(body));
  const stored = JSON.parse(p.map.get('case:' + A));
  assert.equal(stored.review.reviewer.id, 'doctor-a');
  assert.equal(stored.review.reviewer.role, 'clinician');
  assert.equal(stored.review.reviewer.name, 'Fictional A');
  assert.ok(!('email' in stored.review.reviewer), 'the review record kept the reviewer address');
});

test('a session whose grant has no account id cannot decide anything', async () => {
  // The grant config is what binds an address to a reviewer account, and it refuses an entry with
  // no account id, so the session is not a clinician at all: signed out, and nothing written. The
  // guard inside the handler is the second lock, for a grant that ever arrives by another route.
  const p = await fixture('');
  const response = await call(review, p, { id: A, decision: 'corrections', note: 'x', corrections: [{ field: 'other', text: 'y' }] });
  assert.equal(response.status, 401, 'a grant with no account id still let a decision through');
  assert.equal(JSON.parse(p.map.get('case:' + A)).review, undefined, 'something was written');
});

test("the person's view carries the name and the time and never the address", () => {
  const stored = { ...record(A), status: 'corrections',
    review: { decision: 'corrections', note: 'needs the route', corrections: [], at: '2026-12-22T05:00:00.000Z',
      reviewer: { id: 'doctor-a', role: 'clinician', name: 'Fictional A', email: aid } },
    review_history: [{ decision: 'corrections', at: '2026-12-21T05:00:00.000Z', reviewer: { id: 'doctor-b', role: 'clinician', name: 'Fictional B', email: 'beta@example.test' } }] };
  const view = publicCase(stored);
  assert.equal(view.review.reviewer.name, 'Fictional A');
  assert.equal(view.review.reviewer.id, 'doctor-a');
  assert.ok(!('email' in view.review.reviewer), 'the person view carries the reviewer address');
  assert.ok(!('email' in view.review_history[0].reviewer), 'the history carries the reviewer address');
  assert.equal(view.review.at, '2026-12-22T05:00:00.000Z', 'the person view lost the time');
  const summary = caseSummary(stored);
  assert.deepEqual(summary.reviewer, { id: 'doctor-a', role: 'clinician', name: 'Fictional A' });
});

test('the page prints the name and the time, and reads no address', async () => {
  const { readFileSync } = await import('node:fs');
  const render = readFileSync(new URL('../atlas-homz/homzdoctor/render.js', import.meta.url), 'utf8');
  assert.match(render, /review\.reviewer \? review\.reviewer\.name : ''/, 'the review card no longer prints the name');
  assert.match(render, /when\(review\.at\)/, 'the review card no longer prints the time');
  assert.ok(!/review\.reviewer\.email/.test(render), 'the page reads the reviewer address');
});
