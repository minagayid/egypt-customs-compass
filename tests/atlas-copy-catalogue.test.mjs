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

const LANGS = [...(build.match(/^LANGS = \(([^)]*)\)/m)?.[1] || '').split(',')]
  .map((s) => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);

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

/* ProCAD is served in every language the site builds, and its copy comes from one table per
 * language. Its script asks its table for keys as `t.<key>`, with an English literal behind two of
 * them. Two of those keys are in none of the eight tables - the row records them - so they are
 * named here rather than hidden: the check fails if a third one appears, and it also fails if one of
 * these two is fixed and the name is left behind. */
const PROCAD_TRANSLATION_PENDING = {
  /* badfile left this list on 26 December, when the refusal sentence was translated into all eight
   * languages: the list is the record of what is outstanding, so it shortens as translations land. */
  example: [],
  loaded: [],
};

test('procad: a catalogue for every language the site builds', () => {
  assert.equal(LANGS.length, 8, 'the site builds eight languages');
  for (const lang of LANGS) {
    const file = ROOT + 'atlas-copy/procad/' + lang + '.json';
    assert.ok(existsSync(file), 'no procad catalogue for ' + lang + ' - run scripts/build-copy-catalogue.py');
  }
});

test('procad: every key the page asks its table for resolves in every language, or is marked for translation', () => {
  /* Two ways in, because the page has two: `t.<key>` where the dictionary is in scope, and
   * word('<key>', ...) where it is not - the loader closure holds `t` but cannot call the L()
   * helper, so its sentences go through word(). Reading only the first shape made this check blind
   * to five keys the moment the refusal moved to word(): on 26 December it passed a page whose
   * refusal text could have gone missing from every language, and it failed only because the
   * registry below still listed a key it could no longer see. */
  const asked = [...new Set([...script('procad.js').matchAll(/\bt\.([a-z0-9_]+)\b|\bword\('([a-z0-9_]+)'/g)].map((m) => m[1] || m[2]))];
  const unresolved = [];
  for (const key of asked) {
    for (const lang of LANGS) {
      if (!(key in catalogue('atlas-copy/procad', lang))) unresolved.push(lang + ':' + key);
    }
  }
  assert.deepEqual(unresolved, [], 'procad shows a key no catalogue carries: ' + unresolved.join(', '));
  /* The marked ones are placeholders, not translations: the six languages carry the English string
   * word for word, so the page shows a real sentence and the build stays green. When a translation
   * lands the value stops matching English, this fails, and the list has to be shortened - which is
   * the direction that matters, because a list nobody has to touch is a list that goes stale. */
  for (const [key, pending] of Object.entries(PROCAD_TRANSLATION_PENDING)) {
    assert.ok(asked.includes(key), key + ' is marked for translation but the page no longer asks for it');
    const english = catalogue('atlas-copy/procad', 'en')[key];
    assert.ok(english, key + ' has no English copy');
    assert.notEqual(catalogue('atlas-copy/procad', 'ar')[key], english, key + ' has no Arabic copy of its own');
    for (const lang of LANGS) {
      const value = catalogue('atlas-copy/procad', lang)[key];
      if (pending.includes(lang)) {
        assert.equal(value, english, key + ' in ' + lang + ' is not the English placeholder any more - translate it, or shorten the list if the translation landed');
      } else if (lang !== 'ar' && lang !== 'en') {
        // Not listed means translated: the value has to differ from the English placeholder.
        // This branch used to fail unconditionally, so the moment one language of a listed key
        // was translated the test could only pass by keeping a stale entry or by weakening it.
        assert.notEqual(value, english, key + ' in ' + lang + ' is still the English placeholder but is not listed as pending');
      }
    }
  }
});

/* The four remaining tool pages, in every language the site builds. Their scripts read their
 * strings from `t.<key>`, and a few `t.` names in the source are JavaScript methods on a local
 * variable rather than keys - `t.replace(...)` on a text variable is the one that exists today, so
 * the methods are named and skipped rather than silently treated as copy. */
const JS_METHODS = new Set(['replace', 'replaceAll', 'forEach', 'map', 'filter', 'join', 'split',
  'slice', 'substring', 'length', 'push', 'indexOf', 'includes', 'trim', 'toLowerCase',
  'toUpperCase', 'toString', 'keys', 'values', 'entries', 'then', 'catch', 'concat', 'sort',
  'reduce', 'some', 'every', 'startsWith', 'endsWith', 'padStart', 'padEnd', 'match']);

for (const tool of ['customs', 'genopedia', 'homzdoctor', 'innovator']) {
  test(tool + ': every key the page asks its table for resolves, in every language', () => {
    const keys = [...new Set([...script(tool + '.js').matchAll(/\bt\.([a-z0-9_]+)\b/g)]
      .map((m) => m[1]).filter((key) => !JS_METHODS.has(key)))];
    const unresolved = [];
    for (const key of keys) {
      for (const lang of LANGS) {
        if (!(key in catalogue('atlas-copy/' + tool, lang))) unresolved.push(lang + ':' + key);
      }
    }
    assert.deepEqual(unresolved, [], tool + ' shows a key no catalogue carries: ' + unresolved.join(', '));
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
