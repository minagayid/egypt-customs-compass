// The list under "nearest emergency department" mixed in a pharmacy 5.5 km away, an
// oncology centre and an entry whose whole name was "38". A person in an emergency
// does not read the caveat, so each row has to be classified before it is shown.
import test from 'node:test';
import assert from 'node:assert/strict';

import { classifyFacility, rankFacilities, usableName } from '../functions/api/homz/facilities.mjs';

globalThis.document = { documentElement: { lang: 'ar' } };
const { nearbyPanelHtml, nearbyView } = await import('../atlas-homz/homzdoctor/nearby-ui.mjs');
const { onRequestGet: nearbyRoute } = await import('../functions/api/homz/nearby.js');

const el = (name, tags = {}) => ({ lat: 30, lon: 31, tags: { name, ...tags } });

test('a pharmacy is a pharmacy however it is tagged', () => {
  assert.equal(classifyFacility(el('Pharmancy')).kind, 'pharmacy');
  assert.equal(classifyFacility(el('صيدلية العزبي')).kind, 'pharmacy');
  // Pharmacies tagged as hospitals are common in Cairo, and the tag must not win.
  assert.equal(classifyFacility(el('صيدلية النور', { amenity: 'hospital' })).kind, 'pharmacy');
  assert.equal(classifyFacility(el('Elnour Pharmacy', { healthcare: 'hospital' })).kind, 'pharmacy');
});

test('a name that is only a number tells nobody anything', () => {
  assert.equal(classifyFacility(el('38')).kind, 'unnamed');
  assert.equal(classifyFacility(el('38')).keep, false);
  assert.equal(classifyFacility(el('  ')).kind, 'unnamed');
  assert.equal(usableName('١٢٣'), '');
  assert.equal(usableName('مستشفى ٥٧٣'), 'مستشفى ٥٧٣');
});

test('hospitals, clinics and cancer centres keep their own kind', () => {
  assert.equal(classifyFacility(el('مستشفى الفتح الإسلامي')).kind, 'hospital');
  assert.equal(classifyFacility(el('Alaa Ezzat Hospital')).kind, 'hospital');
  assert.equal(classifyFacility(el('دار السلام للأورام (هرمل)')).kind, 'oncology');
  assert.equal(classifyFacility(el('عيادة الجلدية')).kind, 'clinic');
  assert.equal(classifyFacility(el('Something Unclear')).kind, 'unknown');
});

test('a pharmacy or a lab is kept out of the main list, not silently dropped', () => {
  const pharmacy = classifyFacility(el('Pharmancy'));
  const lab = classifyFacility(el('معمل التحاليل'));
  assert.equal(pharmacy.keep, false);
  assert.equal(lab.keep, false);
  assert.equal(classifyFacility(el('مستشفى الجلاء')).keep, true);
});

test('hospitals lead the list, then the unconfirmed, then clinics', () => {
  const ranked = rankFacilities([
    { name: 'عيادة', kind: 'clinic', km: 0.2, emergency: null },
    { name: 'غير واضح', kind: 'unknown', km: 0.3, emergency: null },
    { name: 'مستشفى بعيد', kind: 'hospital', km: 4, emergency: null },
    { name: 'مستشفى قريب', kind: 'hospital', km: 1.1, emergency: true },
  ]);
  assert.deepEqual(ranked.map((r) => r.name), ['مستشفى قريب', 'مستشفى بعيد', 'غير واضح', 'عيادة']);
});

test('the route drops the pharmacy and the numeric name and ranks the hospital first', async () => {
  const restore = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes('nominatim')) {
      return { ok: true, status: 200, json: async () => [{ lat: '29.96', lon: '31.25', display_name: 'المعادي، القاهرة' }] };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        elements: [
          { lat: 29.97, lon: 31.26, tags: { name: 'Pharmancy', amenity: 'pharmacy' } },
          { lat: 29.98, lon: 31.27, tags: { name: '38' } },
          { lat: 29.99, lon: 31.28, tags: { name: 'دار السلام للأورام (هرمل)' } },
          { lat: 29.96, lon: 31.251, tags: { name: 'مستشفى الفتح الإسلامي', amenity: 'hospital' } },
          { lat: 29.95, lon: 31.252, tags: { name: 'Alaa Ezzat Hospital' } },
        ],
      }),
    };
  };
  try {
    const request = new Request('https://homz.test/api/homz/nearby?place=' + encodeURIComponent('المعادي') + '&country=eg');
    const body = await (await nearbyRoute({ request })).json();
    assert.equal(body.ok, true);
    const names = body.places.map((p) => p.name);
    assert.equal(names[0], 'مستشفى الفتح الإسلامي', `the nearest hospital is not first: ${names.join(', ')}`);
    assert.ok(!names.includes('Pharmancy'), 'a pharmacy was listed under an emergency heading');
    assert.ok(!names.includes('38'), 'a numeric-only name took a row');
    assert.ok(names.includes('دار السلام للأورام (هرمل)'), 'the cancer centre should stay, labelled');
    assert.equal(body.places.find((p) => p.name.includes('أورام')).kind, 'oncology');
    assert.equal(body.excluded.pharmacy, 1);
    assert.equal(body.excluded.unnamed, 1);
  } finally {
    globalThis.fetch = restore;
  }
});

test('every row says what it is, and the pharmacy line appears when one was left out', () => {
  const view = nearbyView({
    ok: true,
    places: [
      { name: 'مستشفى الفتح الإسلامي', kind: 'hospital', km: 1.1, lat: 29.96, lon: 31.25 },
      { name: 'دار السلام للأورام (هرمل)', kind: 'oncology', km: 6.7, lat: 29.9, lon: 31.3 },
      { name: 'Something Unclear', kind: 'unknown', km: 2, lat: 29.95, lon: 31.26 },
    ],
    excluded: { pharmacy: 1, laboratory: 0, unnamed: 2 },
    caveat: 'Straight-line distance, not driving time.',
  }, 'ar', 'المعادي');
  const html = nearbyPanelHtml(view, 'ar');
  assert.match(html, /data-kind="hospital"[^>]*>مستشفى</);
  assert.match(html, /data-kind="oncology"[^>]*>مركز أورام</);
  assert.match(html, /data-kind="unknown"[^>]*>مش متأكدين إنه مستشفى</);
  assert.match(html, /صيدليات أو معامل/, 'nothing tells the reader a pharmacy was left out');
  assert.match(html, /الخط المستقيم/, 'the caveat is still there');
});

test('with nothing left out there is no pharmacy line', () => {
  const html = nearbyPanelHtml(nearbyView({
    ok: true,
    places: [{ name: 'مستشفى', kind: 'hospital', km: 1, lat: 30, lon: 31 }],
    excluded: { pharmacy: 0, laboratory: 0, unnamed: 0 },
    caveat: 'Straight-line distance, not driving time.',
  }, 'en', 'x'), 'en');
  assert.doesNotMatch(html, /left out of this list/);
});
