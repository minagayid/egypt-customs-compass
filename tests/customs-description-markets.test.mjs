// The page reads a description in the markets whose engine can answer one, and says plainly
// what it does elsewhere. Both halves are asserted, because a page that quietly stops reading
// words in a market it used to read them in is the defect this file exists to catch.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const page = fs.readFileSync(path.join(root, 'atlas-pages', 'customs.js'), 'utf8');

test('the description box reaches the engine in the markets it can answer', () => {
  const list = /var WORDS_MARKETS = \[([^\]]*)\]/.exec(page);
  assert.ok(list, 'WORDS_MARKETS is missing from the page');
  for (const market of ['GB', 'CA']) {
    assert.ok(list[1].includes(`'${market}'`), `${market} is not read in the description box`);
  }
  assert.match(page, /jurisdiction: mode/, 'the request must carry the market the reader chose');
});

test('a market the engine cannot read words in still says so, per market', () => {
  assert.match(page, /ask_other_words/, 'the plain sentence for the other markets must stay');
  const copy = fs.readFileSync(path.join(root, 'scripts', 'build-atlas-pages.py'), 'utf8');
  assert.match(copy, /Words and links are read for Egypt only/);
});

test('a rate-only answer carries no total and says what it leaves out', async () => {
  const { handleEstimate } = await import('../lib/customs/handler.mjs');
  const { createClassifier } = await import('../lib/customs/classify.mjs');
  const { createLocalStore } = await import('../lib/customs/store-local.mjs');
  const headings = JSON.parse(fs.readFileSync(path.join(root, 'data', 'customs', 'headings-gb.json'), 'utf8')).headings;
  const store = createLocalStore({ egDir: path.join(root, 'data', 'tariffs', 'gb', 'chapters'), headings });
  const classifier = createClassifier({ headings, aliases: {}, bilingual: {}, getChapter: store });
  const answer = await handleEstimate({ input: 'wine of fresh grapes', kind: 'text', jurisdiction: 'GB' },
    { classifier, getChapterFor: () => store, env: {} });
  assert.equal(answer.ok, true);
  assert.equal(answer.estimate, null);
  assert.ok(answer.line.description_ar, 'the card needs the line text, which for the UK is English');
  assert.match(answer.line.description_ar, /wine/i);
  assert.ok((answer.excludes || []).length >= 2);
});
