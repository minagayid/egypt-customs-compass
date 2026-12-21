// The HomzDoctor landing page said "Research demo" three times in four lines and folded
// the one sentence that matters, that the demo must not be given real patient details and
// keeps nothing, into a collapsed About panel. The cause was one line in the generator
// writing the public-demo label over the page's own summary, its own lede and its own
// chips at once.
//
// This reads the generator rather than a build, because the pages are generated: a rule
// that only holds in a zip someone remembered to rebuild is not a rule.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const GEN = readFileSync(new URL('../scripts/build-atlas-pages.py', import.meta.url), 'utf8');
const COPY = readFileSync(new URL('../scripts/atlas_homz_demo_copy.py', import.meta.url), 'utf8');
const EN_APP = readFileSync(new URL('../atlas-homz/homzdoctor/app/index.html', import.meta.url), 'utf8');
const AR_APP = readFileSync(new URL('../atlas-homz/ar/homzdoctor/app/index.html', import.meta.url), 'utf8');

const block = (() => {
  const start = GEN.indexOf('from atlas_homz_demo_copy import PUBLIC_DEMO');
  assert.ok(start > 0, 'the public-demo block is gone; check where the notice is applied now');
  return GEN.slice(start, GEN.indexOf('I18N[\'customs\']', start));
})();

test('the public-demo label is written once, as the eyebrow', () => {
  assert.match(block, /eyebrow=_label/, 'the label is no longer the eyebrow');
  assert.doesNotMatch(block, /short=_label/, 'the label is being written over the page summary again');
  assert.doesNotMatch(block, /tags=\[_label\]/, 'the label is being written over the page chips again');
  assert.doesNotMatch(block, /lede=_label/, 'the label is being written over the lede again');
});

test('the lede is the notice, so the safety sentence is above the fold', () => {
  assert.match(block, /short=_notice/, 'the notice is not the page summary any more');
  assert.match(block, /lede=_notice/, 'the notice is not the lede any more');
});

test('every language carries a label, a notice and a privacy line', () => {
  const rows = COPY.match(/^\s{4}'[a-z-]+': \('/gm) || [];
  assert.equal(rows.length, 8, 'expected eight languages in PUBLIC_DEMO, saw ' + rows.length);
  for (const code of ['en', 'ar', 'es', 'de', 'fr', 'ru', 'hi', 'zh-hans']) {
    assert.ok(COPY.includes(`'${code}': ('`), 'no public-demo copy for ' + code);
  }
});

test('About does not print the notice a second time', () => {
  assert.match(GEN, /about_lead = \('' if p\['key'\] == 'homzdoctor'/, 'the About paragraph is unconditional again');
  assert.match(GEN, /\{about_lead\}/, 'the About block no longer uses the conditional paragraph');
});

test('the English intake form is not exemplified in Arabic', () => {
  // The page promises "Arabic, English, or a mix of both", and its example button fills an
  // English sentence on the English page. The placeholder has to match that page.
  const en = /<textarea id="hd-story"[^>]*placeholder="([^"]*)"/.exec(EN_APP);
  const ar = /<textarea id="hd-story"[^>]*placeholder="([^"]*)"/.exec(AR_APP);
  assert.ok(en && ar, 'the story textarea lost its placeholder');
  // The wording is main's to choose; what this holds is that the English page is
  // exemplified in English and the Arabic page in Arabic.
  assert.doesNotMatch(en[1], /[\u0600-\u06FF]/, 'the English page is exemplified in another language: ' + en[1].slice(0, 40));
  assert.match(ar[1], /^[\u0600-\u06FF]/, 'the Arabic page is not exemplified in Arabic');
});
