// The half of the DOI work that is the reader's: when a DOI nobody holds comes back,
// the page has to say that, in the reader's own language. The library and the route
// already answer notFound; this is what the person actually sees.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = readFileSync(new URL('../atlas-pages/innovator.js', import.meta.url), 'utf8');
const DICTS = [
  ['en', '../scripts/build-atlas-pages.py'],
  ['ar', '../scripts/build-atlas-pages.py'],
  ['de', '../scripts/atlas_de.py'],
  ['es', '../scripts/atlas_es.py'],
  ['fr', '../scripts/atlas_fr.py'],
  ['hi', '../scripts/atlas_hi.py'],
  ['ru', '../scripts/atlas_ru.py'],
  ['zh-hans', '../scripts/atlas_zh.py'],
];

test('the page reads the DOI miss the library reports', () => {
  assert.match(page, /data\.doi && data\.notFound && data\.registers/, 'the page no longer branches on a DOI miss');
  assert.match(page, /L\('doi_missing',/, 'the DOI miss has no sentence of its own');
  assert.ok(page.indexOf("L('doi_missing'") < page.indexOf("L('none_but_failed'"),
    'the DOI sentence must be decided before the "sources did not answer" sentence, or a DOI miss prints the wrong one');
  assert.match(page, /reason_not_found: L\('reason_not_found'/,
    'the per-register line must not call a looked-up miss "no answer"');
});

test('the DOI miss and the miss reason exist in all eight languages', () => {
  for (const [lang, rel] of DICTS) {
    const src = readFileSync(new URL(rel, import.meta.url), 'utf8');
    for (const key of ['doi_missing=', 'reason_not_found=']) {
      assert.ok(src.includes(key), lang + ' dictionary has no ' + key.replace('=', ''));
    }
  }
});

test('the DOI miss sentence keeps its placeholder, so the number is in the sentence', () => {
  const en = readFileSync(new URL('../scripts/build-atlas-pages.py', import.meta.url), 'utf8');
  const line = en.split('\n').find((l) => l.includes("doi_missing='No register holds"));
  assert.ok(line, 'the English DOI miss sentence is gone');
  assert.ok(line.includes('{s}'), 'the sentence must carry the DOI the person typed');
});

test('a register that answered "no record" is not printed as one that did not answer', () => {
  assert.match(page, /function sourceWords\(s\)/, 'the source line has no branch for a miss');
  const fn = page.slice(page.indexOf('function sourceWords(s)'), page.indexOf('function renderSources()'));
  assert.ok(fn.includes("s.reason === 'not_found'"), 'a miss must take its own words');
  assert.ok(fn.includes("L('reason_not_found'"), 'a miss must not be described as no answer');
  assert.equal((page.match(/L\('src_failed'/g) || []).length, 1, 'src_failed must be used only inside sourceWords');
});
