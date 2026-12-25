// Some printouts put the name on one line and the value on the next. Read a line
// at a time, that shape gave nothing: the name was a heading and the number had
// no name. Both lines belong together.

import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLabRows } from '../lib/homz/lab-report.mjs';

const PANEL = `MABARRA LAB - single panel
Fasting glucose
Result: 126 mg/dL   Range: 70 - 100
HbA1c
Result: 7.4 %
Range: 4.0 - 5.6
Patient: M. A.
24/12/2026`;

test('a name on one line and its result on the next becomes one row', () => {
  const { rows } = parseLabRows(PANEL);
  assert.deepEqual(rows[0], { name: 'Fasting glucose', value: 126, unit: 'mg/dL', ref_low: 70, ref_high: 100 });
  assert.equal(rows[1].name, 'HbA1c');
  assert.equal(rows[1].value, 7.4);
});

test('a name that carries digits still pairs with its result', () => {
  const { rows } = parseLabRows('HbA1c\nResult: 7.4 %');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].name, 'HbA1c');
});

test('an interval on its own line belongs to the row above it', () => {
  const { rows } = parseLabRows('TSH\nResult: 2.8 uIU/mL\nRange: 0.4 - 4.0');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].ref_low, 0.4);
  assert.equal(rows[0].ref_high, 4);
});

test('a result with no name above it is not a row', () => {
  const { rows, skipped } = parseLabRows('Result: 126 mg/dL\nRange: 70 - 100');
  assert.equal(rows.length, 0);
  assert.ok(skipped >= 1);
});

test('a label line is not mistaken for a name', () => {
  const { rows } = parseLabRows('Patient: M. A.\nResult: 126 mg/dL');
  assert.equal(rows.length, 0);
});

test('the one-line shape still reads as it did', () => {
  const { rows } = parseLabRows('Hemoglobin 13.2 g/dL 13.5 - 17.5\nCRP: 28 mg/L 0 - 5 H');
  assert.equal(rows.length, 2);
  assert.equal(rows[0].name, 'Hemoglobin');
  assert.equal(rows[1].marker, 'high');
});

test('a date line is never a row', () => {
  const { rows } = parseLabRows('Collected 24/12/2026\nUrea 28 mg/dL 15 - 40');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].name, 'Urea');
});
