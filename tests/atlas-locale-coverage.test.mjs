// Every page this site serves answers at every language prefix.
//
// A page that exists in English and answers 404 at /fr/... is a dead end for a reader who chose
// French: the French nav pointed at the English path, but a pasted link or a hand-typed address
// still landed on nothing. Two mechanisms cover it, and this test holds both: a translated file
// where one exists, and a redirect to the page that does exist where it does not.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const rules = execFileSync('python3', ['-c',
  'import sys; sys.path.insert(0, "scripts"); import atlas_locale_routes as m; print(m.rules())',
], { cwd: root, encoding: 'utf8' });

// Arabic is not here: /ar/homzdoctor/app/ is a real page with its own Arabic copy.
const LOCALES = ['es', 'de', 'fr', 'ru', 'hi', 'zh-hans'];
const BUILD = readFileSync(new URL('../scripts/build-atlas.py', import.meta.url), 'utf8');

// The addresses a reader can reach for under a locale. What matters is that none is a dead end:
// either the language has a page of its own there, or the address redirects to the page that exists.
// Pinning "every one of these redirects in every language" was wrong and the bundle gate proved it -
// model-lab exists in all eight languages, so redirecting its Spanish address would take a Spanish
// reader away from the Spanish page that is already there.
const WORKING = ['app/', 'clinic/', 'me/', 'review/', 'model-lab/', 'visit-checklist.html', 'ocr-check.html'];

const hasOwnPage = (locale, page) =>
  existsSync(new URL(`../atlas-homz/${locale}/homzdoctor/${page}`, import.meta.url));

test('every HomzDoctor address under a locale is a page or a redirect, never a dead end', () => {
  for (const page of WORKING) {
    for (const locale of LOCALES) {
      const rule = `/${locale}/homzdoctor/${page}   /homzdoctor/${page}   302`;
      const own = hasOwnPage(locale, page);
      assert.ok(own || rules.includes(rule),
        `/${locale}/homzdoctor/${page} is a dead end: no page of its own and no rule`);
      assert.ok(!(own && rules.includes(rule)),
        `/${locale}/homzdoctor/${page} redirects away from a page that exists`);
    }
  }
});

test('the redirect is temporary, and says why', () => {
  assert.match(rules, / 302\n/, 'the working-surface redirect is not temporary');
  assert.doesNotMatch(rules, / 301\n/, 'a permanent redirect would outlive the address it covers');
  assert.doesNotMatch(rules, /^\/ar\//m, 'Arabic is redirected away from its own pages');
  const MOD = readFileSync(new URL('../scripts/atlas_locale_routes.py', import.meta.url), 'utf8');
  assert.match(MOD, /English and Arabic only/, 'the module does not say why the rules exist');
  assert.match(BUILD, /atlas_locale_routes'\)\.rules\(\)/, 'the build writes its own rules again');
});

test('the hand-written trees take the chrome words from the generated tables', () => {
  // Skip link, theme button and the language switcher: three words the hand-written pages carried
  // in English on every locale. They come from one function now, applied where the copy is written.
  assert.match(BUILD, /def localize_chrome\(/, 'there is no single place that localizes the chrome');
  assert.match(BUILD, /content = localize_chrome\(content, first\)/, 'the project trees bypass it');
  // The page read may be wrapped by another transform before localize_chrome sees it - the site
  // assets are stamped on the way in - so this pins the fact that the lab and queue pages go
  // through localize_chrome, not the exact expression that happens to be there today.
  assert.match(BUILD, /html = localize_chrome\((?:stamp_site_assets\()?path\.read_text\(encoding='utf-8'\)/,
    'the lab and queue pages bypass it');
  const PAGES = readFileSync(new URL('../scripts/build-atlas-pages.py', import.meta.url), 'utf8');
  assert.match(PAGES, /^LANGUAGE_LABEL = \{/m, 'the switcher word has no table');
  for (const locale of ['en', 'ar', ...LOCALES]) {
    assert.match(PAGES, new RegExp(`'${locale}':`), `LANGUAGE_LABEL is missing ${locale}`);
  }
});
