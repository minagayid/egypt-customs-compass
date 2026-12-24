// A radiograph has no scale in it, so the page calibrates on a known length and
// measures against it. These tests pin the arithmetic and the comparison, and
// they pin the refusals: no calibration, no measurement.

import test from 'node:test';
import assert from 'node:assert/strict';
import { distancePx, scaleFrom, measureMm, compareToLibrary, readingLine, round1 } from '../lib/dental/radiograph.mjs';

test('distance is the straight line between the two clicks', () => {
  assert.equal(distancePx({ x: 0, y: 0 }, { x: 3, y: 4 }), 5);
  assert.equal(distancePx({ x: 10, y: 10 }, { x: 10, y: 10 }), 0);
  assert.equal(distancePx(null, { x: 1, y: 1 }), null);
});

test('a calibration of 100 px for 10 mm gives a tenth of a millimetre per pixel', () => {
  const scale = scaleFrom({ x: 0, y: 0 }, { x: 100, y: 0 }, 10);
  assert.equal(scale.px, 100);
  assert.equal(scale.mmPerPx, 0.1);
  assert.equal(measureMm({ x: 0, y: 0 }, { x: 75, y: 0 }, scale).mm, 7.5);
});

test('a zero-length or unmeasured calibration is refused, not turned into a scale', () => {
  assert.equal(scaleFrom({ x: 5, y: 5 }, { x: 5, y: 5 }, 10), null);
  assert.equal(scaleFrom({ x: 0, y: 0 }, { x: 100, y: 0 }, 0), null);
  assert.equal(scaleFrom({ x: 0, y: 0 }, { x: 100, y: 0 }, 'ten'), null);
});

test('measuring without a calibration gives nothing', () => {
  assert.equal(measureMm({ x: 0, y: 0 }, { x: 10, y: 0 }, null), null);
  assert.equal(measureMm({ x: 0, y: 0 }, { x: 10, y: 0 }, { mmPerPx: 0 }), null);
});

test('a measurement inside the tolerance is called inside, not over or under', () => {
  const record = { crown_length: 9.3 };
  assert.equal(compareToLibrary(9.4, record).state, 'inside');
  assert.equal(compareToLibrary(8.9, record).state, 'inside');
  assert.equal(compareToLibrary(10.6, record).state, 'longer');
  assert.equal(compareToLibrary(7.9, record).state, 'shorter');
  assert.equal(compareToLibrary(10.6, record).diff, 1.3);
});

test('a tooth with no published figure says so instead of comparing', () => {
  assert.equal(compareToLibrary(9.1, { crown_length: null }).state, 'no-library-figure');
  assert.equal(compareToLibrary(9.1, null).state, 'no-library-figure');
  assert.equal(compareToLibrary(0, { crown_length: 9.3 }).state, 'no-measurement');
});

test('the reading line carries the same numbers the measurement produced', () => {
  const scale = scaleFrom({ x: 0, y: 0 }, { x: 200, y: 0 }, 20);
  const reading = measureMm({ x: 0, y: 0 }, { x: 93, y: 0 }, scale);
  assert.equal(readingLine(reading), '93 px = 9.3 mm');
  assert.equal(readingLine(null), null);
});

test('rounding keeps one decimal and does not drift', () => {
  assert.equal(round1(9.25), 9.3);
  assert.equal(round1(9.24), 9.2);
});

// The panel is a string of HTML plus a bind function, and the failure mode that
// bites is an id rendered in one and looked up in the other. This reads the page
// source and the dictionary, so a renamed id or a missing translation fails here
// instead of showing up as a dead control in a clinic.
import { readFileSync } from 'node:fs';

const PAGE = readFileSync(new URL('../atlas-dentaloop/lab/denta.js', import.meta.url), 'utf8');
const I18N = readFileSync(new URL('../atlas-dentaloop/lab/i18n.js', import.meta.url), 'utf8');

test('the radiograph panel renders the ids its binding looks for', () => {
  const section = PAGE.slice(PAGE.indexOf('function rxSection()'), PAGE.indexOf('function rxSay()'));
  const binding = PAGE.slice(PAGE.indexOf('function rxBind($)'), PAGE.indexOf('function render()'));
  for (const id of ['rx-file', 'rx-mm', 'rx-canvas']) {
    assert.ok(section.includes(`id="${id}"`), `rxSection does not render ${id}`);
    assert.ok(binding.includes(`$('${id}')`), `rxBind does not wire ${id}`);
  }
});

test('every radiograph string the page asks for exists in all eight languages', () => {
  const mod = { exports: {} };
  new Function('module', 'exports', 'self', I18N)(mod, mod.exports, undefined);
  const S = mod.exports.S;
  const langs = Object.keys(S);
  assert.equal(langs.length, 8);
  const used = [...PAGE.matchAll(/T\('(rx[A-Za-z_]*)'/g)].map((m) => m[1]);
  const dynamic = ['rx_longer', 'rx_shorter'];
  for (const key of new Set([...used, ...dynamic])) {
    for (const lang of langs) {
      assert.ok(S[lang][key], `${lang} is missing ${key}`);
    }
  }
});

test('the panel says the image stays on the device', () => {
  const mod = { exports: {} };
  new Function('module', 'exports', 'self', I18N)(mod, mod.exports, undefined);
  for (const lang of Object.keys(mod.exports.S)) {
    assert.match(mod.exports.S[lang].rx_local, /browser|المتصفح|navigateur|navegador|Browser|браузере|ब्राउज़र|浏览器/);
  }
});

test('the opening line agrees with the panel below it', () => {
  const mod = { exports: {} };
  new Function('module', 'exports', 'self', I18N)(mod, mod.exports, undefined);
  const S = mod.exports.S;
  // The sentence that used to say the page does not read X-rays now says what the
  // panel does: it measures on the film you bring, and finds nothing by itself.
  assert.doesNotMatch(S.en.det, /does not read X-rays/i);
  assert.match(S.en.det, /measures on the radiograph you bring/i);
  assert.match(S.en.det, /does not find teeth/i);
  assert.match(S.en.det, /published average/i);
  // Every language has to name the film, or the sentence does not describe the panel.
  const film = /radiograph|أشعة|radiographie|radiografía|Röntgen|снимк|रेडियोग्राफ़|X 光/;
  for (const lang of Object.keys(S)) {
    assert.match(S[lang].det, film, `${lang} does not name the film`);
  }
});
