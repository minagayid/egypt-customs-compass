// The DentaLoop order form, read out of one sentence.
//
// The reader has to earn its place three times over: it fills the ordinary sentence
// a clinic would write, it invents nothing when the sentence says nothing, and it
// never overwrites a field the person set by hand. If any of those fails, the form
// is better as it was, so each one is a test rather than a comment.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (p) => readFileSync(new URL('../atlas-dentaloop/' + p, import.meta.url), 'utf8');

function load(path) {
  const ctx = { module: { exports: {} } };
  vm.runInNewContext(read(path), ctx);
  return ctx.module.exports;
}

const P = load('lab/lab-order-parse.js');
const today = '2026-12-23';
// The reader runs inside a vm context, so its objects carry that context's
// prototypes; a JSON round trip compares the values without the realm.
const parse = (text, numbering) =>
  JSON.parse(JSON.stringify(P.readOrder(text, { today, numbering: numbering || 'fdi' })));

test('one reader, loaded by both lab pages, with no per-language fork', () => {
  // The scripts are one set for every language: the build writes the files in
  // atlas-dentaloop/lab/ to every language prefix, so a second copy under ar/lab
  // would be a fork the bundle check refuses.
  assert.throws(() => read('ar/lab/lab-order-parse.js'), /ENOENT/,
    'a second copy of the reader reappeared under ar/lab; the build writes the shared one');
  for (const page of ['lab/index.html', 'ar/lab/index.html']) {
    const html = read(page);
    const reader = html.indexOf('lab-order-parse.js');
    const form = html.indexOf('lab-order.js');
    assert.ok(reader > 0, page + ' does not load the reader');
    assert.ok(reader < form, page + ' loads the reader after the form that calls it');
  }
});

test('the ordinary English sentence fills tooth, restoration, material, shade and date', () => {
  const r = parse('Crown on 16, zirconia, shade A2, needed by Thursday');
  assert.equal(r.fields.indication, 'crown');
  assert.deepEqual(r.fields.units, [{ fdi: 16, role: 'unit' }]);
  assert.equal(r.fields.material, 'zirconia');
  assert.equal(r.fields.shade, 'A2');
  assert.equal(r.fields.shade_system, 'vita_classical');
  assert.equal(r.fields.due, '2026-12-24', 'the next Thursday after Wednesday 23 December');
  assert.deepEqual(r.missing, []);
});

test('the Arabic sentence fills the same fields, with Arabic-Indic digits', () => {
  const r = parse('محتاج تاج زيركونيا على الضرس العلوي الأيمن الأول شيد A2 بكرة');
  assert.equal(r.fields.indication, 'crown');
  assert.deepEqual(r.fields.units, [{ fdi: 16, role: 'unit' }]);
  assert.equal(r.fields.material, 'zirconia');
  assert.equal(r.fields.shade, 'A2');
  assert.equal(r.fields.due, '2026-12-24');
});

test('nothing is invented when the sentence says nothing', () => {
  const r = parse('it hurts');
  assert.deepEqual(r.fields, {});
  assert.deepEqual(r.missing, ['indication', 'tooth', 'material', 'shade', 'due']);
});

test('a tooth number is read in the numbering system the page is set to', () => {
  assert.deepEqual(parse('14 zirconia A2', 'fdi').fields.units, [{ fdi: 14, role: 'unit' }]);
  assert.deepEqual(parse('14 zirconia A2', 'universal').fields.units, [{ fdi: 26, role: 'unit' }]);
  assert.deepEqual(parse('crown on 16 zirconia A2', 'universal').fields.units, [{ fdi: 28, role: 'unit' }]);
});

test('a bridge with too few teeth is refused rather than guessed', () => {
  const r = parse('bridge on 14, 15 zirconia A1');
  assert.equal(r.fields.indication, 'bridge');
  assert.equal(r.fields.units, undefined, 'two teeth cannot make a bridge');
  assert.ok(r.missing.includes('tooth'));
  assert.deepEqual(r.warnings.map((w) => w.code), ['bridge_units']);
  const three = parse('bridge 14 to 16 zirconia A1');
  assert.deepEqual(three.fields.units, [
    { fdi: 14, role: 'abutment' }, { fdi: 15, role: 'pontic' }, { fdi: 16, role: 'abutment' }
  ]);
});

test('a day/month date that has already passed is read as next year, and says so', () => {
  const r = parse('tooth 46 crown emax A3 by 5/1');
  assert.equal(r.fields.due, '2027-01-05');
  assert.ok(r.warnings.some((w) => w.code === 'date_next_year'));
  assert.ok(r.warnings.some((w) => w.code === 'date_day_month'));
});

test('a field the person set by hand is never overwritten by the reader', () => {
  const src = read('lab/denta.js');
  assert.match(src, /function loHand\(k\)\{st\.orderHand=st\.orderHand\|\|\{\};st\.orderHand\[k\]=1\}/,
    'nothing marks a field as set by hand');
  assert.match(src, /if\(hand\[k\]\)\{st\.sentenceLeft\.push\(label\);return\}/,
    'the reader does not check the hand mark before writing a field');
  assert.match(src, /loHand\('units'\)/, 'changing a unit role must take the units out of the reader hands');
  assert.match(src, /loHand\('shade_system'\)/, 'changing the shade system must take the shade out of the reader hands');
  // A chart that already carries the sentence's teeth is read, not "kept"; a chart
  // with different teeth is named rather than overwritten. Both used to print the
  // "left as you set them" line, which was false in both cases.
  assert.match(src, /else if\(same\)st\.sentenceFilled\.push\(teeth\)/, 'a chart that already matches the sentence must count as read');
  assert.match(src, /else if\(st\.sel\.length\)st\.sentenceChart=/, 'a chart with other teeth must be named, not overwritten');
  assert.match(src, /lo_sentence_chart/, 'the chart conflict needs its own sentence');
  assert.equal(read('lab/lab-order-parse.js').includes('function loHand'), false,
    'the reader itself must not carry interface state');
});

test('the reader runs no network call and needs no model', () => {
  const src = read('lab/lab-order-parse.js');
  assert.doesNotMatch(src, /fetch\(|XMLHttpRequest|navigator\.sendBeacon/, 'the reader calls the network');
  assert.doesNotMatch(src, /\/api\//, 'the reader calls an API');
});

test('every language carries the new strings', async () => {
  const ctx = { module: { exports: {} } };
  vm.runInNewContext(read('lab/lab-order-i18n.js'), ctx);
  const I = ctx.module.exports;
  const langs = ['en', 'ar', 'fr', 'es', 'de', 'ru', 'hi', 'zh-hans'];
  const keys = langs.map((l) => Object.keys(I.LO[l]).sort().join(','));
  assert.equal(new Set(keys).size, 1, 'the language tables no longer carry the same keys');
  for (const key of ['lo_sentence_label', 'lo_sentence_read', 'lo_sentence_chart', 'miss_tooth', 'warn_bridge_units']) {
    for (const l of langs) assert.ok(I.LO[l][key], l + ' is missing ' + key);
  }
});
