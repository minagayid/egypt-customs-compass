// The rate card shows the rate in force, and the rate it replaced is a footnote.
// A reader comparing against an older document has to be able to see that the rate
// changed and when; a reader pricing a shipment must not be offered two rates. So
// the footnote exists, it carries the earlier rate and both dates, it is rendered
// outside the card's rate fields, and the card's own rate comes from the row in
// force alone.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const page = fs.readFileSync(path.join(root, 'atlas-pages', 'customs.js'), 'utf8');
const build = fs.readFileSync(path.join(root, 'scripts', 'build-atlas-pages.py'), 'utf8');

test('the card paints a history line from the rows it was given, and only for an earlier date', () => {
  assert.match(page, /function supersededOn\(row, rows\)/);
  assert.match(page, /String\(r\.effective_from\) < mine/, 'only a row dated before the one in force is history');
  assert.match(page, /String\(r\.origin_scope \|\| ''\) === String\(row\.origin_scope \|\| ''\)/, 'history is the same charge and the same scope');
  assert.match(page, /paintHistory\(row, rows\)/, 'the card paints it where the card is painted');
});

test('the history line is a footnote, not a rate field', () => {
  assert.match(page, /id = 'cc-r-history'/);
  const history = page.slice(page.indexOf('function paintHistory'), page.indexOf('function lookupStore'));
  assert.match(history, /dl\.parentNode\.insertBefore\(el, dl\.nextSibling\)/, 'it sits after the card, outside its fields');
  assert.ok(!/cc-r-rate|cc-r-eff|cc-r-status/.test(history.replace(/document\.getElementById\('cc-r-status'\)/g, '')),
    'the history line writes none of the card rate fields');
  assert.match(history, /It is not the rate in force/);
});

test('the sentence exists in all eight languages', () => {
  for (const lang of ['en', 'ar', 'de', 'es', 'fr', 'hi', 'ru', 'zh-hans']) {
    assert.match(build, new RegExp(`I18N\\['customs'\\]\\['${lang.replace('-', '-')}'\\]\\.update\\(dict\\(rate_history=`),
      `${lang} carries the history sentence`);
  }
});
