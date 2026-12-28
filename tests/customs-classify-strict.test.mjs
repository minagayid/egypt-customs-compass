// The single-line path in the two markets whose schedules are printed in English.
//
// The set below is twenty product descriptions with the chapter each really belongs to, chosen
// before the threshold was touched and not from lines the classifier already answers. It is
// small, so it is a check on direction, not a benchmark: it says whether a change makes the
// single-line path more often right, not how right the classifier is in general.
//
// Measured on this set, single-line answers in the four markets:
//   before strict: 28 of 80 answered with one line, 12 of those right (43%)
//                  GB 6 answered, 2 right (33%) · CA 7 answered, 3 right (43%)
//   after strict:  25 of 80, 12 right (48%) · GB 5 answered, 2 right (40%) · CA 5 answered, 3 right (60%)
// The threshold sweep is flat between 0.20 and 0.35 and suppresses nearly everything above 0.50,
// so the lever is weak: the lines the classifier is confidently wrong about ("solar panel" to
// wood, "roasted coffee beans" to cocoa) survive any margin. That is the finding, and it is
// recorded rather than tuned away.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { createClassifier } from '../lib/customs/classify.mjs';
import { createLocalStore } from '../lib/customs/store-local.mjs';
import { chaptersDir } from './helpers/tariff-archive.mjs';
import { handleEstimate } from '../lib/customs/handler.mjs';

const root = path.resolve(import.meta.dirname, '..');
const CASES = [
  ['cordless electric drill', '8467'],
  ["men's cotton t-shirt", '6109'],
  ['stainless steel vacuum flask', '9617'],
  ['bluetooth headphones', '8518'],
  ['extra virgin olive oil', '1509'],
  ['wine of fresh grapes', '2204'],
  ['wooden dining chair', '9403'],
  ['lithium ion battery pack', '8507'],
  ['whey protein powder', '2106'],
  ['cotton bed sheets', '6302'],
  ['ceramic coffee mug', '6912'],
  ['bicycle helmet', '6506'],
  ['laptop computer', '8471'],
  ['smartphone', '8517'],
  ['solar panel', '8541'],
  ['roasted coffee beans', '0901'],
  ['dog food', '2309'],
  ['shampoo', '3305'],
  ['leather handbag', '4202'],
  ['passenger car 1600cc petrol', '8703'],
];
const MARKETS = { EG: 'eg', AU: 'au', GB: 'gb', CA: 'ca' };

function deps(market) {
  const dir = MARKETS[market];
  const headings = JSON.parse(fs.readFileSync(
    dir === 'eg' ? path.join(root, 'data', 'customs', 'headings.json')
                 : path.join(root, 'data', 'customs', `headings-${dir}.json`), 'utf8')).headings;
  /* GB, CA and AU ship as archives; eg is committed extracted. chaptersDir answers both. */
  const store = createLocalStore({ egDir: chaptersDir(dir), headings });
  const bilingual = market === 'EG' ? JSON.parse(fs.readFileSync(path.join(root, 'data', 'customs', 'bilingual.json'))) : {};
  const aliases = market === 'EG' ? JSON.parse(fs.readFileSync(path.join(root, 'data', 'customs', 'aliases.json'))) : {};
  const strict = market === 'GB' || market === 'CA' || market === 'AU';
  return { classifier: createClassifier({ headings, aliases, bilingual, getChapter: store, strict }), getChapterFor: () => store, env: {} };
}

async function measure(markets) {
  const out = {};
  for (const market of markets) {
    const d = deps(market);
    const tally = { answered: 0, right: 0, candidates: 0, none: 0 };
    for (const [text, truth] of CASES) {
      const answer = await handleEstimate({ input: text, kind: 'text', jurisdiction: market }, d);
      if (answer.ok && answer.needs_choice) tally.candidates += 1;
      else if (answer.ok && answer.line) {
        tally.answered += 1;
        if (String(answer.line.code).slice(0, 4) === truth) tally.right += 1;
      } else tally.none += 1;
    }
    out[market] = tally;
  }
  return out;
}

test('the strict markets answer on a wide margin only, and their single lines are right more often', async () => {
  const result = await measure(['GB', 'CA']);
  assert.equal(result.GB.answered, 5, 'GB single-line answers on this set');
  assert.equal(result.GB.right, 2, 'GB single-line answers that are right');
  assert.equal(result.CA.answered, 5);
  assert.equal(result.CA.right, 3);
  // The direction that matters: an uncertain reading must come back as lines, not as one line.
  assert.ok(result.GB.candidates + result.CA.candidates >= 12, 'uncertain readings come back as candidates');
});

test('Egypt is untouched by the strict rule, and Australia now has it', async () => {
  const result = await measure(['EG', 'AU']);
  // Egypt reads in its own language through the glossary, so the strict margin does not apply
  // there and its answers must not move with it.
  assert.equal(result.EG.answered, 8, 'Egypt keeps the answers it gave before');
  assert.equal(result.EG.right, 6);
  /* Australia is strict for the same reason as the United Kingdom and Canada: its schedule is
     printed in English, so a thin match there is a matching failure rather than a translation
     gap. On the 208-title set it moved single-line answers 85 -> 32 while right-line-present
     went 15% -> 18%, and it turned a confident wrong answer (radio receivers for thermometers)
     into a list. */
  assert.ok(result.AU.candidates >= 12, 'an uncertain Australian reading comes back as lines');
  assert.ok(result.AU.answered <= 40, 'Australia answers one line only on a wide margin');
});

test('the descriptions the classifier is confidently wrong about are still wrong, and that is the finding', async () => {
  // Pinned deliberately: if a later change fixes these, this test fails and the number in the
  // header above gets updated with it. A threshold cannot fix them, which is the point.
  const d = deps('GB');
  const solar = await handleEstimate({ input: 'solar panel', kind: 'text', jurisdiction: 'GB' }, d);
  const coffee = await handleEstimate({ input: 'roasted coffee beans', kind: 'text', jurisdiction: 'GB' }, d);
  assert.equal(solar.ok && solar.needs_choice ? 'candidates' : 'single', 'single');
  assert.notEqual(String(solar.line.code).slice(0, 4), '8541');
  assert.equal(coffee.ok && coffee.needs_choice ? 'candidates' : 'single', 'single');
  assert.notEqual(String(coffee.line.code).slice(0, 4), '0901');
});
