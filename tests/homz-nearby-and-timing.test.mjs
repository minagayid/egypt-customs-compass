// Three defects from the audit pass on the live build, all on the emergency path:
// a hospital button that did nothing when location was refused, a detail counter
// that stated a number nothing measured, and a case that took 12 seconds to appear
// because the page waited for the medicine lookup before showing it.
import test from 'node:test';
import assert from 'node:assert/strict';

import { askLocation, locationMessage, locationReason, nearbyPanelHtml, nearbyView, placeQuery } from '../atlas-homz/homzdoctor/nearby-ui.mjs';

// render.js reads the document language at import time, so the document exists
// before it is loaded.
globalThis.document = { documentElement: { lang: 'en' } };
const { detailsMissingText, renderCase } = await import('../atlas-homz/homzdoctor/render.js');
const { onRequestPost: createCase } = await import('../functions/api/homz/cases.js');
const { onRequestGet: nearbyRoute } = await import('../functions/api/homz/nearby.js');
const { insideCountry, countryCode } = await import('../functions/api/homz/geo.mjs');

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
  assert.equal(detailsMissingText(0, 9, 'en'), 'Nothing is missing');
  assert.equal(detailsMissingText(0, 9, 'ar'), 'مفيش حاجة ناقصة');
});

test('both languages count the same thing: what is still missing', () => {
  assert.match(detailsMissingText(9, 9, 'en'), /9 of 9 details still to add/);
  // One numeral system on the page: the Arabic sentence prints the count the way
  // every control beside it prints a number.
  assert.match(detailsMissingText(9, 9, 'ar'), /9/);
  assert.doesNotMatch(detailsMissingText(9, 9, 'ar'), /[٠-٩]/, 'Arabic-Indic digits in a page that prints Latin digits');
});

test('the Arabic noun takes the form the count requires', () => {
  // 3 to 10 take the plural, 11 and up take the singular, and one and two are said
  // without a counted noun at all.
  assert.match(detailsMissingText(9, 9, 'ar'), /تفاصيل/);
  assert.match(detailsMissingText(3, 9, 'ar'), /تفاصيل/);
  assert.match(detailsMissingText(12, 20, 'ar'), /تفصيلة/);
  assert.match(detailsMissingText(1, 9, 'ar'), /تفصيلة واحدة/);
  assert.match(detailsMissingText(2, 9, 'ar'), /تفصيلتين/);
  assert.doesNotMatch(detailsMissingText(9, 9, 'ar'), /تفصيلة/, 'nine is in the plural range');
});

test('a case that carries no completeness block claims no number', () => {
  const html = renderCase({ id: 'x', revision: 1, intake: { story: 'headache' }, labs: null, triage: { level: 'routine' } });
  assert.doesNotMatch(html, /0 of 9/, 'the counter invented a zero');
  assert.doesNotMatch(html, /Nothing is missing/);
});

test('the counter appears when there is something to count', () => {
  const html = renderCase({ id: 'x', revision: 1, intake: { story: 'headache' }, labs: null, triage: { level: 'routine' }, completeness: { filled: 3, total: 9, missing: ['labs'] } });
  assert.match(html, /1 of 9 details still to add/);
});

/* ------------------------------------------- the case before the lookup */

