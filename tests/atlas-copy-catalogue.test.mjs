// #194's mechanism: a catalogue per surface per locale, and a checker that fails the deploy when a
// page asks for a string the catalogue does not carry for a locale that page is served in.
//
// The locales come from the build (ACCOUNT_LANGS), not from a list of its own, because a checker
// with its own idea of which locales a page serves either passes on nothing or fails on pages that
// never existed. The number of silent English fallbacks each script carries is recorded beside the
// catalogue, so a page that grows more of them fails here instead of quietly shipping English.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url).pathname;
const build = readFileSync(ROOT + 'scripts/build-atlas-pages.py', 'utf8');

const ACCOUNT_LANGS = [...(build.match(/^ACCOUNT_LANGS = \(([^)]*)\)/m)?.[1] || '').split(',')]
  .map((s) => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);

/* The pages whose strings come from a table, and where that table's catalogue lives. */
const SURFACES = [
  {name: 'account', script: 'account.js', catalogue: 'atlas-copy/account'},
  {name: "the inspector's check", script: 'customs-check.js', catalogue: 'atlas-copy/customs-check'},
  {name: "the exporter's origin page", script: 'customs-origin.js', catalogue: 'atlas-copy/customs-origin'},
];

const catalogue = (dir, lang) => JSON.parse(readFileSync(ROOT + dir + '/' + lang + '.json', 'utf8'));
const script = (name) => readFileSync(ROOT + 'atlas-pages/' + name, 'utf8');
const asked = (name) => [...new Set([...script(name).matchAll(/S\.([a-z0-9_]+)/g)].map((m) => m[1]))];

/* A key the page asks for with no string, chained to a second key that does have one: it would
 * degrade to the other message rather than rendering nothing. Empty, and it should stay empty - a
 * key that needs a sentence gets the sentence in the copy table, not an entry here. */
const DEGRADED_TO_GENERIC = {};

test('the locales the catalogues must cover are the ones the build generates', () => {
  assert.ok(ACCOUNT_LANGS.length >= 2, 'the build declares the account page languages');
  assert.ok(ACCOUNT_LANGS.includes('en') && ACCOUNT_LANGS.includes('ar'), 'English and Arabic');
});

for (const surface of SURFACES) {
  test(surface.name + ': a catalogue for every served locale, with the same keys', () => {
    const sets = ACCOUNT_LANGS.map((lang) => {
      const file = ROOT + surface.catalogue + '/' + lang + '.json';
      assert.ok(existsSync(file), 'no catalogue for ' + lang + ' - run scripts/build-copy-catalogue.py');
      const table = catalogue(surface.catalogue, lang);
      assert.ok(Object.keys(table).length >= asked(surface.script).length,
        lang + ' carries at least the strings the page asks for');
      return new Set(Object.keys(table));
    });
    const [first, ...rest] = sets;
    for (const set of rest) {
      const missing = [...first].filter((key) => !set.has(key));
      const extra = [...set].filter((key) => !first.has(key));
      assert.deepEqual(missing, [], surface.name + ': a key exists in one locale and not another: ' + missing.join(', '));
      assert.deepEqual(extra, [], surface.name + ': a key exists in one locale and not another: ' + extra.join(', '));
    }
  });

  test(surface.name + ': every key the page asks for resolves, in every served locale', () => {
    const unresolved = [];
    for (const key of asked(surface.script)) {
      for (const lang of ACCOUNT_LANGS) {
        if (key in catalogue(surface.catalogue, lang)) continue;
        const chain = DEGRADED_TO_GENERIC[key];
        if (chain && chain in catalogue(surface.catalogue, lang)) continue;
        unresolved.push(lang + ':' + key);
      }
    }
    assert.deepEqual(unresolved, [], surface.name + ' shows a key no catalogue carries: ' + unresolved.join(', '));
  });
}

test('no page script carries more silent English fallbacks than the number recorded', () => {
  const recorded = JSON.parse(readFileSync(ROOT + 'atlas-copy/account/pages.json', 'utf8'));
  const live = {};
  for (const name of Object.keys(recorded)) {
    const hits = [...script(name.replace('atlas-pages/', '')).matchAll(/S\.[a-z0-9_]+\s*\|\|\s*'([^']*)'/g)]
      .filter((m) => m[1].trim()).length;
    live[name] = hits;
  }
  for (const [name, count] of Object.entries(recorded)) {
    assert.ok(live[name] <= count,
      name + ' has ' + live[name] + ' silent English fallbacks, up from ' + count +
      '. Add the string to the catalogue and remove the fallback, or if the strings are new, ' +
      're-run scripts/build-copy-catalogue.py in this same commit so the number is reviewed with them.');
  }
  assert.ok(Object.values(live).some((n) => n > 0), 'the scan actually found fallbacks');
});

test('the catalogues are generated from the copy tables, not hand-written', () => {
  const generator = readFileSync(ROOT + 'scripts/build-copy-catalogue.py', 'utf8');
  assert.match(generator, /account_pages\.py/, 'it reads the page copy tables');
  assert.match(generator, /CHECK_COPY|tables_in_build/, 'and the tables written in the build');
  assert.match(generator, /ACCOUNT_LANGS/, "and the build's locale list, not its own");
  assert.match(generator, /pages\.json/, 'and records the fallback counts beside the catalogues');
});
