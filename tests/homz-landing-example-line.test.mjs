// The landing page shows an example sentence in the box. A person reading a page that then tells
// them something about their own words can reasonably wonder whether the example is being read
// too, or whether leaving it in changes the answer. It does not, and the page should say so where
// the box is rather than leave it to be inferred.
//
// Copy only, in every language the page is built in: the same line, saying the same thing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const BUILDER = readFileSync(new URL('../scripts/build-atlas-pages.py', import.meta.url), 'utf8');

test('the line sits under the field it is about', () => {
  assert.match(BUILDER, /<textarea id="hd-one"[^>]*><\/textarea>\s*\n\s*<p class="sub" id="hd-one-example">\{t\['one_example'\]\}<\/p>/);
});

test('every language the page is built in carries the line', () => {
  const languages = ['en', 'ar', 'de', 'es', 'fr', 'hi', 'ru', 'zh-hans'];
  for (const lang of languages) {
    const start = BUILDER.indexOf("I18N['homzdoctor']['" + lang + "']");
    assert.ok(start >= 0, 'no homzdoctor strings for ' + lang);
    const window = BUILDER.slice(start, start + 4000);
    const value = window.match(/one_example='((?:\\.|[^'])*)'/);
    assert.ok(value, 'no one_example copy for ' + lang);
    assert.ok(value[1].trim().length > 30, 'one_example for ' + lang + ' is too short to say anything');
  }
});

test('the English and Arabic lines say the same thing, and the Arabic carries no digits', () => {
  const en = BUILDER.match(/I18N\['homzdoctor'\]\['en'\][\s\S]*?one_example='((?:\\.|[^'])*)'/)[1];
  const ar = BUILDER.match(/I18N\['homzdoctor'\]\['ar'\][\s\S]*?one_example='((?:\\.|[^'])*)'/)[1];
  assert.match(en, /only an example/i);
  assert.match(en, /does not change/i);
  assert.match(ar, /مجرد مثال/);
  assert.match(ar, /مش بيغيّر/);
  assert.ok(!/\d/.test(ar), 'the Arabic line carries digits');
});
