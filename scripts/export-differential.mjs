#!/usr/bin/env node
// Turn the trained differential counts into the artefact the page runs.
//
// Input is the file the training lane produced - not a shape of my choosing:
//   { "n": 1025602,
//     "conditions": ["Acute laryngitis", ...],            // 49
//     "evidences": ["AGEB_0", ..., "SEX_M", "SEX_F"],     // 527
//     "prior": { "<condition>": <rows> },
//     "counts": { "<condition>": { "<evidence>": <rows where both appeared> } } }
//
// Output is what lib/homz/browser-model.mjs parses: per condition the log prior and, per
// (condition, evidence) pair, log(count + 0.5). Pairs that never co-occurred are absent, because
// the scorer's smoothed log(0.5) for them is a constant that is applied at scoring time.
//
//   node scripts/export-differential.mjs ddxplus-counts.json differential.json
//
// The denominator (prior_c + 0.5 * E) is carried in the artefact for provenance only. It is not
// used in scoring: dividing by it gives top-1 0.9850 on the held-out set where the training lane's
// own score is 0.9714, and the page must reproduce the model that was trained, not a variant of it.

import { readFileSync, writeFileSync } from 'node:fs';

const [, , inputPath, outputPath] = process.argv;
if (!inputPath || !outputPath) {
  console.error('usage: node scripts/export-differential.mjs counts.json model.json');
  process.exit(2);
}

const raw = JSON.parse(readFileSync(inputPath, 'utf8'));
const n = Number(raw.n);
const conditions = Array.isArray(raw.conditions) ? raw.conditions : [];
const evidences = Array.isArray(raw.evidences) ? raw.evidences : [];
const prior = raw.prior || {};
const counts = raw.counts || {};

if (!Number.isFinite(n) || n <= 0) throw new Error('counts.json has no training row count in "n"');
if (!conditions.length) throw new Error('counts.json lists no conditions');
if (!evidences.length) throw new Error('counts.json lists no evidences');

const C = conditions.length;
const E = evidences.length;
const known = new Set(evidences);
let stored = 0;
const diseases = [];
for (const id of conditions) {
  const rows = Number(prior[id]);
  if (!Number.isFinite(rows) || rows <= 0) throw new Error(`condition "${id}" has no row count in "prior"`);
  const perEvidence = counts[id] || {};
  const w = {};
  for (const [evidenceId, count] of Object.entries(perEvidence)) {
    if (!known.has(evidenceId)) throw new Error(`condition "${id}" counts an evidence not in the vocabulary: ${evidenceId}`);
    const value = Number(count);
    if (!Number.isFinite(value) || value < 0) throw new Error(`condition "${id}" has a bad count for ${evidenceId}`);
    if (value > rows) throw new Error(`condition "${id}" counts ${evidenceId} more often than its own rows`);
    w[evidenceId] = Math.round(Math.log(value + 0.5) * 1e6) / 1e6;
    stored += 1;
  }
  diseases.push({
    id,
    prior_count: rows,
    b: Math.round(Math.log((rows + 1) / (n + C)) * 1e6) / 1e6,
    denom: Math.round((rows + 0.5 * E) * 1e3) / 1e3,
    w,
  });
}

const artefact = {
  version: 2,
  n,
  conditions_count: C,
  evidences_count: E,
  formula: 'score(c) = log((prior+1)/(n+C)) + sum_e log(count(c,e)+0.5); posterior = softmax',
  note: 'denom is provenance only; dividing by it is not the trained scorer (see docs/browser-differential.md)',
  diseases,
};
const text = JSON.stringify(artefact);
writeFileSync(outputPath, text);
const bytes = Buffer.byteLength(text);
console.log(`conditions ${C}, evidences ${E}, pairs ${stored} stored of ${C * E} dense`);
console.log(`artefact ${outputPath}: ${bytes} bytes (${(bytes / 1024).toFixed(1)} KiB), ${(bytes / stored).toFixed(1)} bytes per stored pair`);
