// The line under the Denta Lab heading is written once, in one place.
//
// The dictionaries used to carry their own `det`, and the table at the bottom of the file carried
// another; the loop that applies the table runs last, so the page served the table's sentence while
// the dictionaries' sentence sat in the file where no reader could reach it and no edit to it could
// be seen. Read with a grep that looks like two copies of one field and nothing more, which is how
// two people read the same build and disagreed about it. So this reads the file the way the page
// does: it runs it, asks for the line in every language, and then runs it again with the table
// withheld - because a field written in two places shows up as a line that survives when its writer
// is taken away.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = readFileSync(join(root, 'atlas-dentaloop/lab/i18n.js'), 'utf8');
const DENTA = readFileSync(join(root, 'atlas-dentaloop/lab/denta.js'), 'utf8');
const LANGS = ['en', 'ar', 'fr', 'es', 'de', 'ru', 'hi', 'zh-hans'];

/* The page loads this file with a script tag, where `self` is the window, and denta.js then reads
   the dictionaries off the global it left behind. A context whose `self` is the context is the same
   load, and asking that global is the same read. */
function load({ withholdTable = false } = {}) {
  const ctx = {};
  ctx.self = ctx;
  ctx.window = ctx;
  vm.createContext(ctx);
  if (withholdTable) {
    /* Hide the keys of the one table whose values are plain strings - the line table - from
       Object.keys, so the loop that applies it finds nothing to apply. The rest of the file runs
       exactly as it does on the page. */
    vm.runInContext(`(function () {
      const LANGS = ${JSON.stringify(LANGS)};
      const real = Object.keys;
      Object.keys = function (value) {
        const keys = real(value);
        const isLineTable = keys.length === LANGS.length
          && keys.every((k) => LANGS.indexOf(k) >= 0)
          && keys.every((k) => typeof value[k] === 'string');
        return isLineTable ? [] : keys;
      };
    })();`, ctx);
  }
  vm.runInContext(SOURCE, ctx);
  return ctx.DentaI18n;
}

/* denta.js line 40, as it stands: the page's own accessor, including its fallback to English. */
function line(I, lang) {
  const s = (I.S[lang] || I.S.en).det;
  return s == null ? I.S.en.det : s;
}

test('every language has the line, and it is the sentence the page serves today', () => {
  const I = load();
  assert.deepEqual([...I.LANGS].sort(), [...LANGS].sort(), 'the file serves a different set of languages');
  for (const lang of LANGS) {
    const text = line(I, lang);
    assert.equal(typeof text, 'string', lang + ' has no line under the heading');
    assert.ok(text.length > 40, lang + ' has a line too short to be the sentence');
  }
  assert.match(line(I, 'en'), /measures on the radiograph you bring/, 'the English line changed');
  assert.match(line(I, 'de'), /misst auf dem Röntgenbild/, 'the German line changed');
  assert.match(line(I, 'ar'), /بتقيس على الأشعة/, 'the Arabic line changed');
});

test('the line is written once: withhold the table and no language has one', () => {
  const withheld = load({ withholdTable: true });
  const survivors = LANGS.filter((lang) => (withheld.S[lang] || {}).det != null);
  assert.deepEqual(survivors, [], 'a second copy of the line is in the dictionaries again: ' + survivors.join(', '));
});

test('the line this file carries is the one the page prints under the heading', () => {
  assert.match(DENTA, /T\('det'\)/, 'the page no longer prints the line this file carries');
  const head = DENTA.slice(DENTA.indexOf("T('title')"));
  assert.ok(head.indexOf("T('sub')") < head.indexOf("T('det')"), 'the line is no longer under the heading and its subtitle');
});
