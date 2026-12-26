// #194's mechanism: a catalogue per surface per locale, and a checker that fails the deploy when a
// page asks for a string the catalogue does not carry for a locale that page is served in.
//
// Two things this is careful about, because a checker that passes on nothing is worse than none:
// the locales come from the build (ACCOUNT_LANGS), not from a list of its own; and the number of
// silent English fallbacks in the page is recorded beside the catalogue, so a page that grows more
// of them fails here instead of quietly shipping English to an Arabic reader.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url).pathname;
const build = readFileSync(ROOT + 'scripts/build-atlas-pages.py', 'utf8');
const page = readFileSync(ROOT + 'atlas-pages/account.js', 'utf8');

const ACCOUNT_LANGS = [...(build.match(/^ACCOUNT_LANGS = \(([^)]*)\)/m)?.[1] || '').split(',')]
  .map((s) => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);

const catalogue = (lang) => JSON.parse(readFileSync(ROOT + 'atlas-copy/account/' + lang + '.json', 'utf8'));
const recorded = () => JSON.parse(readFileSync(ROOT + 'atlas-copy/account/fallbacks.json', 'utf8'));

/* Every `S.key || 'text'` in the page: the key and the English it falls back to. */
const fallbacks = [...page.matchAll(/S\.([a-z0-9_]+)\s*\|\|\s*'([^']*)'/g)].map((m) => ({key: m[1], text: m[2]}));
/* Every key the page asks the table for, fallback or not. A fallback removed before the string
 * exists leaves a key here and nothing in the catalogue, which is the failure below. */
const asked = [...new Set([...page.matchAll(/S\.([a-z0-9_]+)/g)].map((m) => m[1]))];

/* A key the page asks for with no string, chained to a second key that does have one: it would
 * degrade to the other message rather than rendering nothing. Empty, and it should stay empty - a
 * key that needs a sentence gets the sentence in the copy table, not an entry here. The test fails
 * if an entry names a key the page no longer asks for, so stale exceptions cannot pile up. */
const DEGRADED_TO_GENERIC = {};

test('the locales the catalogue must cover are the ones the build generates', () => {
  assert.ok(ACCOUNT_LANGS.length >= 2, 'the build declares the account page languages');
  assert.ok(ACCOUNT_LANGS.includes('en') && ACCOUNT_LANGS.includes('ar'), 'English and Arabic');
});

test('there is a catalogue for every locale the account page is served in, with the same keys', () => {
  const sets = ACCOUNT_LANGS.map((lang) => {
    const file = ROOT + 'atlas-copy/account/' + lang + '.json';
    assert.ok(existsSync(file), 'no catalogue for ' + lang + ' - run scripts/build-copy-catalogue.py');
    const table = catalogue(lang);
    assert.ok(Object.keys(table).length >= asked.length, lang + ' carries at least the strings the page asks for');
    return new Set(Object.keys(table));
  });
  const [first, ...rest] = sets;
  for (const set of rest) {
    const missing = [...first].filter((key) => !set.has(key));
    const extra = [...set].filter((key) => !first.has(key));
    assert.deepEqual(missing, [], 'a key exists in one locale and not another: ' + missing.join(', '));
    assert.deepEqual(extra, [], 'a key exists in one locale and not another: ' + extra.join(', '));
  }
});

test('every key the page asks for resolves in the catalogue, for every served locale', () => {
  const unresolved = [];
  for (const key of asked) {
    for (const lang of ACCOUNT_LANGS) {
      if (key in catalogue(lang)) continue;
      const chain = DEGRADED_TO_GENERIC[key];
      if (chain && chain in catalogue(lang)) continue;
      unresolved.push(lang + ':' + key);
    }
  }
  assert.deepEqual(unresolved, [], 'the page shows a key no catalogue carries: ' + unresolved.join(', '));
  for (const [key, chain] of Object.entries(DEGRADED_TO_GENERIC)) {
    assert.ok(asked.includes(key), key + ' is listed as degrading but the page no longer asks for it');
    assert.ok(ACCOUNT_LANGS.every((lang) => chain in catalogue(lang)), chain + ' itself must exist');
  }
});

test('the silent English fallbacks have not grown past the number recorded beside the catalogue', () => {
  const count = recorded();
  assert.equal(count.page, 'atlas-pages/account.js', 'the record is about this page');
  const english = fallbacks.filter(({text}) => text.trim()).length;
  assert.ok(
    english <= count.english,
    'account.js has ' + english + ' silent English fallbacks, up from ' + count.english +
      '. Add the string to the catalogue and remove the fallback, or if the strings are new, ' +
      're-run scripts/build-copy-catalogue.py in this same commit so the number is reviewed with them.'
  );
  assert.ok(fallbacks.length - english <= count.null_guards, 'null guards (|| \'\') have not grown either');
  assert.ok(english >= 1, 'the scan actually found the fallbacks (' + english + ')');
});

test('the catalogue is generated from the copy table, not hand-written', () => {
  const generator = readFileSync(ROOT + 'scripts/build-copy-catalogue.py', 'utf8');
  assert.match(generator, /account_pages\.py/, 'it reads the page copy tables');
  assert.match(generator, /ACCOUNT_LANGS/, "and the build's locale list, not its own");
  assert.match(generator, /fallbacks\.json/, 'and records the fallback count beside the catalogue');
});
