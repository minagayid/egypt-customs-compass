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
  assert.ok(Math.abs(one('Glucose', 5.5, 'mmol/L').value_usual - 5.5 * 18.018) < 1e-9);
  assert.ok(Math.abs(one('Creatinine', 88, 'µmol/L').value_usual - 88 / 88.4) < 1e-9);
  assert.equal(one('Hemoglobin', 140, 'g/L').value_usual, 14);
  assert.equal(one('ALT', 40, 'IU/L').flag, 'normal');
});

test('a unit nobody recognises is still reported as unrecognised rather than guessed', () => {
  const odd = one('Sodium', 140, 'furlongs');
  assert.equal(odd.note, 'unit-not-recognised');
  assert.equal(odd.flag, 'unknown');
});

// OCR word folding remains available as a candidate, not proof of a measured value.
import { gateRows, valueWords, foldDigits } from '../lib/homz/lab-ocr.mjs';

test('OCR numbers require an exact, unique named source line and valid evidence box', () => {
  assert.equal(foldDigits('1O.2').text, '10.2');
  const bbox = { x0: 0, y0: 0, x1: 10, y1: 10 };
  const word = (text, confidence = 90) => ({text, confidence, bbox, lineId: 0});
  assert.ok(valueWords([word('1O.2')])[0].folded);
  const repaired = { name: 'Hemoglobin', value: 10.2, unit: 'g/dL', repaired: true };
  const line = [word('Hemoglobin'), word('1O.2'), word('g/dL')];
  // Folding a confusing letter is not reading a digit. Even a confident repair is manual review.
  for (const conf of [90,80]) {
    assert.equal(gateRows([repaired], [line[0],word('1O.2',conf),line[2]],75).rows[0].value,null);
  }
  const row = { name: 'Hemoglobin', value: 10.2, unit: 'g/dL' };
  assert.equal(gateRows([row],[word('10.2',99)],75).rows[0].value,null);
  const clean = [word('Hemoglobin'),word('10.2',80),word('g/dL')];
  assert.equal(gateRows([row],clean,75).rows[0].value,10.2);
  assert.equal(gateRows([row],[clean[0],{...clean[1],bbox:{}},clean[2]],75).rows[0].value,null);
});
