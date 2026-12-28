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

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { createClassifier } from '../lib/customs/classify.mjs';
import { createTrained } from '../lib/customs/trained.mjs';
import { createLocalStore, createLocalShardStore } from '../lib/customs/store-local.mjs';
import { handleEstimate } from '../lib/customs/handler.mjs';

const root = path.resolve(import.meta.dirname, '..');
const MARKETS = { EG: 'eg', AU: 'au', GB: 'gb', CA: 'ca' };

export function loadItems() {
  return fs.readFileSync(path.join(root, 'data', 'customs', 'benchmark', 'supplier-titles.jsonl'), 'utf8')
    .trim().split('\n').map((line) => JSON.parse(line));
}

/* Which rows are for working and which are for reporting. The set was written
   against three titles and the head rule was then measured on all of it, so from
   that change the whole set is development data: a later change measured on it
   would be scored on the rows it was fitted to. The split is by sha256 of the
   title, so no one can steer it by choosing rows, and the first HELD_OUT by hash
   are the only rows a reported number may use.

   25 December: the set grew from 208 rows to 603, read one page at a time against
   the published heading, and the held-out half grew with it from 70 to 300. A
   number on 70 items moves five points when one answer changes; on 300 it moves a
   third of a point, which is the difference between a signal and a coin toss. The
   142 pages read and rejected in the same pass are in rejected.json with reasons -
   26% of real supplier pages print a code that contradicts their own title, and
   that is part of what the set is for. */
export const HELD_OUT = 300;

export function partition(items, heldOut = HELD_OUT) {
  const keyed = items.map((item) => ({
    item,
    h: crypto.createHash('sha256').update(item.text, 'utf8').digest('hex'),
  }));
  keyed.sort((a, b) => (a.h < b.h ? -1 : a.h > b.h ? 1 : 0));
  return {
    dev: keyed.slice(heldOut).map((k) => k.item),
    heldout: keyed.slice(0, heldOut).map((k) => k.item),
  };
}

/* Where a market's chapters are read from. The tree by default; CUSTOMS_CHAPTERS_ROOT points at a
   directory laid out as <root>/<market>/chapters, which is what a test unpacks into, so the same
   depsFor serves the shipped run and a test on a checkout with no extracted archive. */
export function chaptersFor(dir) {
  const alt = process.env.CUSTOMS_CHAPTERS_ROOT;
  return alt ? path.join(alt, dir, 'chapters') : path.join(root, 'data', 'tariffs', dir, 'chapters');
}

/* The store this returns is the one the tests and the ruler both measure, which is why the path
   it reads has to be a parameter: a store built from a path nobody can see from the caller is how
   a suite ends up green only on the machine where someone extracted the archive. Pass chaptersDir
   to read an unpacked copy anywhere; omit it to read the tree, which is what the shipped run does. */
export function depsFor(market, { chaptersDir = null } = {}) {
  const dir = MARKETS[market];
  const headings = JSON.parse(fs.readFileSync(
    dir === 'eg' ? path.join(root, 'data', 'customs', 'headings.json')
                 : path.join(root, 'data', 'customs', `headings-${dir}.json`), 'utf8')).headings;
  const store = createLocalStore({ egDir: chaptersDir || chaptersFor(dir), headings });
  const bilingual = market === 'EG' ? JSON.parse(fs.readFileSync(path.join(root, 'data', 'customs', 'bilingual.json'))) : {};
  const aliases = market === 'EG'
    ? JSON.parse(fs.readFileSync(path.join(root, 'data', 'customs', 'aliases.json')))
    : JSON.parse(fs.readFileSync(path.join(root, 'data', 'customs', 'english-aliases.json')));
  /* Australia is strict for the same reason as the other two: its schedule is printed in the
     reader's own language, so a thin match is a matching failure, not a translation gap. */
  const strict = market === 'GB' || market === 'CA' || market === 'AU';
  /* The route loads the trained second opinion and hands it to the handler, so a ruler that
     leaves it out measures a pipeline nobody runs: it reported 26% for GB where the page does
     28%, and it counted refusals the page answers with a list. Load it when it is there. */
  let trained = null;
  const modelPath = path.join(root, 'data', 'customs', 'heading-model.json');
  if (fs.existsSync(modelPath)) {
    try { trained = createTrained(JSON.parse(fs.readFileSync(modelPath, 'utf8'))); } catch { trained = null; }
  }
  /* The page reads heading shards and a statistics file; the ruler has to measure that path, not
     the whole-chapter path it replaced, or it measures code nobody runs. */
  let getShards = null;
  try { getShards = createLocalShardStore({ dir: path.join(root, 'data', 'tariffs', dir, 'chapters'), headings }); }
  catch { getShards = null; }
  return {
    classifier: createClassifier({ headings, aliases, bilingual, getChapter: store, getShards, strict }),
    getChapterFor: () => store,
    env: {},
    trained,
  };
}

export async function run(markets = Object.keys(MARKETS), items = loadItems()) {
  const out = {};
  for (const market of markets) {
    const deps = depsFor(market);
    /* Two granularities, both named: "chapter" is the four-digit heading a reader checks the
       line against, "exact" is the code the supplier printed. The exact number is always the
       lower of the two and it is the one that means the page named the same line. */
    const tally = { n: 0, single: 0, singleRight: 0, candidates: 0, candidatesRight: 0, none: 0,
      present: 0, presentExact: 0, singleRightExact: 0, candidatesRightExact: 0 };
    for (const item of items) {
      const truth = item.code.slice(0, 4);
      const exact = String(item.code);
      tally.n += 1;
      let answer;
      try { answer = await handleEstimate({ input: item.text, kind: 'text', jurisdiction: market }, deps); }
      catch { tally.none += 1; continue; }
      const codes = answer.ok
        ? (answer.needs_choice ? (answer.candidates || []).map((c) => String(c.code)) : [String(answer.line && answer.line.code)])
        : [];
      const chapterHit = codes.some((c) => c.slice(0, 4) === truth);
      const exactHit = codes.some((c) => c.startsWith(exact));
      if (answer.ok && answer.needs_choice) {
        tally.candidates += 1;
        if (chapterHit) { tally.candidatesRight += 1; tally.present += 1; }
        if (exactHit) tally.candidatesRightExact += 1;
      } else if (answer.ok && answer.line) {
        tally.single += 1;
        if (chapterHit) { tally.singleRight += 1; tally.present += 1; }
        if (exactHit) tally.singleRightExact += 1;
      } else tally.none += 1;
      if (exactHit) tally.presentExact += 1;
    }
    out[market] = tally;
  }
  return out;
}

if (process.argv[1] && process.argv[1].endsWith('customs-benchmark.mjs')) {
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  /* --split reports the halves apart. A number that goes in front of a person
     comes from the held-out half; the development half is for working. */
  const split = process.argv.includes('--split');
  const sets = split ? partition(loadItems()) : { all: loadItems() };
  for (const [label, items] of Object.entries(sets)) {
    const result = await run(Object.keys(MARKETS), items);
    for (const [market, t] of Object.entries(result)) {
      console.log(`${split ? `${label} ` : ''}${market}: n=${t.n} single=${t.single} (${pct(t.singleRight, t.single)}% right) ` +
        `candidates=${t.candidates} (right line present ${pct(t.candidatesRight, t.candidates)}%) ` +
        `none=${t.none} | right line present overall ${pct(t.present, t.n)}% by chapter, ` +
        `${pct(t.presentExact, t.n)}% exact`);
    }
  }
}
