// The export is a file a spreadsheet can read: numbers as numbers, one row per
// measurement, and the panel's caveats kept as rows rather than dropped.

import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRows, toCsv, num } from '../lib/procad/measure-export.mjs';

const base = {
  mesh: 'crown, example', when: '2026-12-24', unitKnown: true,
  labels: ['العرض', 'الارتفاع', 'العمق'],
  dims: { w: 9.34, h: 11.06, d: 8.4 }, tris: 4212,
  integrity: { valid: true, words: '' }, volume: 312.44, area: 410.22,
  words: {}, notes: ['not a clinical measurement'],
};

test('the numbers are written in plain digits, whatever language the page is in', () => {
  assert.equal(num(9.34, 1), '9.3');
  assert.equal(num(11.06, 1), '11.1');
  assert.equal(num(312.44, 0), '312');
  assert.equal(num(NaN, 1), '');
  assert.equal(num(-0.01, 1), '0.0');
  const csv = toCsv(buildRows(base));
  assert.match(csv, /العرض,9\.3,mm,/);
  assert.equal(/[٠-٩۰-۹]/.test(csv.replace(/العرض|الارتفاع|العمق/g, '')), false);
});

test('one row per measurement, with a header and a unit column', () => {
  const rows = buildRows(base);
  assert.deepEqual(rows[0], ['item', 'value', 'unit', 'note']);
  const byItem = Object.fromEntries(rows.map((r) => [r[0], r]));
  assert.deepEqual(byItem['Mesh volume'], ['Mesh volume', '312.4', 'mm³', '']);
  assert.deepEqual(byItem['Surface area'], ['Surface area', '410.2', 'mm²', '']);
  assert.equal(byItem['Triangles'][1], '4212');
  assert.equal(byItem['note'][1], 'not a clinical measurement');
});

test('the unit is left empty when the panel withholds it, and says why', () => {
  const rows = buildRows({ ...base, unitKnown: false, unitNote: 'unit not stated: the file carries no units' });
  const width = rows.find((r) => r[0] === 'العرض');
  assert.equal(width[2], '');
  assert.match(width[3], /no units/);
});

test('a volume the panel withholds is a blank value with the reason, not a number', () => {
  const rows = buildRows({ ...base, integrity: { valid: false, words: 'open mesh, 12 boundary edges' }, withheld: 'withheld' });
  const vol = rows.find((r) => r[0] === 'Mesh volume');
  assert.equal(vol[1], '');
  assert.equal(vol[2], '');
  assert.match(vol[3], /withheld: open mesh/);
});

test('slice rows appear only when a slice was measured', () => {
  assert.equal(buildRows(base).some((r) => r[0] === 'Slice'), false);
  const rows = buildRows({ ...base, slice: { h: 5, area: 12.34, perimeter: 14.2, width: 8.1, depth: 7.25 } });
  const slice = rows.find((r) => r[0] === 'Slice');
  assert.deepEqual(slice, ['Slice', '5.0', 'mm', '']);
  assert.equal(rows.find((r) => r[0] === 'Area at the slice')[1], '12.3');
});

test('a value with a comma or a quote is quoted so the columns stay aligned', () => {
  const csv = toCsv(buildRows({ ...base, mesh: 'crown, "rim" example' }));
  assert.match(csv, /mesh,"crown, ""rim"" example",,/);
  assert.ok(csv.startsWith('\ufeffitem,value,unit,note'));
  assert.ok(csv.includes('\r\n'));
});
