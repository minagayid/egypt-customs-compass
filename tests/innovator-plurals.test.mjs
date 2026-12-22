import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const src = readFileSync(new URL('../atlas-pages/innovator.js', import.meta.url), 'utf8');
const start = src.indexOf('  function pluralCat(n) {');
const end = src.indexOf('  function LN(k, n, d) {');
const body = src.slice(start, end);
const cat = (lang, n) => runInNewContext(body + ';pluralCat(' + n + ')', {document: {documentElement: {lang}}});
test('a count picks the plural form its language actually uses', () => {
  assert.equal(cat('en', 1), 'one');
  assert.equal(cat('en', 2), 'other');
  assert.equal(cat('de', 1), 'one');
  assert.equal(cat('fr', 0), 'one', 'French counts zero as singular');
  assert.equal(cat('ru', 1), 'one');
  assert.equal(cat('ru', 3), 'few');
  assert.equal(cat('ru', 11), 'many', 'eleven is many, not one');
  assert.equal(cat('ru', 21), 'one');
  assert.equal(cat('ar', 1), 'one');
  assert.equal(cat('ar', 2), 'two', 'Arabic has a dual');
  assert.equal(cat('ar', 5), 'few');
  assert.equal(cat('ar', 11), 'many');
  assert.equal(cat('zh', 3), 'other');
});
test('every counted sentence in every language carries the form for each category', () => {
  const langs = ['en','ar','de','es','fr','ru','zh','hi'];
  for (const f of ['scripts/build-atlas-pages.py','scripts/atlas_de.py','scripts/atlas_es.py','scripts/atlas_fr.py','scripts/atlas_ru.py','scripts/atlas_zh.py','scripts/atlas_hi.py']) {
    const py = readFileSync(new URL('../'+f, import.meta.url), 'utf8');
    for (const key of ['iv_relevance','iv_future','iv_window','iv_nodate']) {
      for (const c of ['zero','one','two','few','many','other']) {
        assert.ok(py.includes(key+'_'+c+'='), f+' is missing '+key+'_'+c);
      }
    }
  }
});
test('the sentence lookup returns the form for the count it was given', () => {
  const startL = src.indexOf('  function pluralCat(n) {');
  const endL = src.indexOf('  /* The query the person typed travels in the URL they click.');
  const bodyL = src.slice(startL, src.indexOf('  var q = document.getElementById'));
  const table = {
    iv_window_one: 'ONE', iv_window_two: 'TWO', iv_window_few: 'FEW', iv_window_many: 'MANY', iv_window_other: 'OTHER'
  };
  const pick = (lang, n) => runInNewContext(
    bodyL + ';LN("iv_window", ' + n + ', "DEFAULT")',
    {t: table, document: {documentElement: {lang}}});
  assert.equal(pick('en', 1), 'ONE');
  assert.equal(pick('en', 4), 'OTHER');
  assert.equal(pick('ru', 2), 'FEW');
  assert.equal(pick('ru', 5), 'MANY');
  assert.equal(pick('ru', 21), 'ONE');
  assert.equal(pick('ar', 2), 'TWO');
  assert.equal(pick('ar', 7), 'FEW');
  assert.equal(pick('ar', 40), 'MANY');
  assert.equal(pick('en', 3), 'OTHER', 'a language with no separate form falls back, it does not invent one');
});
