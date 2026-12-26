// Row #17 on the gaps register: the Arabic page printed the demonstration notice in English,
// because the service wrote one English sentence and the page preferred it to its own words.
//
// The notice is the sentence that says nothing was stored, so it is the one sentence an Arabic
// reader must be able to read. It is written in both languages on the service now, chosen by the
// language the page says it is being read in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { demoNotice, pageLanguage } from '../functions/api/homz/cases.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const CASES = read('functions/api/homz/cases.js');
const APP = read('atlas-homz/homzdoctor/app.js');
const request = (referer, accept) => ({ headers: { get: (k) => (k === 'referer' ? referer : k === 'accept-language' ? accept : null) } });
const ARABIC = /[\u0600-\u06FF]/;

test('the notice exists in both languages and is chosen by the page language', () => {
  assert.match(CASES, /const DEMO_NOTICE = \{[\s\S]*?en: 'Demonstration: this case was prepared/, 'no English notice');
  assert.match(CASES, /ar: '[^']*[\u0600-\u06FF]/, 'no Arabic notice');
  // Behaviour, not the shape of the source: the old test pinned the exact line
  // "function demoNotice(lang)" and failed when the choice grew a fallback, which is a test
  // failing because the code got better. These call it instead.
  assert.match(demoNotice({ lang: 'ar' }, request(null, null)), ARABIC, 'an Arabic page gets an English notice');
  assert.doesNotMatch(demoNotice({ lang: 'en' }, request('https://atlasworkbench.pages.dev/ar/homzdoctor/app/', 'ar-EG')), ARABIC, 'the body saying English was overruled');
  // A client that forgets to say: the page it came from still says, and so does the reader's own setting.
  assert.match(demoNotice({}, request('https://atlasworkbench.pages.dev/ar/homzdoctor/app/', 'en-GB')), ARABIC, 'the referer did not decide');
  assert.match(demoNotice({}, request(null, 'ar-EG,ar;q=0.9')), ARABIC, 'Accept-Language did not decide');
  assert.doesNotMatch(demoNotice({}, request(null, 'en-GB')), ARABIC, 'an English reader got the Arabic notice');
  assert.equal(pageLanguage({ consent: { lang: 'ar' } }, request(null, null)), 'ar', 'the consent record\'s language was ignored');
});

test('the page tells the service which language it is being read in', () => {
  assert.match(APP, /lang: lang === 'ar' \? 'ar' : 'en'/, 'the page does not send its language');
});

test('the English notice has no Arabic in it, and the Arabic notice has no English sentence', () => {
  const en = /en: '([^']*)'/.exec(CASES)[1];
  const ar = /ar: '([^']*)'/.exec(CASES)[1];
  assert.doesNotMatch(en, /[\u0600-\u06FF]/, 'the English notice carries Arabic');
  assert.match(ar, /[\u0600-\u06FF]/, 'the Arabic notice is not Arabic');
  assert.doesNotMatch(ar, /\b(Demonstration|nothing was stored|case id)\b/, 'the Arabic notice carries an English sentence: ' + ar.slice(0, 60));
});
