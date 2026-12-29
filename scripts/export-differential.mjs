#!/usr/bin/env node
// Turn a trained differential model into the artefact the page runs.
//
// Input is what the training side has: for each condition, how often it was seen, and for each
// evidence, how often it appeared with each condition. Output is the compact table the browser
// reads: per-evidence log-likelihood ratios and the priors, with the zeros dropped.
//
//   node scripts/export-differential.mjs counts.json model.json
//
// counts.json:
//   {
//     "conditions": ["A", "B"],                  // ids, in the order the model ranks them
//     "labels": {"A": "Condition A"},             // optional display names
//     "n": {"A": 600, "B": 400},                  // rows per condition
//     "evidences": ["cough", "fever"],            // evidence ids
//     "counts": {"cough": {"A": 300, "B": 40}},   // evidence present, per condition
//     "smoothing": 1                              // optional, default 1 (Laplace)
//   }
//
// The artefact is what lib/homz/browser-model.mjs parses. Nothing here trains anything: it is a
// translation, and it refuses input it cannot translate rather than emitting a model of zeros.

import { readFileSync, writeFileSync } from 'node:fs';

const [, , inputPath, outputPath] = process.argv;
if (!inputPath || !outputPath) {
  console.error('usage: node scripts/export-differential.mjs counts.json model.json');
  process.exit(2);
}

const raw = JSON.parse(readFileSync(inputPath, 'utf8'));
const conditions = Array.isArray(raw.conditions) ? raw.conditions : [];
const evidences = Array.isArray(raw.evidences) ? raw.evidences : [];
const n = raw.n || {};
const counts = raw.counts || {};
const smoothing = Number.isFinite(raw.smoothing) ? raw.smoothing : 1;

if (!conditions.length) throw new Error('counts.json lists no conditions');
if (!evidences.length) throw new Error('counts.json lists no evidences');
for (const id of conditions) {
  if (!Number.isFinite(n[id]) || n[id] <= 0) throw new Error(`condition ${id} has no row count in "n"`);
}
const totalRows = conditions.reduce((sum, id) => sum + n[id], 0);

const diseases = conditions.map((id) => ({
  id,
  label: (raw.labels && raw.labels[id]) || id,
  /* A prior of exactly zero would make the condition unreachable whatever the evidence, so a
     condition with no rows is a refusal above rather than a zero here. */
  prior: Number((n[id] / totalRows).toFixed(6)),
}));

const out = [];
let stored = 0;
let dropped = 0;
for (const evidenceId of evidences) {
  const perCondition = counts[evidenceId] || {};
  const weights = {};
  for (const id of conditions) {
    const present = Number(perCondition[id] || 0);
    if (present > n[id]) throw new Error(`evidence ${evidenceId} appears more often than the rows of ${id}`);
    /* P(e|d) with Laplace smoothing, against P(e|not d), as a log ratio. This is the number the
       page adds to the condition's log score when the person reports the evidence. */
    const withSmoothing = (present + smoothing) / (n[id] + 2 * smoothing);
    const without = (totalRows - n[id] - present + smoothing) / (totalRows - n[id] + 2 * smoothing);
    if (!(withSmoothing > 0) || !(without > 0)) throw new Error(`evidence ${evidenceId} produced an unusable ratio for ${id}`);
    const lr = Number(Math.log(withSmoothing / without).toFixed(4));
    if (lr === 0) { dropped += 1; continue; }
    weights[id] = lr;
    stored += 1;
  }
  out.push({ id: evidenceId, w: weights });
}

const artefact = {
  version: 1,
  trained_on: raw.trained_on || null,
  conditions_count: diseases.length,
  evidences_count: out.length,
  weights_stored: stored,
  diseases,
  labels: raw.labels || {},
  evidences: out,
};

const text = JSON.stringify(artefact);
writeFileSync(outputPath, text);
const bytes = Buffer.byteLength(text);
console.log(`conditions ${diseases.length}, evidences ${out.length}, weights ${stored} stored / ${dropped} dropped as neutral`);
console.log(`artefact ${outputPath}: ${bytes} bytes (${(bytes / 1024).toFixed(1)} KiB), ${(bytes / stored).toFixed(1)} bytes per weight`);
