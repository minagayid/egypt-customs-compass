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
import { marketsRoot } from './helpers/tariff-archive.mjs';
import { chaptersFor } from '../scripts/customs-benchmark.mjs';

/* The ruler measures the markets, so it gets the markets: GB, CA and AU all ship as archives and a
   fresh checkout has none of them extracted. */
process.env.CUSTOMS_CHAPTERS_ROOT = marketsRoot(['eg', 'gb', 'ca', 'au']);

const root = path.resolve(import.meta.dirname, '..');

test('the set is what it says it is: rows with a source, and rejections with a reason', () => {
  const items = loadItems();
  assert.equal(items.length, 603, 'the pinned set size');
  for (const item of items) {
    assert.ok(item.source && item.source.startsWith('http'), `row without a source: ${item.text}`);
    assert.match(String(item.code), /^\d{4,6}$/);
  }
  const rejected = JSON.parse(fs.readFileSync(path.join(root, 'data', 'customs', 'benchmark', 'rejected.json'), 'utf8'));
  assert.equal(rejected.length, 167);
  for (const row of rejected) assert.ok(row.reason && row.reason.length > 8, 'every rejection carries a reason');
  const overlap = new Set(items.map((i) => i.text)).size;
  assert.equal(overlap, items.length, 'no duplicate rows');
});

test('the baseline, as measured on 21 December 2026 with the served pipeline', async () => {
  const result = await run();
  /* [single answers, of those right, candidate lists, right line present in them, right present
     overall by chapter, right present overall by exact code]
     Measured with the trained second opinion loaded, which is what the route hands the handler:
     without it the ruler measures a pipeline nobody runs and reports 26% for GB where the page
     does 28%. The chapter number counts the four-digit heading a reader checks the line against;
     the exact number counts the code the supplier printed, which is always the lower of the two. */
  const expected = {
    // 25 December: 0306170000 (frozen Vannamei shrimp) carried both an ordinary and an
    // agreement rate, and the ordinary row now wins instead of the first row in the file, so
    // that one title settles on the single correct line instead of a five-code list. The row
    // was right in both cases; only the shape of the answer moved. Every other market is
    // unchanged, and so are the two percentages.
    // 25 December, second change: three batches of dictionary entries written against the
    // development half of this set (phrases the schedule prints for the line, not single
    // words). On the whole 208 the chapter number rises three to seven points and the exact
    // number two to six; on the held-out 70 the exact number moves only for EG, 17% to 20%,
    // which is the number that counts and the reason the batches stopped there.
    // 25 December, third change: the set grew from 208 supplier titles to 603, every new row
    // read against the published heading and 142 candidate pages rejected with reasons (26% of
    // them printed a code that contradicts their own title). The whole-set tallies below are the
    // new ruler, and the held-out half is 300 rows instead of 70. Nothing in the classifier
    // changed in this commit: the numbers moved because the set they are measured on grew.
    // 25 December, fourth change: a colour, a configuration word ("dual", "single", "sim") and a
    // lone hyphen can no longer be the head noun, because none of them names a product: a phone
    // titled "Samsung Galaxy A26 Dual SIM ... 5G - White" was read as wood on "white", and a
    // Xiaomi one was refused on "dual". No single-line answer that was right was lost anywhere.
    // EG gained two singles and one of them is right, and its exact-code presence goes 30 to 31.
    // AU gained one single and it is right. CA turned two wrong singles back into lists with its
    // right count unchanged. GB is unchanged in singles and gains two right lines in its lists.
    EG: [159, 109, 254, 153, 43, 31],
    AU: [95, 45, 327, 191, 39, 28],
    GB: [83, 49, 336, 228, 46, 30],
    CA: [64, 27, 392, 247, 45, 36],
  };
  for (const [market, [single, singleRight, candidates, candidatesRight, presentPct, exactPct]] of Object.entries(expected)) {
    const t = result[market];
    assert.equal(t.single, single, `${market} single-line answers`);
    assert.equal(t.singleRight, singleRight, `${market} of those right`);
    assert.equal(t.candidates, candidates, `${market} candidate lists`);
    assert.equal(t.candidatesRight, candidatesRight, `${market} with the right line present`);
    assert.equal(Math.round((100 * t.present) / t.n), presentPct, `${market} right line present overall, by chapter`);
    assert.equal(Math.round((100 * t.presentExact) / t.n), exactPct, `${market} right line present overall, exact code`);
  }
});

test('the head noun is a noun the schedule prints a heading for', async () => {
  // The rule, stated once: the head is the last noun in the leading phrase that the schedule
  // itself prints a heading for, so a word the schedule has never seen cannot decide the answer
  // ("250ml Marasca Olive Oil Glass Bottles" used to head on "glass", which only describes the
  // material). Packaging words are still not head candidates, so "cooking oil in bottles" is oil.
  const { createClassifier, headInSchedule, headToken, vocabularyOf } = await import('../lib/customs/classify.mjs');
  const headings = JSON.parse(fs.readFileSync(path.join(root, 'data', 'customs', 'headings-gb.json'), 'utf8')).headings;
  const vocabulary = vocabularyOf(headings.map((h) => ({
    tf: new Map(String([h.en, ...h.hs6.map((x) => x.d)].join(' ')).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).map((w) => [w, 1])),
  })));
  assert.equal(headInSchedule('cooking oil in bottles', vocabulary), 'oil');
  assert.equal(headInSchedule('extra virgin olive oil', vocabulary), 'oil');
  assert.equal(headInSchedule('three phase electric motors', vocabulary), 'motors');
  assert.equal(headToken('250ml-1000ml Marasca Olive Oil Glass Bottles with Cork Lid'), 'glass',
    'the old head, kept as the fallback for words the schedule does not print');

  // And the material must not become the product: a glass bottle is not a duty on olive oil.
  const { createLocalStore } = await import('../lib/customs/store-local.mjs');
  const { handleEstimate } = await import('../lib/customs/handler.mjs');
  const store = createLocalStore({ egDir: chaptersFor('gb'), headings });
  const d = {
    classifier: createClassifier({ headings, aliases: {}, bilingual: {}, getChapter: store, strict: true }),
    getChapterFor: () => store,
    env: {},
  };
  const answer = await handleEstimate({ input: '250ml-1000ml Marasca Olive Oil Glass Bottles with Cork Lid', kind: 'text', jurisdiction: 'GB' }, d);
  const codes = !answer.ok ? [] : answer.needs_choice ? answer.candidates.map((c) => String(c.code)) : [String(answer.line && answer.line.code)];
  assert.ok(!codes.some((code) => code.startsWith('1509')), `glass bottles answered as olive oil: ${JSON.stringify(codes)}`);
});
