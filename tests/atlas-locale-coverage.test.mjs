// Every page this site serves answers at every language prefix.
//
// A page that exists in English and answers 404 at /fr/... is a dead end for a reader who chose
// French: the French nav pointed at the English path, but a pasted link or a hand-typed address
// still landed on nothing. Two mechanisms cover it, and this test holds both: a translated file
// where one exists, and a redirect to the page that does exist where it does not.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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

// The hand-written HomzDoctor pages: English and Arabic copies only, and the Arabic tree is
// its own source rather than a locale prefix.
const WORKING = ['app/', 'clinic/', 'me/', 'model-lab/', 'visit-checklist.html', 'ocr-check.html'];

test('the HomzDoctor working surfaces resolve at every localized address', () => {
  for (const page of WORKING) {
    for (const locale of LOCALES) {
      assert.ok(rules.includes(`/${locale}/homzdoctor/${page}   /homzdoctor/${page}   302`),
        `/${locale}/homzdoctor/${page} has no rule`);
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
  assert.match(BUILD, /html = localize_chrome\(path\.read_text\(encoding='utf-8'\), code\)/,
    'the lab and queue pages bypass it');
  const PAGES = readFileSync(new URL('../scripts/build-atlas-pages.py', import.meta.url), 'utf8');
  assert.match(PAGES, /^LANGUAGE_LABEL = \{/m, 'the switcher word has no table');
  for (const locale of ['en', 'ar', ...LOCALES]) {
    assert.match(PAGES, new RegExp(`'${locale}':`), `LANGUAGE_LABEL is missing ${locale}`);
  }
});
