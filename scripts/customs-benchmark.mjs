// The classifier's ruler: 208 real supplier product titles, each with the HS code the supplier
// prints on its own page, and the page's URL.
//
//   node scripts/customs-benchmark.mjs
//
// Every row was read against the published heading for its code before it was kept; the 25 that
// could not be confirmed are in rejected.json with the reason. Nothing here came from our
// classifier, and nothing was inferred: a row is a product page that states its own code.
//
// Two numbers matter. "Single-line" is how often the engine answers one line and how often that
// line is right. "Present" is how often the right heading is anywhere on the page the reader
// sees, in an answer or in a list; that is the number a reader actually lives with, because a
// list can be picked from and a wrong answer cannot.

import fs from 'node:fs';
import path from 'node:path';

import { createClassifier } from '../lib/customs/classify.mjs';
import { createLocalStore } from '../lib/customs/store.mjs';
import { handleEstimate } from '../lib/customs/handler.mjs';

const root = path.resolve(import.meta.dirname, '..');
const MARKETS = { EG: 'eg', AU: 'au', GB: 'gb', CA: 'ca' };

export function loadItems() {
  return fs.readFileSync(path.join(root, 'data', 'customs', 'benchmark', 'supplier-titles.jsonl'), 'utf8')
    .trim().split('\n').map((line) => JSON.parse(line));
}

export function depsFor(market) {
  const dir = MARKETS[market];
  const headings = JSON.parse(fs.readFileSync(
    dir === 'eg' ? path.join(root, 'data', 'customs', 'headings.json')
                 : path.join(root, 'data', 'customs', `headings-${dir}.json`), 'utf8')).headings;
  const store = createLocalStore({ egDir: path.join(root, 'data', 'tariffs', dir, 'chapters'), headings });
  const bilingual = market === 'EG' ? JSON.parse(fs.readFileSync(path.join(root, 'data', 'customs', 'bilingual.json'))) : {};
  const aliases = market === 'EG' ? JSON.parse(fs.readFileSync(path.join(root, 'data', 'customs', 'aliases.json'))) : {};
  const strict = market === 'GB' || market === 'CA';
  return {
    classifier: createClassifier({ headings, aliases, bilingual, getChapter: store, strict }),
    getChapterFor: () => store,
    env: {},
  };
}

export async function run(markets = Object.keys(MARKETS)) {
  const items = loadItems();
  const out = {};
  for (const market of markets) {
    const deps = depsFor(market);
    const tally = { n: 0, single: 0, singleRight: 0, candidates: 0, candidatesRight: 0, none: 0, present: 0 };
    for (const item of items) {
      const truth = item.code.slice(0, 4);
      tally.n += 1;
      let answer;
      try { answer = await handleEstimate({ input: item.text, kind: 'text', jurisdiction: market }, deps); }
      catch { tally.none += 1; continue; }
      if (answer.ok && answer.needs_choice) {
        tally.candidates += 1;
        if ((answer.candidates || []).some((c) => String(c.code).slice(0, 4) === truth)) {
          tally.candidatesRight += 1; tally.present += 1;
        }
      } else if (answer.ok && answer.line) {
        tally.single += 1;
        if (String(answer.line.code).slice(0, 4) === truth) { tally.singleRight += 1; tally.present += 1; }
      } else tally.none += 1;
    }
    out[market] = tally;
  }
  return out;
}

if (process.argv[1] && process.argv[1].endsWith('customs-benchmark.mjs')) {
  const result = await run();
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  for (const [market, t] of Object.entries(result)) {
    console.log(`${market}: n=${t.n} single=${t.single} (${pct(t.singleRight, t.single)}% right) ` +
      `candidates=${t.candidates} (right line present ${pct(t.candidatesRight, t.candidates)}%) ` +
      `none=${t.none} | right line present overall ${pct(t.present, t.n)}%`);
  }
}
