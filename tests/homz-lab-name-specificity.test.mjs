// P0 from the QA register, reproduced on the served page: a routine case with one lab row, name
// "Hemoglobin A1c", value 5.6, no unit - typed the way the page asks a person to type it - read as
// 5.6 g/dL of haemoglobin against a 12-15.5 interval. With a sex given, a normal diabetes reading
// was reported as severe anaemia. Two causes, and these tests hold both.
//
// The family matters more than the instance: every one of these pairs must reach its own row and
// none may reach the other's, and a value with no unit must refuse to be compared rather than
// borrow the row's unit and answer in it.
import test from 'node:test';
import assert from 'node:assert/strict';

import { interpretLabs } from '../functions/api/homz/_lib.mjs';

const read = (name, value, unit) => interpretLabs([{ name, value, unit }], { age: '18-64', sex: 'f' }).rows[0];

test('a qualifier in the name is the meaning, not a longer fragment to ignore', () => {
  // The exact case from the walk: a normal HbA1c must be read as an HbA1c.
  const a1c = read('Hemoglobin A1c', 5.6, '%');
  assert.equal(a1c.key, 'hba1c', 'a normal HbA1c was read as ' + a1c.key);
  assert.equal(a1c.flag, 'normal', 'a normal 5.6% HbA1c came back ' + a1c.flag);
  assert.equal(a1c.unit, '%');
  assert.equal(read('Hemoglobin', 13, 'g/dL').key, 'hemoglobin');
  // And it does not run the other way: haemoglobin is not read as an HbA1c.
  assert.equal(read('Hemoglobin', 13, 'g/dL').flag, 'normal');
});

test('the pairs the owner named each reach their own row, and none reaches its prefix', () => {
  assert.equal(read('Hemoglobin A1c', 5.6, '%').key, 'hba1c');
  assert.equal(read('Hemoglobin', 13, 'g/dL').key, 'hemoglobin');
  assert.equal(read('Glucose Fasting', 95, 'mg/dL').key, 'glucose');
  assert.equal(read('Glucose', 95, 'mg/dL').key, 'glucose');
  // No row holds creatinine clearance, free T4 or T4, so each is refused by name rather than
  // matched to the fragment that does exist.
  assert.equal(read('Creatinine Clearance', 90, 'mL/min').key, null);
  assert.equal(read('Creatinine', 0.9, 'mg/dL').key, 'creatinine');
  assert.equal(read('Free T4', 1.2, 'ng/dL').key, null);
  assert.equal(read('T4', 8, 'ug/dL').key, null);
  assert.equal(read('TSH', 2.0, 'mIU/L').key, 'tsh');
  assert.equal(read('Free T4', 1.2, 'ng/dL').note, 'not-in-table');
});

test('a value with no unit refuses the comparison instead of borrowing the row\'s unit', () => {
  for (const [name, value] of [['Hemoglobin A1c', 5.6], ['Hemoglobin', 13], ['Glucose Fasting', 95], ['Creatinine', 0.9], ['TSH', 2.0]]) {
    const row = read(name, value, '');
    assert.equal(row.flag, 'unknown', name + ' was compared with no unit');
    assert.equal(row.note, 'unit-required', name + ' note was ' + row.note);
    // The interval is still shown - it is what the row would be compared against, and hiding it
    // would leave the person unable to see why the unit matters - but no verdict is produced from
    // it, which is the whole point: "unknown" is not "normal".
    assert.ok(row.flag !== 'low' && row.flag !== 'high' && row.flag !== 'normal', name + ' got a verdict with no unit');
  }
  // The unit shown is the row's own, and the value's given unit is what the person typed: nothing.
  const hb = read('Hemoglobin', 13, '');
  assert.equal(hb.unit, 'g/dL');
  assert.equal(hb.given_unit, '');
});

test('a report that prints its own interval still governs, unit or no unit', () => {
  const row = interpretLabs([{ name: 'Hemoglobin', value: 13, unit: '', refLow: 12, refHigh: 16 }], { age: '18-64', sex: 'f' }).rows[0];
  // The original interval is shown, but cannot be compared or labelled as a canonical interval.
  assert.deepEqual(row.report_interval, {low:12,high:16,unit:''});
  assert.equal(row.low, null);
  assert.equal(row.high, null);
  assert.equal(row.value_usual, null);
  assert.equal(row.given_unit, '');
  assert.equal(row.flag, 'unknown');
  assert.equal(row.note, 'unit-required');
});

test('the three unit states of one row are three answers, and only one of them is a comparison', () => {
  // The owner's second pass found the same defect wearing a different mask: with "5.6 %" the page
  // refused the comparison and said the unit was not recognised; with no unit it stamped g/dL and
  // compared. Same wrong row, and the unit only decided whether the wrong reading was spoken or
  // hidden. So all three states are held here, separately.
  const unitless = read('Hemoglobin A1c', 5.6, '');
  assert.equal(unitless.key, 'hba1c', 'unitless HbA1c reached ' + unitless.key);
  assert.equal(unitless.flag, 'unknown');
  assert.equal(unitless.note, 'unit-required');

  const percent = read('Hemoglobin A1c', 5.6, '%');
  assert.equal(percent.key, 'hba1c');
  assert.equal(percent.flag, 'normal', 'a normal 5.6% HbA1c came back ' + percent.flag);
  assert.equal(percent.unit, '%');
  assert.equal(read('Hemoglobin A1c', 7.2, '%').flag, 'high', 'a 7.2% HbA1c came back normal');
  // The sign has spellings; each is the same unit, not an unrecognised one.
  assert.equal(read('Hemoglobin A1c', 5.6, 'percent').flag, 'normal');
  assert.equal(read('Hemoglobin A1c', 5.6, 'pct').flag, 'normal');
  assert.equal(read('Hemoglobin A1c', 5.6, '٪').flag, 'normal');

  // A mass concentration is not a percentage. Refused, and the row's unit is not passed off as
  // the person's: given_unit stays what was typed.
  const mass = read('Hemoglobin A1c', 5.6, 'g/dL');
  assert.equal(mass.key, 'hba1c');
  assert.equal(mass.flag, 'unknown', '5.6 g/dL of an HbA1c was compared');
  assert.equal(mass.note, 'unit-not-recognised');
  assert.equal(mass.given_unit, 'g/dL');
  assert.equal(mass.unit, '%');
  // And a real haemoglobin in g/dL is still compared, in its own row.
  const hb = read('Hemoglobin', 5.6, 'g/dL');
  assert.equal(hb.key, 'hemoglobin');
  assert.equal(hb.flag, 'low');
});
