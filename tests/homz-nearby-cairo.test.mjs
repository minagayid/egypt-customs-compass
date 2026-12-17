// The emergency-department lookup, against the failure QA found: a search for
// Cairo came back as "the map service did not answer" with an origin of 0,0.
//
// The cause was Number(null) === 0: an absent lat/lon read as a real coordinate,
// so the place-name branch never ran and Overpass was asked about the Gulf of
// Guinea. These tests stub fetch and assert what was asked and what came back.
import test from 'node:test';
import assert from 'node:assert/strict';

import { onRequestGet, readOverpass } from '../functions/api/homz/nearby.js';

const CAIRO = { lat: '30.0444', lon: '31.2357', display_name: 'القاهرة, مصر' };
const HOSPITAL = { type: 'node', id: 1, lat: 30.05, lon: 31.24, tags: { name: 'مستشفى القصر العيني' } };

function stubFetch({ nominatim = [], nominatimHospitals = [], overpass = [], status = 200 } = {}) {
  const calls = [];
  const fake = async (url, options) => {
    calls.push({ url: String(url), method: (options && options.method) || 'GET', body: options && options.body });
    const target = String(url);
    if (target.includes('nominatim')) {
      // The geocoder is asked twice with different questions: once to turn a
      // place into a point, once (as a fallback) for hospitals in a box.
      const body = target.includes('q=hospital') ? nominatimHospitals : nominatim;
      return { ok: true, status: 200, json: async () => body };
    }
    if (target.includes('overpass')) {
      if (status !== 200) return { ok: false, status, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => ({ elements: overpass }) };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };
  return { fake, calls };
}

const call = (query) => onRequestGet({ request: new Request('https://local.invalid/api/homz/nearby?' + query) });

test('a place name is geocoded instead of being searched at 0,0', async () => {
  const { fake, calls } = stubFetch({ nominatim: [CAIRO], overpass: [HOSPITAL] });
  const restore = globalThis.fetch;
  globalThis.fetch = fake;
  try {
    const response = await call('place=Cairo');
    const body = await response.json();
    assert.equal(body.ok, true);
    assert.equal(body.origin.lat, 30.0444);
    assert.equal(body.origin.resolved_by, 'place name');
    assert.equal(body.places[0].name, 'مستشفى القصر العيني');
    // The geocoder was asked about Cairo, and Overpass was asked about Cairo.
    assert.ok(calls.some((c) => c.url.includes('nominatim') && c.url.includes('q=Cairo')), 'no geocode call');
    const overpass = calls.find((c) => c.url.includes('overpass'));
    assert.ok(overpass.body.includes('30.0444'), 'Overpass was not asked about the resolved point');
    assert.ok(!overpass.body.includes(',0,0'), 'Overpass was asked about 0,0');
  } finally {
    globalThis.fetch = restore;
  }
});

test('an Arabic place name works the same way', async () => {
  const { fake } = stubFetch({ nominatim: [CAIRO], overpass: [HOSPITAL] });
  const restore = globalThis.fetch;
  globalThis.fetch = fake;
  try {
    const body = await (await call('place=' + encodeURIComponent('القاهرة'))).json();
    assert.equal(body.ok, true);
    assert.equal(body.origin.resolved_by, 'place name');
  } finally {
    globalThis.fetch = restore;
  }
});

test('a place that geocodes but has no hospitals says that, and is not called a service failure', async () => {
  const { fake } = stubFetch({ nominatim: [CAIRO], overpass: [] });
  const restore = globalThis.fetch;
  globalThis.fetch = fake;
  try {
    const body = await (await call('place=Cairo')).json();
    assert.equal(body.ok, false);
    assert.equal(body.error, 'no_hospitals_nearby');
    assert.match(body.message, /No hospitals came back within 12 km of/);
    assert.match(body.message, /القاهرة/);
  } finally {
    globalThis.fetch = restore;
  }
});

test('a place that cannot be found says so, rather than reporting a map outage', async () => {
  const { fake } = stubFetch({ nominatim: [], overpass: [] });
  const restore = globalThis.fetch;
  globalThis.fetch = fake;
  try {
    const response = await call('place=NowhereAtAll12345');
    assert.equal(response.status, 404);
    const body = await response.json();
    assert.equal(body.error, 'place_not_found');
  } finally {
    globalThis.fetch = restore;
  }
});

test('a browser coordinate still works and needs no geocoding', async () => {
  const { fake, calls } = stubFetch({ overpass: [HOSPITAL] });
  const restore = globalThis.fetch;
  globalThis.fetch = fake;
  try {
    const body = await (await call('lat=30.0444&lon=31.2357')).json();
    assert.equal(body.ok, true);
    assert.equal(body.origin.resolved_by, 'browser');
    assert.equal(calls.filter((c) => c.url.includes('nominatim')).length, 0);
  } finally {
    globalThis.fetch = restore;
  }
});

test('no coordinate and no place asks for one instead of searching 0,0', async () => {
  const { fake, calls } = stubFetch({});
  const restore = globalThis.fetch;
  globalThis.fetch = fake;
  try {
    const response = await call('');
    assert.equal(response.status, 400);
    const body = await response.json();
    assert.equal(body.error, 'location_required');
    assert.equal(calls.length, 0, 'something was called with no location');
  } finally {
    globalThis.fetch = restore;
  }
});

test('the Overpass reader rejects an HTML error page and an XML error', () => {
  assert.deepEqual(readOverpass({ elements: [] }), []);
  assert.deepEqual(readOverpass({ elements: [HOSPITAL] }), [HOSPITAL]);
  assert.equal(readOverpass('<html>busy</html>'), null);
  assert.equal(readOverpass(null), null);
});
