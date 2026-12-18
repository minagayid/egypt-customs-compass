// The credential screen is a template and a script that have to agree: the script looks up
// elements by id, and the template has to have them. This is the guard against a rename on
// one side leaving a dead form on the other, plus the two statements the page must make.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const PAGES = readFileSync(new URL('../scripts/account_pages.py', import.meta.url), 'utf8');
const JS = readFileSync(new URL('../atlas-pages/account.js', import.meta.url), 'utf8');
const GEN = readFileSync(new URL('../scripts/build-atlas-pages.py', import.meta.url), 'utf8');

test('every id the script reaches for exists in the template', () => {
  const ids = [...JS.matchAll(/\$\('([a-z-]+)'\)/g)].map((m) => m[1]);
  const unique = [...new Set(ids)];
  assert.ok(unique.length >= 8, 'the script looks up its fields by id');
  for (const id of unique) {
    assert.match(PAGES, new RegExp(`id="${id}"`), `the template is missing #${id}`);
  }
});

test('the page says what the account holds and what it never holds, in both languages', () => {
  assert.match(PAGES, /No patient records, no scans, no symptoms, no test results/);
  assert.match(PAGES, /مفيش سجلات مرضى، ولا سكانات، ولا أعراض، ولا نتايج تحاليل/);
  assert.match(PAGES, /Your email, your name, and your organisation/);
  assert.match(PAGES, /Signing in here signs you in to this site only/);
});

test('all six sites have a purpose line in both languages', () => {
  for (const site of ['innovator', 'genopedia', 'customs', 'procad', 'homzdoctor', 'dentaloop']) {
    const block = PAGES.slice(PAGES.indexOf(`'${site}': {`), PAGES.indexOf(`'${site}': {`) + 400);
    assert.match(block, /'en':/, `${site} has no English purpose line`);
    assert.match(block, /'ar':/, `${site} has no Arabic purpose line`);
  }
});

test('the generator builds one screen per site and language, and keeps them out of search', () => {
  assert.match(GEN, /for p in PROJECTS:/);
  assert.match(GEN, /'\/' \+ p\['key'\] \+ '\/account\/'/);
  assert.match(GEN, /if lang in \('en', 'ar'\):/);
  assert.match(GEN, /noindex=True, langs=\('en', 'ar'\)/, 'the account screens are noindex and switch only between the two languages they are written in');
});

test('the account script posts to the two endpoints that exist', () => {
  assert.match(JS, /'\/api\/auth\/signin'/);
  assert.match(JS, /'\/api\/auth\/signup'/);
  assert.match(JS, /credentials: 'same-origin'/);
});
