// The Prepare button once waited forever. These pin the floor under every wait on
// the way to the result, and the server side that makes the wait short.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CREATE_TIMEOUT_MS, WaitTimeout, createTimedOutMessage, medicinesIncompleteMessage, withTimeout,
} from '../atlas-homz/homzdoctor/waits.mjs';
import { lookupMedicines } from '../functions/api/homz/_lib.mjs';

const never = () => new Promise(() => {});

test('a request that never answers is cut off, and says why', async () => {
  const started = Date.now();
  await assert.rejects(withTimeout(never(), 60, 'medicines'), (error) => {
    assert.ok(error instanceof WaitTimeout);
    assert.equal(error.label, 'medicines');
    return true;
  });
  const elapsed = Date.now() - started;
  assert.ok(elapsed < 500, `took ${elapsed}ms to give up on a 60ms budget`);
});

test('a fast answer passes straight through and leaves no timer behind', async () => {
  assert.equal(await withTimeout(Promise.resolve('case'), 5000, 'create'), 'case');
});

test('a rejection is passed through as itself, not turned into a timeout', async () => {
  await assert.rejects(withTimeout(Promise.reject(new Error('server said no')), 5000, 'create'), /server said no/);
});

test('the create timeout is short enough for a person to wait through', () => {
  assert.ok(CREATE_TIMEOUT_MS <= 20000, `create timeout is ${CREATE_TIMEOUT_MS}ms`);
});

test('both messages say what happened and what to do, in both languages', () => {
  assert.match(medicinesIncompleteMessage('en'), /case was saved/);
  assert.match(medicinesIncompleteMessage('en'), /prescriber has to check/);
  assert.match(medicinesIncompleteMessage('ar'), /الحالة اتحفظت/);
  assert.match(createTimedOutMessage('en'), /may already be saved/);
  assert.match(createTimedOutMessage('ar'), /ممكن تكون اتحفظت/);
});

test('the server side of the medicines lookup gives up inside its budget', async () => {
  const restore = globalThis.fetch;
  globalThis.fetch = never;
  try {
    const started = Date.now();
    const result = await lookupMedicines(['warfarin', 'ibuprofen'], { budgetMs: 150 });
    const elapsed = Date.now() - started;
    assert.equal(result.timed_out, true);
    assert.ok(elapsed < 1500, `lookup held the request for ${elapsed}ms on a 150ms budget`);
    assert.equal(result.rows.length, 2);
    // Not "unavailable": nothing was learned about these names, and the row says so
    // rather than claiming a result it does not have.
    assert.ok(result.rows.every((row) => row.status === 'unconfirmed'), JSON.stringify(result.rows));
    assert.equal(result.interactions.length, 0, 'no interaction may be claimed when the check did not finish');
    // The budget step is the record that the check did not finish, and it travels
    // with the case so the page and the clinician both see it.
    assert.ok(result.steps.some((step) => step.step === 'medicines-budget' && step.ok === false), JSON.stringify(result.steps));
  } finally {
    globalThis.fetch = restore;
  }
});

test('a normal medicines lookup still resolves names', async () => {
  const restore = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes('rxnav')) {
      return { ok: true, status: 200, json: async () => ({ approximateGroup: { candidate: [{ rxcui: '11289', name: 'warfarin' }] } }) };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };
  try {
    const result = await lookupMedicines(['وارفارين'], { budgetMs: 2000 });
    // The service answered an Arabic name with a Latin one. That is an approximate match by
    // definition - the name asked for is not in the list it returned - so the row says nearest
    // candidate and keeps the score, rather than calling it resolved.
    assert.equal(result.rows[0].status, 'closest');
    assert.equal(result.rows[0].rxcui, '11289');
    assert.ok(Array.isArray(result.rows[0].alternatives), 'the nearest candidate kept no alternatives');
    assert.equal(result.timed_out, false);
  } finally {
    globalThis.fetch = restore;
  }
});

globalThis.document = { documentElement: { lang: 'en' } };

test('an unfinished medicine check is printed as unfinished, and shows no reading', async () => {
  const { renderCase } = await import('../atlas-homz/homzdoctor/render.js');
  const base = {
    id: 'case-1', revision: 1, token: 't',
    intake: { story: 'headache', meds: ['warfarin', 'ibuprofen'], allergies: 'none', age: 'adult', sex: 'male' },
    labs: { rows: [] },
    triage: { level: 'routine', reasons: [] },
    medicines: {
      rows: [{ input: 'warfarin', status: 'unconfirmed', rxcui: null, name: null }],
      interactions: [],
      timed_out: true,
    },
  };
  const html = renderCase(base);
  assert.match(html, /data-meds="incomplete"/);
  assert.match(html, /medicine check did not finish/);
  assert.doesNotMatch(html, /RxCUI/, 'a name was shown for a check that did not finish');

  // The other direction, so the test cannot pass by never showing medicines at all.
  const finished = renderCase({ ...base, medicines: { rows: [{ input: 'warfarin', status: 'matched', rxcui: '11289', name: 'warfarin' }], interactions: [], timed_out: false } });
  assert.doesNotMatch(finished, /data-meds="incomplete"/);
  assert.match(finished, /RxCUI 11289/);
});

test('the review poll has a floor as well as the button', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../atlas-homz/homzdoctor/app.js', import.meta.url), 'utf8');
  const poll = source.slice(source.indexOf('async function refresh(quiet)'));
  const body = poll.slice(0, poll.indexOf('\n}\n'));
  assert.match(body, /withTimeout\(fetch\(/, 'the poll awaits a fetch with no timeout');
  assert.match(body, /CASE_TIMEOUT_MS/);
});
