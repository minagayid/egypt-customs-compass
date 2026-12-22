// The differential is short now (6 to 10), and a short list is only safe if the
// order is safe. Main's condition on approving the shorter list: any immediately
// life-threatening cause the model believes applies must appear in the first
// three, whatever its likelihood, and the exclusion tests must cover it. The
// prompt asks; these tests hold the part that must be true whatever the model
// answers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SYSTEM, shapeInitial, orderDifferential } from '../functions/api/homz/assess.js';

// The cardiac case: a 45-year-old with severe chest pain radiating to the left
// arm and cold sweat. The model answered correctly about the urgency, and put
// the heart attack seventh in its own list.
const cardiac = {
  severity_class: 'emergency',
  summary: 'Severe chest pain radiating to the left arm with cold sweat.',
  differential: [
    { condition: 'Gastro-oesophageal reflux', why: 'Burning pain after meals', dangerous: false },
    { condition: 'Costochondritis', why: 'Chest wall tenderness', dangerous: false },
    { condition: 'Anxiety attack', why: 'Cold sweat and racing heart', dangerous: false },
    { condition: 'Pneumonia', why: 'Chest pain with fever', dangerous: false },
    { condition: 'Pericarditis', why: 'Sharp pain on breathing', dangerous: false },
    { condition: 'Musculoskeletal strain', why: 'Pain on movement', dangerous: false },
    { condition: 'Acute coronary syndrome', why: 'Pain radiating to the left arm with cold sweat', dangerous: true },
    { condition: 'Pulmonary embolism', why: 'Sudden breathlessness', dangerous: true },
  ],
  tests: [
    { test: 'ECG', kind: 'exam', excludes: ['Acute coronary syndrome'], why: 'Immediate evidence of ischaemia' },
    { test: 'Troponin', kind: 'lab', excludes: ['Acute coronary syndrome'], why: 'Marker of heart muscle injury' },
    { test: 'Chest X-ray', kind: 'imaging', excludes: ['Pneumonia', 'Pericarditis'], why: 'Looks for another cause' },
  ],
};

test('a life-threatening cause the model lists last is in the first three after shaping', () => {
  const shaped = shapeInitial(cardiac);
  assert.equal(shaped.severity_class, 'emergency');
  const index = shaped.differential.findIndex((row) => row.condition === 'Acute coronary syndrome');
  assert.ok(index >= 0, 'the heart attack is still in the differential');
  assert.ok(index < 3, 'the heart attack is in the first three, not below the fold: index ' + index);
});

test('every dangerous entry leads the list, and the model order inside each group is kept', () => {
  const shaped = shapeInitial(cardiac);
  const flags = shaped.differential.map((row) => row.dangerous);
  const firstPlain = flags.indexOf(false);
  assert.ok(firstPlain === -1 || !flags.slice(firstPlain).includes(true), 'no dangerous entry sits after a plain one');
  const dangerous = shaped.differential.filter((row) => row.dangerous).map((row) => row.condition);
  assert.deepEqual(dangerous, ['Acute coronary syndrome', 'Pulmonary embolism']);
});

test('the tests that rule out the life-threatening causes are still asked for', () => {
  const shaped = shapeInitial(cardiac);
  const covered = shaped.tests.flatMap((row) => row.excludes || []);
  assert.ok(covered.includes('Acute coronary syndrome'), 'a test excludes the heart attack');
});

test('the prompt itself carries the top-three rule and the shorter list', () => {
  assert.match(SYSTEM, /6 to 10 conditions/);
  assert.match(SYSTEM, /3 to 5/);
  assert.match(SYSTEM, /first three/);
  assert.match(SYSTEM, /below the fold/);
});

test('ordering never drops or renames a condition', () => {
  const rows = cardiac.differential;
  const ordered = orderDifferential(rows);
  assert.equal(ordered.length, rows.length);
  assert.deepEqual([...ordered].map((r) => r.condition).sort(), [...rows].map((r) => r.condition).sort());
});
