// The pinned baseline. These numbers are what the classifier does on 208 real supplier titles
// today; every later change is measured against them, and a change that "improves" the set by
// editing the set is caught here rather than in a report.
//
// If a change genuinely moves the numbers, update the numbers and the date in the same commit,
// and say which rows moved. Never relax the assertion to make a change pass.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { run, loadItems } from '../scripts/customs-benchmark.mjs';

const root = path.resolve(import.meta.dirname, '..');

test('the set is what it says it is: rows with a source, and rejections with a reason', () => {
  const items = loadItems();
  assert.equal(items.length, 208, 'the pinned set size');
  for (const item of items) {
    assert.ok(item.source && item.source.startsWith('http'), `row without a source: ${item.text}`);
    assert.match(String(item.code), /^\d{4,6}$/);
  }
  const rejected = JSON.parse(fs.readFileSync(path.join(root, 'data', 'customs', 'benchmark', 'rejected.json'), 'utf8'));
  assert.equal(rejected.length, 25);
  for (const row of rejected) assert.ok(row.reason && row.reason.length > 8, 'every rejection carries a reason');
  const overlap = new Set(items.map((i) => i.text)).size;
  assert.equal(overlap, items.length, 'no duplicate rows');
});

test('the baseline, as measured on 21 December 2026 with the strict rule live', async () => {
  const result = await run();
  // [single answers, of those right, candidate lists, right line present in them, right present overall]
  const expected = {
    EG: [24, 12, 45, 20, 15],
    AU: [34, 7, 26, 4, 5],
    GB: [17, 7, 42, 17, 12],
    CA: [11, 3, 75, 25, 13],
  };
  for (const [market, [single, singleRight, candidates, candidatesRight, presentPct]] of Object.entries(expected)) {
    const t = result[market];
    assert.equal(t.single, single, `${market} single-line answers`);
    assert.equal(t.singleRight, singleRight, `${market} of those right`);
    assert.equal(t.candidates, candidates, `${market} candidate lists`);
    assert.equal(t.candidatesRight, candidatesRight, `${market} with the right line present`);
    assert.equal(Math.round((100 * t.present) / t.n), presentPct, `${market} right line present overall`);
  }
});
