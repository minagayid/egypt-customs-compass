// What a string-agreement score is actually measuring, given the rows it was computed on.
//
//   node scripts/answer-match-audit.mjs rows.jsonl
//
// The rows are one JSON object per line with at least `id`, `gold` and `pred`; an optional `class`
// is reported as a breakdown. Nothing is assumed about the dataset beyond that, because the point of
// this script is to stop assumptions: a number like "34.66% answer_match on the first 60 characters"
// cannot be read as a clinical score until you know how long the gold answers are, how much of the
// loss is spelling, and what a trivial predictor would score on the same rows.
//
// It prints:
//   - the gold length distribution and the share of golds that fit inside 60 characters, because a
//     prefix metric on golds shorter than the prefix is a full-string metric and on longer ones is not;
//   - exact match on the full string, and answer_match@60 as it is normally written;
//   - the same at 60 characters after normalisation (case, punctuation, whitespace, Arabic diacritics
//     and the Arabic letter forms that differ only in presentation), which separates "wrong answer"
//     from "same answer written differently";
//   - a token-overlap score (F1) and the share of rows at or above 0.5, which catches a correct answer
//     wrapped in extra words;
//   - the score of the most common gold answer, which is the floor any model has to beat before its
//     number means anything.
//
// What it cannot do: it cannot tell you whether two different strings mean the same thing clinically.
// That needs a person with the rubric, and the honest report is two numbers - agreement and
// clinically-equivalent - not one.
import { readFileSync } from 'node:fs';

const PREFIX = 60;

export function normalise(text) {
  return String(text == null ? '' : text)
    .normalize('NFKD')
    .replace(/[\u064B-\u065F\u0670]/g, '')   // Arabic diacritics
    .replace(/[\u200B-\u200F\uFEFF]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

const prefix = (text, n = PREFIX) => String(text == null ? '' : text).trim().slice(0, n);
const tokens = (text) => normalise(text).split(' ').filter(Boolean);

export function tokenF1(gold, pred) {
  const g = tokens(gold);
  const p = tokens(pred);
  if (!g.length || !p.length) return 0;
  const bag = new Map();
  for (const token of g) bag.set(token, (bag.get(token) || 0) + 1);
  let overlap = 0;
  for (const token of p) {
    const left = bag.get(token) || 0;
    if (left > 0) { overlap += 1; bag.set(token, left - 1); }
  }
  if (!overlap) return 0;
  const precision = overlap / p.length;
  const recall = overlap / g.length;
  return (2 * precision * recall) / (precision + recall);
}

const percentile = (values, q) => {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
};

export function audit(rows) {
  const n = rows.length;
  const goldLengths = rows.map((row) => String(row.gold || '').length);
  const exactFull = rows.filter((row) => String(row.pred || '').trim() === String(row.gold || '').trim()).length;
  const exact60 = rows.filter((row) => prefix(row.pred) === prefix(row.gold)).length;
  const norm60 = rows.filter((row) => prefix(normalise(row.pred)) === prefix(normalise(row.gold))).length;
  const f1s = rows.map((row) => tokenF1(row.gold, row.pred));
  const counts = new Map();
  for (const row of rows) {
    const key = String(row.gold || '').trim();
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const common = [...counts.entries()].sort((a, b) => b[1] - a[1])[0] || ['', 0];
  const byClass = {};
  for (const row of rows) {
    const key = row.class || '(none)';
    byClass[key] = byClass[key] || { n: 0, exact60: 0, norm60: 0 };
    byClass[key].n += 1;
    if (prefix(row.pred) === prefix(row.gold)) byClass[key].exact60 += 1;
    if (prefix(normalise(row.pred)) === prefix(normalise(row.gold))) byClass[key].norm60 += 1;
  }
  const pct = (value) => (n ? Number(((value / n) * 100).toFixed(2)) : 0);
  return {
    n,
    gold_chars: { p50: percentile(goldLengths, 0.5), p90: percentile(goldLengths, 0.9), max: Math.max(0, ...goldLengths) },
    share_gold_fits_prefix_pct: pct(goldLengths.filter((length) => length <= PREFIX).length),
    exact_full_pct: pct(exactFull),
    answer_match_60_pct: pct(exact60),
    normalised_60_pct: pct(norm60),
    formatting_gap_points: Number((pct(norm60) - pct(exact60)).toFixed(2)),
    token_f1: { p50: Number(percentile(f1s, 0.5).toFixed(3)), share_at_least_0_5_pct: pct(f1s.filter((f) => f >= 0.5).length) },
    most_common_gold: { value: common[0].slice(0, 80), count: common[1], pct: pct(common[1]) },
    by_class: byClass,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const path = process.argv[2];
  if (!path) { console.error('usage: node scripts/answer-match-audit.mjs rows.jsonl'); process.exit(2); }
  const rows = readFileSync(path, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line));
  console.log(JSON.stringify(audit(rows), null, 1));
}
