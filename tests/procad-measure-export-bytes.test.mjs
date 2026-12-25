// The export is opened in a spreadsheet by someone else, so the bytes matter:
// the file has to declare that it is UTF-8, or every unit and the multiplication
// sign arrive as mojibake; and a unit that is not known is an empty cell with the
// reason in the note, never a bare superscript.

import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRows, toCsv } from '../lib/procad/measure-export.mjs';

const base = {
  mesh: 'cube10.stl', when: '2026-12-25', unitKnown: false,
  unitNote: 'unit not stated: the file carries no units',
  labels: ['X extent', 'Y extent', 'Z extent'],
  dims: { w: 10, h: 10, d: 10 }, tris: 12,
  integrity: { valid: true, words: '' }, volume: 1000, area: 600,
  words: { sliceWD: 'Width × depth at the slice' },
  notes: ['Measured from the triangles in this file.'],
};

test('the first three bytes are the UTF-8 byte-order mark', () => {
  const bytes = new TextEncoder().encode(toCsv(buildRows(base)));
  assert.deepEqual([...bytes.slice(0, 3)], [0xef, 0xbb, 0xbf]);
});

test('the multiplication sign is the character itself, not mojibake', () => {
  const csv = toCsv(buildRows({ ...base, slice: { h: 5, area: 100, perimeter: 40, width: 10, depth: 10 } }));
  assert.ok(csv.includes('Width × depth'), 'a real × in the header');
  assert.equal(/Ã—|Â³|Â²|â€™/.test(csv), false, 'no mojibake');
});

test('a unit that is not known is an empty cell, and the note says why', () => {
  const rows = buildRows({ ...base, slice: { h: 5, area: 100, perimeter: 40, width: 10, depth: 10 } });
  const volume = rows.find((r) => r[0] === 'Mesh volume');
  const area = rows.find((r) => r[0] === 'Surface area');
  const sliceArea = rows.find((r) => r[0] === 'Area at the slice');
  assert.deepEqual(volume.slice(1), ['1000.0', '', 'unit not stated: the file carries no units']);
  assert.equal(area[2], '');
  assert.equal(sliceArea[2], '');
  /* One sentence, the one that already exists: no second note saying the same. */
  const notes = rows.filter((r) => r[0] === 'note').map((r) => r[1]);
  assert.equal(notes.length, 1);
});

test('a known unit still carries its superscript', () => {
  const rows = buildRows({ ...base, unitKnown: true, unitNote: '' });
  assert.equal(rows.find((r) => r[0] === 'Mesh volume')[2], 'mm³');
  assert.equal(rows.find((r) => r[0] === 'Surface area')[2], 'mm²');
});
