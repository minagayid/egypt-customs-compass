// The audit that decides what a string-agreement number is measuring, held to a fixture where the
// answer is known by construction.
//
// The six rows are built so each failure mode is present exactly once: two answers that differ only in
// case or punctuation, one that is a different diagnosis with the same token count, two long free-text
// golds that a 60-character prefix cuts, and one exact copy. If the audit ever stops separating those,
// this test fails.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { audit, joinCasesAndScores, normalise, parseCsv, tokenF1 } from '../scripts/answer-match-audit.mjs';

const rows = readFileSync(new URL('./fixtures/answer-match-rows.jsonl', import.meta.url), 'utf8')
  .split('\n').filter(Boolean).map((line) => JSON.parse(line));

test('the audit separates spelling, meaning and truncation on rows where the answer is known', () => {
  const out = audit(rows);
  assert.equal(out.n, 6);
  assert.equal(out.share_gold_fits_prefix_pct, 66.67);
  assert.equal(out.exact_full_pct, 16.67);
  assert.equal(out.answer_match_60_pct, 33.33);
  assert.equal(out.normalised_60_pct, 66.67);
  assert.equal(out.formatting_gap_points, 33.34);
  assert.equal(out.most_common_gold.pct, 33.33);
  assert.equal(out.token_f1.share_at_least_0_5_pct, 66.67);
  assert.deepEqual(out.by_class.cardiac, { n: 2, exact60: 0, norm60: 1 });
});

test('normalisation folds what is only presentation, in English and Arabic', () => {
  assert.equal(normalise('  Acute   Coronary Syndrome. '), 'acute coronary syndrome');
  assert.equal(normalise('أَلَم فِي الصَّدر'), normalise('ألم في الصدر'));
  assert.notEqual(normalise('Acute coronary syndrome'), normalise('Myocardial infarction'));
});

test('token overlap separates a correct answer wrapped in words from a different answer', () => {
  assert.ok(tokenF1('Acute coronary syndrome', 'the likely diagnosis is acute coronary syndrome') > 0.5);
  assert.equal(tokenF1('Acute coronary syndrome', 'Gastroenteritis'), 0);
  assert.equal(tokenF1('', 'anything'), 0);
});

test('two CSV exports join on the id, and a row present in one file only is reported', () => {
  const cases = parseCsv(readFileSync(new URL('./fixtures/answer-match-cases.csv', import.meta.url), 'utf8'));
  const scores = parseCsv(readFileSync(new URL('./fixtures/answer-match-scores.csv', import.meta.url), 'utf8'));
  const { rows, missing } = joinCasesAndScores(cases, scores);
  assert.equal(rows.length, 2);
  assert.deepEqual(missing, ['c3']);
  const out = audit(rows);
  assert.equal(out.answer_match_60_pct, 0);
  assert.equal(out.normalised_60_pct, 100);
  assert.equal(out.formatting_gap_points, 100);
});

test('the CSV reader keeps quoted commas and doubled quotes', () => {
  const rows = parseCsv('id,gold,pred\na,"Chest pain, radiating","He said ""chest pain"""\n');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].gold, 'Chest pain, radiating');
  assert.equal(rows[0].pred, 'He said "chest pain"');
});
