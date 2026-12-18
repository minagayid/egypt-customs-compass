// A medicine lookup that ran out of its budget is delayed, not lost: one retry runs
// behind the response and writes into the case. These pin the rule that makes that
// safe - the retry can only replace an unfinished check with a finished one, on a
// case no clinician has reviewed yet.
import test from 'node:test';
import assert from 'node:assert/strict';

import { lateMedicineMerge, scheduleMedicineRetry } from '../functions/api/homz/_lib.mjs';

const ID = '11111111-2222-3333-4444-555555555555';

function fakeEnv() {
  const store = new Map();
  return {
    store,
    env: {
      // These tests drive the storing path, so they say what the deployment is.
      HOMZ_MODE: 'clinic',
      HOMZ_KV: {
        get: async (key) => (store.has(key) ? store.get(key) : null),
        put: async (key, value) => { store.set(key, value); },
      },
    },
  };
}

function unfinishedCase(extra = {}) {
  return {
    id: ID, revision: 3, updated_at: '2026-12-18T00:00:00.000Z', review: null,
    intake: { meds: ['warfarin', 'ibuprofen'], story: 'x' },
    medicines: { rows: [{ input: 'warfarin', status: 'unconfirmed' }], interactions: [], steps: [], timed_out: true },
    provenance: [{ step: 'intake', ok: true }],
    ...extra,
  };
}

const finished = {
  rows: [{ input: 'warfarin', status: 'matched', rxcui: '11289', name: 'warfarin' }],
  interactions: [], steps: [], timed_out: false,
};

test('a finished retry replaces an unfinished check, and says it landed late', () => {
  const merged = lateMedicineMerge(unfinishedCase(), finished, '2026-12-18T01:00:00.000Z');
  assert.equal(merged.medicines.timed_out, false);
  assert.equal(merged.medicines.late, true);
  assert.equal(merged.updated_at, '2026-12-18T01:00:00.000Z');
  assert.equal(merged.revision, 3, 'the revision is not bumped, so a concurrent edit is not confused');
  assert.ok(merged.provenance.some((step) => step.step === 'medicines-late'));
});

test('a retry that also ran out of its budget is thrown away', () => {
  assert.equal(lateMedicineMerge(unfinishedCase(), { ...finished, timed_out: true }, 'now'), null);
});

test('nothing is written onto a case a clinician has already reviewed', () => {
  assert.equal(lateMedicineMerge(unfinishedCase({ review: { decision: 'approved' } }), finished, 'now'), null);
});

test('a case that already has a finished check is left alone', () => {
  const done = unfinishedCase({ medicines: { ...finished, timed_out: false } });
  assert.equal(lateMedicineMerge(done, finished, 'now'), null);
});

test('the retry runs behind the response and writes the finished check', async () => {
  const { env, store } = fakeEnv();
  store.set('case:' + ID, JSON.stringify(unfinishedCase()));

  const restore = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes('rxnav')) {
      return { ok: true, status: 200, json: async () => ({ approximateGroup: { candidate: [{ rxcui: '11289', name: 'warfarin' }] } }) };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const pending = [];
  try {
    const scheduled = await scheduleMedicineRetry(env, ID, (promise) => pending.push(promise));
    assert.equal(scheduled, true);
    assert.equal(pending.length, 1);
    await Promise.all(pending);
    const saved = JSON.parse(store.get('case:' + ID));
    assert.equal(saved.medicines.timed_out, false);
    assert.equal(saved.medicines.late, true);
  } finally {
    globalThis.fetch = restore;
  }
});

test('the retry does nothing when a clinician got there first', async () => {
  const { env, store } = fakeEnv();
  store.set('case:' + ID, JSON.stringify(unfinishedCase({ review: { decision: 'approved' } })));
  const before = store.get('case:' + ID);
  const pending = [];
  await scheduleMedicineRetry(env, ID, (promise) => pending.push(promise));
  await Promise.all(pending);
  assert.equal(store.get('case:' + ID), before, 'the reviewed case was rewritten');
});

test('with no waitUntil to run on, the retry is skipped rather than run inline', async () => {
  const { env } = fakeEnv();
  assert.equal(await scheduleMedicineRetry(env, ID, undefined), false);
});
