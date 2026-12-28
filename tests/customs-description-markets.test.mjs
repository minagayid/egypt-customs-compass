// The page reads a description in the markets whose engine can answer one, and says plainly
// what it does elsewhere. Both halves are asserted, because a page that quietly stops reading
// words in a market it used to read them in is the defect this file exists to catch.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { marketChapters } from './helpers/tariff-archive.mjs';

const root = path.resolve(import.meta.dirname, '..');
const page = fs.readFileSync(path.join(root, 'atlas-pages', 'customs.js'), 'utf8');

test('the description box reaches the engine in the markets it can answer', () => {
  const list = /var WORDS_MARKETS = \[([^\]]*)\]/.exec(page);
  assert.ok(list, 'WORDS_MARKETS is missing from the page');
  for (const market of ['GB', 'CA', 'AU']) {
    assert.ok(list[1].includes(`'${market}'`), `${market} is not read in the description box`);
  }
  assert.match(page, /jurisdiction: mode/, 'the request must carry the market the reader chose');
});

test('a market the engine cannot read words in names the markets that can', () => {
  assert.match(page, /ask_other_words/, 'the plain sentence for the other markets must stay');
  /* The sentence is built from WORDS_MARKETS rather than written by hand: "read for Egypt only"
     was true when it was written and became false as each market gained the engine. */
  assert.match(page, /words: listJoin\(wordsMarketNames\(\)\)/, 'the sentence must list the markets from the list');
  const copy = fs.readFileSync(path.join(root, 'scripts', 'build-atlas-pages.py'), 'utf8');
  assert.match(copy, /Words and links are read for \{words\}/);
  assert.ok(!/read for Egypt only/.test(copy), 'the stale sentence must not survive in any language file');
  for (const file of ['atlas_es.py', 'atlas_de.py', 'atlas_fr.py', 'atlas_hi.py', 'atlas_ru.py', 'atlas_zh.py']) {
    const text = fs.readFileSync(path.join(root, 'scripts', file), 'utf8');
    assert.ok(text.includes('ask_other_words') && text.includes('{words}'), `${file} still names a single market`);
  }
});

test('the privacy sentence under the box matches what the page does', () => {
  /* Every market but Egypt reads the description in the browser, so no market but Egypt may
     claim that Atlas receives the words. */
  assert.match(page, /privacy_local_note/, 'the browser sentence must be the one used');
  assert.ok(!/privacy_rate_note', ''\), \{ country: marketName \}/.test(page),
    'no market may claim its description is sent while the engine runs in the page');
});

test('a rate-only answer carries no total and says what it leaves out', async () => {
  const { handleEstimate } = await import('../lib/customs/handler.mjs');
  const { createClassifier } = await import('../lib/customs/classify.mjs');
  const { createLocalStore } = await import('../lib/customs/store-local.mjs');
  const headings = JSON.parse(fs.readFileSync(path.join(root, 'data', 'customs', 'headings-gb.json'), 'utf8')).headings;
  /* The GB chapters are committed as an archive, so on a fresh checkout there is no gb/chapters
     directory and this read failed with ENOENT for a file nothing created. Unpack the chapters the
     classifier asks for on this input (08, 22, 23, 84 - it scores candidate headings across
     chapters, not just the wine chapter) out of the archive the repository carries: deterministic,
     offline, and the real chapters rather than a stub. */
  const store = createLocalStore({ egDir: marketChapters('gb', ['08', '22', '23', '84']), headings });
  const classifier = createClassifier({ headings, aliases: {}, bilingual: {}, getChapter: store });
  const answer = await handleEstimate({ input: 'wine of fresh grapes', kind: 'text', jurisdiction: 'GB' },
    { classifier, getChapterFor: () => store, env: {} });
  assert.equal(answer.ok, true);
  assert.equal(answer.estimate, null);
  assert.ok(answer.line.description_ar, 'the card needs the line text, which for the UK is English');
  assert.match(answer.line.description_ar, /wine/i);
  assert.ok((answer.excludes || []).length >= 2);
});

test('changing the market empties the answer before the new request goes out', () => {
  /* A rate belongs to the country it was read for. Leaving the previous market's line on screen
     while the selector says another country is a wrong-country rate, which is the money error
     this page exists to prevent. */
  const body = /function bumpMarket\(\) \{([\s\S]*?)\n  \}/.exec(page);
  assert.ok(body, 'bumpMarket is missing from the page');
  assert.match(body[1], /askClear\(\)/, 'the answer area must be emptied on a market change');
  assert.match(body[1], /invalidateMoney\(/, 'the money line must be emptied on a market change');
});

test('a pasted link is sent as a link, not scored as words', () => {
  /* The route can read a page; the page cannot fetch another site from the browser. A pasted
     product link used to be scored as if its URL were a description, which answered from the
     words in the address and never asked the route to read the page. */
  assert.match(page, /kind: 'link'/, 'the page never asks the route to read a link');
  assert.match(page, /\^https\?:\\\/\\\/\\S\+\$/, 'the page does not test the input for a link');
});