function fakeEnv() {
  const store = new Map();
  return {
    store,
    env: { HOMZ_MODE: 'clinic', HOMZ_KV: { get: async (key) => (store.has(key) ? store.get(key) : null), put: async (key, value) => { store.set(key, value); } } },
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
    const response = await createCase({ request: createRequest({ consent: { acknowledged: true, wording: 'store-note-120d', lang: 'en' }, intake, labs: [], images: [], medicines: 'defer' }), env, waitUntil: undefined });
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
  const response = await createCase({ request: createRequest({ consent: { acknowledged: true, wording: 'store-note-120d', lang: 'en' }, intake: { ...intake, meds: '' }, labs: [], images: [], medicines: 'defer' }), env, waitUntil: undefined });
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

/* ------------------------------------- the panel that arrived and showed nothing */

const goodAnswer = {
  ok: true,
  origin: { lat: 30.0389, lon: 31.2126, resolved_by: 'place name', name: 'الدقي' },
  radius_km: 12,
  places: [
    { name: 'مستشفى الجلاء التعليمى', lat: 30.05, lon: 31.22, km: 3 },
    { name: 'Finy', lat: 30.04, lon: 31.21, km: 0.3 },
  ],
  source: 'OpenStreetMap · Overpass',
  caveat: 'Straight-line distance, not driving time. OpenStreetMap is not a hospital directory: a hospital missing from this list is a gap in the map, not a hospital that does not exist.',
};

test('a good nearby answer reaches the panel: name, distance and caveat', () => {
  const view = nearbyView(goodAnswer, 'en', 'الدقي');
  assert.equal(view.kind, 'places');
  const html = nearbyPanelHtml(view, 'en');
  assert.match(html, /مستشفى الجلاء التعليمى/, 'the place name is not in the panel');
  assert.match(html, /0\.3 km/, 'the distance is not in the panel');
  assert.match(html, /Straight-line distance, not driving time/, 'the caveat is not in the panel');
  assert.match(html, /google\.com\/maps\/dir/, 'no way to get there');
});

test('the Arabic panel prints its distance in the page numeral system and keeps the caveat', () => {
  const html = nearbyPanelHtml(nearbyView(goodAnswer, 'ar', 'الدقي'), 'ar');
  assert.match(html, /0\.3 كم/, 'the distance is not printed as a plain number');
  assert.doesNotMatch(html, /[٠-٩]/, 'Arabic-Indic digits in a page that prints Latin digits');
  assert.doesNotMatch(html, /Straight-line distance/);
  assert.match(html, /الخط المستقيم/);
});

test('a failure reaches the panel as a sentence, never as an empty panel', () => {
  const cases = [
    { ok: false, error: 'no_hospitals_nearby', message: 'No hospitals came back within 12 km.' },
    { ok: false, error: 'place_not_local' },
    { ok: false, error: 'place_not_found' },
    null,
    { ok: true, places: [] },
  ];
  for (const answer of cases) {
    const html = nearbyPanelHtml(nearbyView(answer, 'en', 'الدقي'), 'en');
    assert.ok(html.length > 20, `empty panel for ${JSON.stringify(answer)}`);
    assert.match(html, /data-bad="1"/);
  }
});

test('the case view repaints the panel after it re-renders', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../atlas-homz/homzdoctor/app.js', import.meta.url), 'utf8');
  const showCase = source.slice(source.indexOf('function showCase(record)'));
  const body = showCase.slice(0, showCase.indexOf('\n}\n'));
  assert.match(body, /paintNearby\(\)/, 'a re-render would wipe a hospital list that is on screen');
});

/* --------------------------------------------------- the country a search belongs to */

test('the districts that went to Yemen are now refused or resolved inside Egypt', async () => {
  // The two coordinates the auditor got back for «الدقي» and «المعادي» on their own.
  assert.equal(insideCountry(13.7357, 44.3694, 'eg'), false);
  assert.equal(insideCountry(15.9948, 44.6623, 'eg'), false);
  // And the ones that were right.
  assert.equal(insideCountry(30.0389, 31.2126, 'eg'), true);
  assert.equal(insideCountry(30.0521, 31.3422, 'eg'), true);
});

test('a country code that is not known falls back to the site country, not to no bias', () => {
  assert.equal(countryCode('zz'), 'eg');
  assert.equal(countryCode(''), 'eg');
  assert.equal(countryCode('gb'), 'gb');
});

test('the geocode is asked for one country, and a hit outside it is refused', async () => {
  const restore = globalThis.fetch;
  const seen = [];
  globalThis.fetch = async (url) => {
    seen.push(String(url));
    // Nominatim answering «الدقي» with a point in Yemen.
    if (String(url).includes('nominatim')) {
      return { ok: true, status: 200, json: async () => [{ lat: '13.7357', lon: '44.3694', display_name: 'محربه، اليمن' }] };
    }
    return { ok: true, status: 200, json: async () => ({ elements: [] }) };
  };
  try {
    const request = new Request('https://homz.test/api/homz/nearby?place=' + encodeURIComponent('الدقي') + '&country=eg&lang=ar');
    const response = await nearbyRoute({ request });
    const body = await response.json();
    assert.equal(body.ok, false);
    assert.equal(body.error, 'place_not_local');
    assert.equal(body.places, undefined, 'a clinic in another country was offered');
    assert.match(body.message, /الجيزة/);
    assert.ok(seen.some((url) => url.includes('countrycodes=eg')), 'the geocode was not biased to a country');
  } finally {
    globalThis.fetch = restore;
  }
});

test('a Cairo district inside the country still returns hospitals', async () => {
  const restore = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes('nominatim')) {
      return { ok: true, status: 200, json: async () => [{ lat: '30.0389', lon: '31.2126', display_name: 'الدقي، الجيزة، مصر' }] };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({ elements: [{ lat: 30.05, lon: 31.22, tags: { name: 'مستشفى الجلاء التعليمى' } }] }),
    };
  };
  try {
    const request = new Request('https://homz.test/api/homz/nearby?place=' + encodeURIComponent('الدقي') + '&country=eg');
    const body = await (await nearbyRoute({ request })).json();
    assert.equal(body.ok, true);
    assert.equal(body.places.length, 1);
    assert.equal(body.origin.resolved_by, 'place name');
  } finally {
    globalThis.fetch = restore;
  }
});
