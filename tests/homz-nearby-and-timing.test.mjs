// Three defects from the audit pass on the live build, all on the emergency path:
// a hospital button that did nothing when location was refused, a detail counter
// that stated a number nothing measured, and a case that took 12 seconds to appear
// because the page waited for the medicine lookup before showing it.
import test from 'node:test';
import assert from 'node:assert/strict';

import { askLocation, locationMessage, locationReason, placeQuery } from '../atlas-homz/homzdoctor/nearby-ui.mjs';

// render.js reads the document language at import time, so the document exists
// before it is loaded.
globalThis.document = { documentElement: { lang: 'en' } };
const { detailsGivenText, renderCase } = await import('../atlas-homz/homzdoctor/render.js');
const { onRequestPost: createCase } = await import('../functions/api/homz/cases.js');

const never = () => new Promise(() => {});

function fakeTimers() {
  const timers = new Map();
  let next = 1;
  return {
    setTimer: (fn) => { const id = next++; timers.set(id, fn); return id; },
    clearTimer: (id) => { timers.delete(id); },
    fireAll: () => { for (const [id, fn] of [...timers]) { timers.delete(id); fn(); } },
  };
}

/* --------------------------------------------------- the hospital button */

test('a refused location is reported as refused', async () => {
  const geolocation = { getCurrentPosition: (_ok, fail) => fail({ code: 1, message: 'denied' }) };
  const result = await askLocation(geolocation);
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'denied');
});

test('a browser that never calls back still answers, on our own timer', async () => {
  const clock = fakeTimers();
  const geolocation = { getCurrentPosition: () => {} };
  const pending = askLocation(geolocation, { timeoutMs: 50, setTimer: clock.setTimer, clearTimer: clock.clearTimer });
  clock.fireAll();
  const result = await pending;
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'timeout');
});

test('no geolocation at all is its own reason, not silence', async () => {
  assert.equal((await askLocation(undefined)).reason, 'unsupported');
  assert.equal((await askLocation({ getCurrentPosition: () => { throw new Error('nope'); } })).reason, 'unavailable');
});

test('an error code maps to a reason the message can use', () => {
  assert.equal(locationReason({ code: 1 }), 'denied');
  assert.equal(locationReason({ code: 2 }), 'unavailable');
  assert.equal(locationReason({ code: 3 }), 'timeout');
  assert.equal(locationReason(undefined), 'unavailable');
});

test('the message says what happened and points at the place field, in both languages', () => {
  for (const reason of ['denied', 'unavailable', 'timeout', 'unsupported']) {
    const en = locationMessage('en', reason);
    assert.match(en, /Type an area or a landmark/);
    assert.doesNotMatch(en, /no hospitals/i, 'the message must not read as "there is no hospital"');
    assert.match(locationMessage('ar', reason), /اكتب المنطقة/);
  }
});

test('an empty place is refused so the button says something', () => {
  assert.equal(placeQuery('   '), '');
  assert.equal(placeQuery('a'), '');
  assert.equal(placeQuery('  الدقي، الجيزة '), 'الدقي، الجيزة');
});

test('the place field is rendered with the emergency actions, not only after a failure', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../atlas-homz/homzdoctor/render.js', import.meta.url), 'utf8');
  const block = source.slice(source.indexOf('export function emergencyActions()'));
  const markup = block.slice(0, block.indexOf('\n}\n'));
  assert.match(markup, /name="place"/, 'the place input is missing from the emergency card');
  assert.doesNotMatch(markup, /data-place[^>]*hidden/);
  assert.match(markup, /class="hd-nearby" hidden/, 'the results box is the thing that starts hidden');
});

/* ------------------------------------------------------- the detail count */

test('a case with nothing missing says so, in both languages', () => {
  assert.equal(detailsGivenText(9, 9, 'en'), 'Every detail is given');
  assert.equal(detailsGivenText(9, 9, 'ar'), 'كل التفاصيل مكتوبة');
});

test('the Arabic count uses Arabic-Indic digits and the right plural', () => {
  const five = detailsGivenText(5, 9, 'ar');
  assert.doesNotMatch(five, /[0-9]/, `Latin digits in an Arabic sentence: ${five}`);
  assert.match(five, /تفاصيل/);
  const twelve = detailsGivenText(12, 20, 'ar');
  assert.match(twelve, /تفصيلة/, '11 and up take the singular');
  assert.match(detailsGivenText(0, 9, 'ar'), /٩/);
});

test('a case that carries no completeness block claims no number', () => {
  const html = renderCase({ id: 'x', revision: 1, intake: { story: 'headache' }, labs: null, triage: { level: 'routine' } });
  assert.doesNotMatch(html, /0 of 9/, 'the counter invented a zero');
  assert.doesNotMatch(html, /Every detail is given/);
});

test('the counter appears when there is something to count', () => {
  const html = renderCase({ id: 'x', revision: 1, intake: { story: 'headache' }, labs: null, triage: { level: 'routine' }, completeness: { filled: 3, total: 9, missing: ['labs'] } });
  assert.match(html, /3 of 9 details given/);
});

/* ------------------------------------------- the case before the lookup */

function fakeEnv() {
  const store = new Map();
  return {
    store,
    env: { HOMZ_KV: { get: async (key) => (store.has(key) ? store.get(key) : null), put: async (key, value) => { store.set(key, value); } } },
  };
}

function createRequest(body) {
  return new Request('https://homz.test/api/homz/cases', {
    method: 'POST',
    headers: { origin: 'https://homz.test', 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

const intake = {
  story: 'وجع في الصدر وضيق نفس من ساعة، عندي ٥٠ سنة، شدته ٨ من ١٠',
  age: '18-64', duration: 'd1', severity: 8, meds: 'باراسيتامول 500 مجم\nوارفارين 5 مجم',
};

test('a deferred case comes back without waiting for the medicine lookup', async () => {
  const restore = globalThis.fetch;
  globalThis.fetch = never;
  const { env, store } = fakeEnv();
  try {
    const started = Date.now();
    // No background hook here: this test is about the response, and the retry has
    // its own tests in homz-medicines-late.
    const response = await createCase({ request: createRequest({ intake, labs: [], images: [], medicines: 'defer' }), env, waitUntil: undefined });
    const elapsed = Date.now() - started;
    assert.equal(response.status, 201);
    assert.ok(elapsed < 1500, `the create waited ${elapsed}ms on a lookup it deferred`);
    const body = await response.json();
    assert.equal(body.case.medicines.pending, true);
    assert.equal(body.case.medicines.rows.length, 0);
    assert.ok(store.size >= 1, 'the case was not stored');
  } finally {
    globalThis.fetch = restore;
  }
});

test('a case with no medicines listed has nothing pending', async () => {
  const { env } = fakeEnv();
  const response = await createCase({ request: createRequest({ intake: { ...intake, meds: '' }, labs: [], images: [], medicines: 'defer' }), env, waitUntil: undefined });
  const body = await response.json();
  assert.equal(Boolean(body.case.medicines.pending), false);
  assert.equal(body.case.medicines.timed_out, false);
});

test('a pending check is shown as pending, with no medicine named', () => {
  const html = renderCase({
    id: 'x', revision: 1,
    intake: { story: 'headache', meds: ['وارفارين'] },
    labs: null, triage: { level: 'routine' },
    medicines: { rows: [], interactions: [], steps: [], timed_out: false, pending: true },
  });
  assert.match(html, /data-meds="pending"/);
  assert.doesNotMatch(html, /RxCUI/);
});
