// Input-reading faults, not classification faults: a unit the lab printed that the table did not know
// left the row flagged "unknown", which is the quiet failure - the number is shown, nothing is said
// about it, and a platelet count of 40 never reaches the person as low. Every case here is a spelling
// real laboratories print, and every equivalence is a published one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { interpretLabs } from '../functions/api/homz/_lib.mjs';

const one = (name, value, unit) => interpretLabs([{ name, value, unit }], { age: '18-64', sex: 'm' }).rows[0];

test('a micro sign is the same unit as a letter u', () => {
  const wbc = one('WBC', 7.2, '10^3/µL');
  assert.equal(wbc.flag, 'normal');
  assert.notEqual(wbc.note, 'unit-not-recognised');
});

test('ferritin in micrograms per litre is ng/mL and is flagged, not shrugged at', () => {
  const low = one('Ferritin', 8, 'µg/L');
  assert.equal(low.flag, 'low');
  const normal = one('Ferritin', 120, 'µg/L');
  assert.equal(normal.flag, 'normal');
});

test('CRP in mg/dL is ten times mg/L', () => {
  const raised = one('CRP', 0.6, 'mg/dL');
  assert.equal(raised.value_usual, 6);
  assert.equal(raised.flag, 'high');
  const normal = one('CRP', 0.3, 'mg/dL');
  assert.equal(normal.flag, 'normal');
});

test('a platelet count per microlitre is divided by a thousand, not trusted as it stands', () => {
  const low = one('Platelets', 40000, '/µL');
  assert.equal(low.value_usual, 40);
  assert.equal(low.flag, 'low');
  const normal = one('Platelets', 250000, '/µL');
  assert.equal(normal.flag, 'normal');
});

test('potassium in mEq/L is mmol/L', () => {
  const high = one('Potassium', 6.1, 'mEq/L');
  assert.equal(high.flag, 'high');
  const normal = one('Potassium', 4.2, 'mEq/L');
  assert.equal(normal.flag, 'normal');
});

test('the conversions that already worked still work', () => {
  assert.equal(one('Glucose', 5.5, 'mmol/L').value_usual, 99.1);
  assert.equal(one('Creatinine', 88, 'µmol/L').value_usual, 1);
  assert.equal(one('Hemoglobin', 140, 'g/L').value_usual, 14);
  assert.equal(one('ALT', 40, 'IU/L').flag, 'normal');
});

test('a unit nobody recognises is still reported as unrecognised rather than guessed', () => {
  const odd = one('Sodium', 140, 'furlongs');
  assert.equal(odd.note, 'unit-not-recognised');
  assert.equal(odd.flag, 'unknown');
});

// The OCR path: a letter where a digit belongs used to blank the row. A repaired value is accepted
// only when the engine was confident, and it carries the mark so a reader can see it was repaired.
import { gateRows, valueWords, foldDigits } from '../lib/homz/lab-ocr.mjs';

test('a value with a letter in it is folded, and a repair must clear a higher bar', () => {
  assert.equal(foldDigits('1O.2').text, '10.2');
  const words = [{ text: '1O.2', confidence: 90, bbox: { x0: 0, y0: 0, x1: 10, y1: 10 } }];
  assert.ok(valueWords(words)[0].folded);

  const repairedRow = { name: 'Hemoglobin', value: 10.2, unit: 'g/dL', repaired: true };
  const sure = gateRows([repairedRow], words, 75).rows[0];
  assert.equal(sure.value, 10.2, 'a confident repair should keep the value');

  const unsure = gateRows([repairedRow], [{ ...words[0], confidence: 80 }], 75).rows[0];
  assert.equal(unsure.value, null, 'a repair at 80 must not pass the raised bar');
  assert.equal(unsure.reason, 'low_confidence');

  const clean = gateRows([{ name: 'Hemoglobin', value: 10.2, unit: 'g/dL' }],
    [{ text: '10.2', confidence: 80, bbox: {} }], 75).rows[0];
  assert.equal(clean.value, 10.2, 'a clean read at the same confidence is unaffected');
});
