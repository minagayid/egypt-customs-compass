// The differential that runs in the page: the arithmetic, the artefact, and the safety contract.
//
// These are unit tests over a hand-computed model, not a claim about accuracy. Accuracy on real
// rows is measured in the page, against the rows the model was not trained on, and that number
// belongs next to the artefact - not here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { MODEL_VERSION, combineWithFloor, parseModel, rank } from '../lib/homz/browser-model.mjs';

const model = parseModel({
  version: MODEL_VERSION,
  diseases: [
    { id: 'a', label: 'Condition A', prior: 0.5 },
    { id: 'b', label: 'Condition B', prior: 0.5 },
  ],
  evidences: [
    { id: 'cough', w: { a: Math.log(3), b: Math.log(0.5) } },
    { id: 'fever', w: { a: Math.log(2) } },
  ],
});

test('the posterior is the priors plus the evidence ratios, normalised', () => {
  const { ranked } = rank(model, ['cough']);
  /* Hand-computed: 0.5*3 = 1.5 against 0.5*0.5 = 0.25, so 1.5/1.75 and 0.25/1.75. */
  assert.equal(ranked[0].id, 'a');
  assert.ok(Math.abs(ranked[0].p - 1.5 / 1.75) < 1e-12);
  assert.ok(Math.abs(ranked[1].p - 0.25 / 1.75) < 1e-12);
  assert.ok(Math.abs(ranked[0].p + ranked[1].p - 1) < 1e-12, 'probabilities sum to one');
});

test('no evidence reported means the priors, not zeros', () => {
  const { ranked, used } = rank(model, []);
  assert.deepEqual(used, []);
  assert.ok(Math.abs(ranked[0].p - 0.5) < 1e-12);
  assert.ok(Math.abs(ranked[1].p - 0.5) < 1e-12);
});

test('an evidence the model never saw is ignored, not treated as absent', () => {
  const { ranked, ignored } = rank(model, ['cough', 'unmodelled_symptom']);
  assert.deepEqual(ignored, ['unmodelled_symptom']);
  assert.ok(Math.abs(ranked[0].p - 1.5 / 1.75) < 1e-12, 'the known evidence still decides');
});

test('two evidences compound', () => {
  const { ranked } = rank(model, ['cough', 'fever']);
  /* 0.5*3*2 = 3 against 0.5*0.5 = 0.25. */
  assert.ok(Math.abs(ranked[0].p - 3 / 3.25) < 1e-12);
});

test('a broken artefact is refused rather than scored as zeros', () => {
  assert.throws(() => parseModel({ version: 1, diseases: [] }), /lists no conditions/);
  assert.throws(() => parseModel({ version: 2, diseases: [{ id: 'a', prior: 1 }] }), /unsupported model version/);
  assert.throws(() => parseModel({ version: 1, diseases: [{ id: 'a', prior: 0 }] }), /no positive prior/);
  assert.throws(() => parseModel({
    version: 1,
    diseases: [{ id: 'a', prior: 1 }],
    evidences: [{ id: 'x', w: { z: 1 } }],
  }), /unknown condition/);
});

test('the floor is never lowered by the model', () => {
  assert.equal(combineWithFloor('routine', 'urgent'), 'urgent', 'a red flag stays loud');
  assert.equal(combineWithFloor('urgent', 'routine'), 'urgent', 'the model may raise it');
  assert.equal(combineWithFloor('soon', 'urgent'), 'urgent');
  assert.equal(combineWithFloor('routine', 'routine'), 'routine');
  assert.equal(combineWithFloor('nonsense', 'soon'), 'soon', 'an unknown band cannot lower the floor');
});

test('export turns counts into an artefact that ranks the same way', () => {
  const dir = mkdtempSync(join(tmpdir(), 'export-'));
  const countsPath = join(dir, 'counts.json');
  const modelPath = join(dir, 'model.json');
  writeFileSync(countsPath, JSON.stringify({
    conditions: ['a', 'b'],
    labels: { a: 'Condition A', b: 'Condition B' },
    n: { a: 500, b: 500 },
    evidences: ['cough'],
    counts: { cough: { a: 400, b: 50 } },
    smoothing: 1,
  }));
  execFileSync(process.execPath, ['scripts/export-differential.mjs', countsPath, modelPath], { stdio: 'pipe' });
  const artefact = JSON.parse(readFileSync(modelPath, 'utf8'));
  assert.equal(artefact.version, 1);
  assert.equal(artefact.diseases.length, 2);
  const parsed = parseModel(artefact);
  const { ranked } = rank(parsed, ['cough']);
  assert.equal(ranked[0].id, 'a', 'the condition the evidence is common in wins');
  /* Hand-computed for these counts: lr_a = ln(401/502 / (101/502)) = 1.379, lr_b = ln(51/502 / (451/502))
     = -2.180, so with equal priors p_a = 1.99 / 2.046 = 0.972. Asserted to 1e-3 so a change in the
     smoothing or the ratio definition cannot pass unnoticed. */
  assert.ok(Math.abs(ranked[0].p - 0.972) < 1e-3, `expected 0.972, got ${ranked[0].p}`);
  assert.ok(artefact.weights_stored >= 1);
});

test('export refuses counts it cannot translate', () => {
  const dir = mkdtempSync(join(tmpdir(), 'export-bad-'));
  const countsPath = join(dir, 'counts.json');
  const modelPath = join(dir, 'model.json');
  writeFileSync(countsPath, JSON.stringify({
    conditions: ['a'], n: { a: 10 }, evidences: ['cough'], counts: { cough: { a: 11 } },
  }));
  assert.throws(() => execFileSync(process.execPath, ['scripts/export-differential.mjs', countsPath, modelPath], { stdio: 'pipe' }), /appears more often/);
});
