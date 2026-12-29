#!/usr/bin/env node
// Score the held-out rows through exactly the code the page runs.
//
//   node scripts/measure-in-page.mjs differential.json heldout.json.gz
//
// heldout.json.gz holds rows of the shape [[sex, age_decade, [evidence codes]], gold condition],
// which is how the training lane exported them. Sex and age are turned into the SEX_* and AGEB_*
// codes the vocabulary carries, because the model was trained with them as evidence.
//
// The number this prints is the in-page one. A training-time figure is a claim about a different
// execution path until the same rows produce the same answer here.

import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { parseModel, rank, topK } from '../lib/homz/browser-model.mjs';

const [, , artefactPath, rowsPath] = process.argv;
if (!artefactPath || !rowsPath) {
  console.error('usage: node scripts/measure-in-page.mjs differential.json heldout.json.gz');
  process.exit(2);
}

const model = parseModel(JSON.parse(readFileSync(artefactPath, 'utf8')));
const rows = JSON.parse(gunzipSync(readFileSync(rowsPath)));

const started = process.hrtime.bigint();
let top1 = 0;
let top3 = 0;
for (const [[sex, decade, codes], gold] of rows) {
  const evidence = [...codes, sex === 'M' ? 'SEX_M' : 'SEX_F', `AGEB_${decade}`];
  const ranking = rank(model, evidence, { top: 3 });
  if (topK(ranking, gold, 1)) top1 += 1;
  if (topK(ranking, gold, 3)) top3 += 1;
}
const ms = Number(process.hrtime.bigint() - started) / 1e6;
const n = rows.length;
console.log(`rows ${n}  top-1 ${(top1 / n).toFixed(4)} (${top1})  top-3 ${(top3 / n).toFixed(4)} (${top3})  ${ms.toFixed(0)} ms  ${(ms / n).toFixed(3)} ms/row`);
