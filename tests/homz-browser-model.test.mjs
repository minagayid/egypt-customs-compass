// The differential that runs in the page: the arithmetic, the artefact, and the safety contract.
//
// These are unit tests over a small hand-checkable model. Accuracy on real rows is measured by
// scripts/measure-in-page.mjs against rows the model never saw - that number belongs beside the
// artefact, not here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { MODEL_VERSION, combineWithFloor, parseModel, rank, topK } from '../lib/homz/browser-model.mjs';

const N = 100;
const artefact = {
  version: MODEL_VERSION,
  n: N,
  diseases: [
    { id: 'a', b: Math.log(61 / 102), denom: 60 + 0.5 * 3, w: { cough: Math.log(30.5) } },
    { id: 'b', b: Math.log(41 / 102), denom: 40 + 0.5 * 3, w: { cough: Math.log(5.5) } },
  ],
};
const model = parseModel(artefact);

const softmax = (sa, sb) => {
  const max = Math.max(sa, sb);
  const ea = Math.exp(sa - max);
  const eb = Math.exp(sb - max);
  return ea / (ea + eb);
};

test('the score is the log prior plus the smoothed log counts', () => {
  const { ranked } = rank(model, ['cough']);
  const sa = Math.log(61 / 102) + Math.log(30.5);
  const sb = Math.log(41 / 102) + Math.log(5.5);
  assert.equal(ranked[0].id, 'a');
  assert.ok(Math.abs(ranked[0].p - softmax(sa, sb)) < 1e-12);
  assert.ok(Math.abs(ranked[0].p + ranked[1].p - 1) < 1e-12, 'probabilities sum to one');
});

test('no evidence reported means the priors, not zeros', () => {
  const { ranked } = rank(model, []);
  assert.ok(Math.abs(ranked[0].p - 61 / 102) < 1e-12);
  assert.ok(Math.abs(ranked[1].p - 41 / 102) < 1e-12);
});

test('an evidence the model never saw contributes the smoothed 0.5 to every condition', () => {
  const { ranked } = rank(model, ['never_counted']);
  const sa = Math.log(61 / 102) + Math.log(0.5);
  const sb = Math.log(41 / 102) + Math.log(0.5);
  assert.ok(Math.abs(ranked[0].p - softmax(sa, sb)) < 1e-12, 'a constant in both scores still leaves the priors deciding');
  assert.ok(Math.abs(ranked[0].p - 61 / 102) < 1e-12);
});

test('the denominator is carried for provenance and never used in scoring', () => {
  const withoutDenom = parseModel({ ...artefact, diseases: artefact.diseases.map((d) => ({ ...d, denom: 1 })) });
  assert.deepEqual(rank(withoutDenom, ['cough']).ranked, rank(model, ['cough']).ranked);
});

test('topK answers for the page without leaking the ranking shape', () => {
  const { ranked } = rank(model, ['cough'], { top: 3 });
  assert.equal(topK({ ranked }, 'a', 1), true);
  assert.equal(topK({ ranked }, 'b', 1), false);
  assert.equal(topK({ ranked }, 'b', 3), true);
});

test('a broken artefact is refused rather than scored as zeros', () => {
  assert.throws(() => parseModel({ version: 2, n: 1, diseases: [] }), /lists no conditions/);
  assert.throws(() => parseModel({ version: 1, n: 1, diseases: [{ id: 'a', b: 0, denom: 1 }] }), /unsupported model version/);
  assert.throws(() => parseModel({ version: 2, n: 0, diseases: [{ id: 'a', b: 0, denom: 1 }] }), /no training row count/);
  assert.throws(() => parseModel({ version: 2, n: 1, diseases: [{ id: 'a', denom: 1 }] }), /no log prior/);
  assert.throws(() => parseModel({ version: 2, n: 1, diseases: [{ id: 'a', b: 0, denom: 0 }] }), /no usable denominator/);
});

test('the floor is never lowered by the model', () => {
  assert.equal(combineWithFloor('routine', 'urgent'), 'urgent', 'a red flag stays loud');
  assert.equal(combineWithFloor('urgent', 'routine'), 'urgent', 'the model may raise it');
  assert.equal(combineWithFloor('soon', 'urgent'), 'urgent');
  assert.equal(combineWithFloor('routine', 'routine'), 'routine');
  assert.equal(combineWithFloor('nonsense', 'soon'), 'soon', 'an unknown band cannot lower the floor');
});

test('export reads the training lane counts and the page reproduces its ranking', () => {
  const dir = mkdtempSync(join(tmpdir(), 'export-'));
  const countsPath = join(dir, 'counts.json');
  const modelPath = join(dir, 'model.json');
  writeFileSync(countsPath, JSON.stringify({
    n: 100,
    conditions: ['a', 'b'],
    evidences: ['cough', 'fever'],
    prior: { a: 60, b: 40 },
    counts: { a: { cough: 30 }, b: { cough: 5 } },
  }));
  execFileSync(process.execPath, ['scripts/export-differential.mjs', countsPath, modelPath], { stdio: 'pipe' });
  const exported = parseModel(JSON.parse(readFileSync(modelPath, 'utf8')));
  const { ranked } = rank(exported, ['cough']);
  assert.equal(ranked[0].id, 'a', 'the condition the evidence is common in wins');
  assert.ok(Math.abs(ranked[0].p - softmax(Math.log(61 / 102) + Math.log(30.5), Math.log(41 / 102) + Math.log(5.5))) < 1e-6);
});

test('export refuses counts it cannot translate', () => {
  const dir = mkdtempSync(join(tmpdir(), 'export-bad-'));
  const countsPath = join(dir, 'counts.json');
  const modelPath = join(dir, 'model.json');
  writeFileSync(countsPath, JSON.stringify({
    n: 10, conditions: ['a'], evidences: ['cough'], prior: { a: 10 }, counts: { a: { cough: 11 } },
  }));
  assert.throws(() => execFileSync(process.execPath, ['scripts/export-differential.mjs', countsPath, modelPath], { stdio: 'pipe' }), /more often than its own rows/);
  writeFileSync(countsPath, JSON.stringify({
    n: 10, conditions: ['a'], evidences: ['cough'], prior: { a: 10 }, counts: { a: { sneeze: 1 } },
  }));
  assert.throws(() => execFileSync(process.execPath, ['scripts/export-differential.mjs', countsPath, modelPath], { stdio: 'pipe' }), /not in the vocabulary/);
});
