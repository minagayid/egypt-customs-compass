// The release of clinical records is a per-deployment declaration, and a deployment that does not
// declare it is shut. That is the point: the switch cannot be a boolean in source, because then
// staging cannot try a release before production gets it, and it cannot be a silent environment
// variable either, because then anyone can flip it by accident.
//
// What this holds, at the seam a request actually crosses: no declaration is shut, one declaration
// opens the clinical routes and only those, prescribing needs its own second declaration, a value
// that merely looks like "on" releases nothing, and a declaration on a deployment that is not an
// isolated fictional pilot releases nothing either.
import test from 'node:test';
import assert from 'node:assert/strict';

import { clinicalRelease, CLINICAL_RELEASE_DECLARATION } from '../functions/api/homz/_lib.mjs';
import { onRequestGet as casesGet } from '../functions/api/homz/clinic/cases.js';
import { onRequestPost as prescriptionPost } from '../functions/api/homz/clinic/prescription.js';
import { onRequest as middleware } from '../functions/api/homz/_middleware.js';

const O = 'https://pilot.example.test';
const PILOT_KV = { get: async () => null, put: async () => {}, list: async () => ({ keys: [] }) };
const OTHER_KV = { get: async () => null, put: async () => {}, list: async () => ({ keys: [] }) };

// An isolated fictional pilot, exactly as the middleware describes one.
const pilot = (extra = {}) => ({
  HOMZ_MODE: 'clinic', HOMZ_PILOT_MODE: 'synthetic-only', HOMZ_PILOT_ORIGIN: O,
  HOMZ_PILOT_KV: PILOT_KV, HOMZ_KV: OTHER_KV, ...extra,
});

test('a deployment that declares nothing is shut', () => {
  assert.deepEqual(clinicalRelease(pilot()), { clinical: false, prescription: false });
  assert.deepEqual(clinicalRelease({}), { clinical: false, prescription: false });
  assert.deepEqual(clinicalRelease(undefined), { clinical: false, prescription: false });
});

test('the declaration opens clinical records and nothing else', () => {
  const env = pilot({ HOMZ_CLINICAL_RELEASE: CLINICAL_RELEASE_DECLARATION });
  assert.deepEqual(clinicalRelease(env), { clinical: true, prescription: false },
    'opening clinical records also opened prescribing');
});

test('prescribing needs its own declaration', () => {
  const env = pilot({ HOMZ_CLINICAL_RELEASE: CLINICAL_RELEASE_DECLARATION, HOMZ_PRESCRIPTION_RELEASE: CLINICAL_RELEASE_DECLARATION });
  assert.deepEqual(clinicalRelease(env), { clinical: true, prescription: true });
  // A prescription declaration on its own opens nothing: the records it would decide on are shut.
  const alone = pilot({ HOMZ_PRESCRIPTION_RELEASE: CLINICAL_RELEASE_DECLARATION });
  assert.deepEqual(clinicalRelease(alone), { clinical: false, prescription: false });
});

test('a value that reads like a switch releases nothing', () => {
  for (const value of ['on', 'true', '1', 'yes', 'enabled', 'synthetic-pilot', 'pilot-only', 'synthetic-pilot-only!']) {
    assert.equal(clinicalRelease(pilot({ HOMZ_CLINICAL_RELEASE: value })).clinical, false, `"${value}" released clinical records`);
  }
  // The exact declaration counts, case-insensitively and with surrounding space trimmed: that is
  // still somebody writing the declared value, not a switch set by accident.
  assert.equal(clinicalRelease(pilot({ HOMZ_CLINICAL_RELEASE: ' Synthetic-Pilot-Only ' })).clinical, true);
});

test('a declaration on a deployment that is not an isolated pilot releases nothing', () => {
  const declared = { HOMZ_CLINICAL_RELEASE: CLINICAL_RELEASE_DECLARATION };
  assert.equal(clinicalRelease({ HOMZ_MODE: 'clinic', ...declared }).clinical, false, 'no pilot mode, still released');
  assert.equal(clinicalRelease({ ...pilot(declared), HOMZ_PILOT_MODE: 'off' }).clinical, false, 'not synthetic-only, still released');
  assert.equal(clinicalRelease({ ...pilot(declared), HOMZ_PILOT_KV: OTHER_KV }).clinical, false,
    'the pilot store is the main store, so this is not a separate fixture deployment');
  assert.equal(clinicalRelease({ ...pilot(declared), HOMZ_PILOT_KV: undefined }).clinical, false);
});

const get = (env) => casesGet({ env, request: new Request(O + '/api/homz/clinic/cases', { headers: {} }),
  next: () => new Response('delegate', { status: 200 }) });

test('the route answers the same refusal until the deployment declares the release', async () => {
  const shut = await get(pilot());
  assert.equal(shut.status, 403);
  assert.equal((await shut.json()).error, 'clinical_release_disabled');
  // Declared and isolated: the release layer lets the request through to the session check, which
  // is the next thing it does - 401, not 403, and nothing read.
  const open = await get(pilot({ HOMZ_CLINICAL_RELEASE: CLINICAL_RELEASE_DECLARATION }));
  assert.equal(open.status, 401, 'the declared deployment still refused at the release layer');
});

test('prescription stays shut on a deployment that declared only clinical records', async () => {
  const response = await prescriptionPost({ env: pilot({ HOMZ_CLINICAL_RELEASE: CLINICAL_RELEASE_DECLARATION }),
    request: new Request(O + '/api/homz/clinic/prescription', { method: 'POST',
      headers: { 'content-type': 'application/json', origin: O }, body: JSON.stringify({ id: 'x' }) }),
    next: () => new Response('delegate', { status: 200 }) });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error, 'clinical_release_disabled');
});

test('the middleware lets the decision through to the handler, and nothing else new', async () => {
  // The allow-list is what decides which routes exist on a pilot at all. The review route was
  // missing from it, so a pilot could read a case and never record what needs correcting.
  const env = pilot();
  const call = async (path, method) => {
    let delegated = false;
    const response = await middleware({ env,
      request: new Request(O + path, { method, headers: { origin: O } }),
      next: () => { delegated = true; return new Response('delegate', { status: 200 }); } });
    return { delegated, status: response ? response.status : 0 };
  };
  assert.equal((await call('/api/homz/clinic/review', 'POST')).delegated, true, 'the decision route never reaches its handler');
  assert.equal((await call('/api/homz/clinic/cases', 'GET')).delegated, true);
  // The approval mechanism is named now, because a clinician who can read a case and not decide
  // its prescription is a dead end. Naming it does not open it: its own declaration still refuses,
  // which the prescription test above holds.
  assert.equal((await call('/api/homz/clinic/prescription', 'POST')).delegated, true,
    'the approval route never reaches its handler');
  // Still closed to everything the pilot does not name.
  const other = await call('/api/homz/assess', 'POST');
  assert.equal(other.delegated, false, 'a route the pilot does not name reached a handler');
  assert.equal(other.status, 403);
});
