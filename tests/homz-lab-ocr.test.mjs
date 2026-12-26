// A photographed report: the values that come out carry the confidence they were
// read at, a value below the floor arrives blank with a box to fill in, and the
// picture stays beside the row it produced.

import test from 'node:test';
import assert from 'node:assert/strict';
import { gateRows, valueWords, wordsOf, CONFIDENCE_FLOOR, MAX_BYTES } from '../lib/homz/lab-ocr.mjs';
import { parseLabLine } from '../lib/homz/lab-report.mjs';

const row = (name, value, unit = '') => ({ name, value, unit });
const evidence = (name, unit, word, lineId=0) => [
  ...name.split(' ').map(text=>({text,lineId,confidence:99,bbox:word.bbox})),
  {...word,lineId},
  ...(unit && !unit.startsWith('/') ? [{text:unit,lineId,confidence:99,bbox:word.bbox}] : []),
];

test('a value read at high confidence keeps its number and its box', () => {
  const words = [{ text: '11.2', confidence: 96, bbox: { x0: 10, y0: 20, x1: 40, y1: 32 } }];
  const { rows, blanks } = gateRows([row('Hemoglobin', 11.2, 'g/dL')], evidence('Hemoglobin','g/dL',words[0]));
  assert.equal(blanks, 0);
  assert.equal(rows[0].value, 11.2);
  assert.deepEqual(rows[0].box, { x0: 10, y0: 20, x1: 40, y1: 32 });
  assert.equal(rows[0].reason, '');
});

test('a value read below the floor arrives blank, with the reason', () => {
  const words = [{ text: '28', confidence: 41, bbox: { x0: 0, y0: 0, x1: 9, y1: 9 } }];
  const { rows, blanks } = gateRows([row('Urea', 28, 'mg/dL')], evidence('Urea','mg/dL',words[0]));
  assert.equal(blanks, 1);
  assert.equal(rows[0].value, null);
  assert.equal(rows[0].reason, 'low_confidence');
  assert.equal(rows[0].name, 'Urea');
});

test('a value the reader never located arrives blank, not as a number', () => {
  const { rows } = gateRows([row('TSH', 2.8)], [{ text: 'other', confidence: 99, bbox: { x0: 0, y0: 0, x1: 1, y1: 1 } }]);
  assert.equal(rows[0].value, null);
  assert.equal(rows[0].reason, 'not_located');
  assert.equal(rows[0].box, null);
});

test('the floor sits where the measurements put it', () => {
  assert.equal(CONFIDENCE_FLOOR, 75);
  const words = [{ text: '7.4', confidence: 75, bbox: { x0: 0, y0: 0, x1: 1, y1: 1 } }];
  assert.equal(gateRows([row('HbA1c', 7.4)], evidence('HbA1c','',words[0])).rows[0].value, 7.4);
  assert.equal(gateRows([row('HbA1c', 7.4)], evidence('HbA1c','',{ ...words[0], confidence: 74 })).rows[0].value, null);
});

test('the same number twice is matched to two rows once each', () => {
  const words = [
    { text: '28', confidence: 97, bbox: { x0: 0, y0: 0, x1: 5, y1: 5 } },
    { text: '28', confidence: 96, bbox: { x0: 0, y0: 40, x1: 5, y1: 45 } },
  ];
  const { rows } = gateRows([row('Urea', 28), row('Uric acid', 28)], [...evidence('Urea','',words[0],0),...evidence('Uric acid','',words[1],1)]);
  assert.deepEqual(rows.map((r) => r.box.y0), [0, 40]);
});

test('only numbers count as value words', () => {
  const words = [
    { text: '11.2', confidence: 90, bbox: {} }, { text: 'mg/dL', confidence: 90, bbox: {} },
    { text: '24/12/2026', confidence: 90, bbox: {} }, { text: 'H', confidence: 90, bbox: {} },
  ];
  assert.deepEqual(valueWords(words).map((w) => w.text), ['11.2']);
});

test('the words are flattened out of whatever the engine returns', () => {
  const data = { blocks: [{ paragraphs: [{ lines: [{ words: [{ text: '28', confidence: 97, bbox: { x0: 1, y0: 2, x1: 3, y1: 4 } }] }] }] }] };
  assert.deepEqual(wordsOf(data), [{ text: '28', confidence: 97, bbox: { x0: 1, y0: 2, x1: 3, y1: 4 }, lineId: 0 }]);
  assert.deepEqual(wordsOf({}), []);
});

test('a file that is not an image, or is too large, is refused before the engine is touched', async () => {
  const { readReportImage } = await import('../lib/homz/lab-ocr.mjs');
  let touched = false;
  const engine = async () => { touched = true; return {}; };
  assert.equal((await readReportImage({ file: { name: 'report.pdf', type: 'application/pdf', size: 10 }, engine })).reason, 'not_image');
  assert.equal((await readReportImage({ file: { name: 'a.jpg', type: 'image/jpeg', size: MAX_BYTES + 1 }, engine })).reason, 'too_large');
  assert.equal((await readReportImage({ file: null, engine })).reason, 'empty');
  assert.equal(touched, false);
});

test('a printed ratio keeps both numbers and is found in the picture', () => {
  // A blood-pressure style ratio is one printed word with two numbers. The form takes one
  // value, so the second travels in the unit: "124 /76" reaches the person whole, and the
  // gate finds the row against the word the engine printed rather than blanking it.
  const row = parseLabLine('Blood Pressure 124/76');
  assert.deepEqual(row, {name: 'Blood Pressure', value: 124, unit: '/76'});
  const words = [{text: '124/76', confidence: 92, bbox: {x0: 0, y0: 0, x1: 1, y1: 1}}];
  assert.deepEqual(valueWords(words).map((w) => w.text), ['124/76']);
  const gated = gateRows([row], evidence('Blood Pressure','/76',words[0]));
  assert.equal(gated.rows[0].value, 124);
  assert.equal(gated.rows[0].reason, '');
  // A date is still not a ratio.
  assert.equal(parseLabLine('Collected 24/12/2026'), null);
});
