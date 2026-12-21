// Row #17 on the gaps register: the Arabic page printed the demonstration notice in English,
// because the service wrote one English sentence and the page preferred it to its own words.
//
// The notice is the sentence that says nothing was stored, so it is the one sentence an Arabic
// reader must be able to read. It is written in both languages on the service now, chosen by the
// language the page says it is being read in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const CASES = read('functions/api/homz/cases.js');
const APP = read('atlas-homz/homzdoctor/app.js');

test('the notice exists in both languages and is chosen by the page language', () => {
  assert.match(CASES, /const DEMO_NOTICE = \{[\s\S]*?en: 'Demonstration: this case was prepared/, 'no English notice');
  assert.match(CASES, /ar: '[^']*[\u0600-\u06FF]/, 'no Arabic notice');
  assert.match(CASES, /function demoNotice\(lang\) \{[\s\S]*?lang === 'ar' \? DEMO_NOTICE\.ar : DEMO_NOTICE\.en/, 'the notice is not chosen by language');
  assert.match(CASES, /notice: demoNotice\(body\.lang\)/, 'the response still writes one fixed sentence');
});

test('the page tells the service which language it is being read in', () => {
  assert.match(APP, /lang: ar \? 'ar' : 'en'/, 'the page does not send its language');
});

test('the English notice has no Arabic in it, and the Arabic notice has no English sentence', () => {
  const en = /en: '([^']*)'/.exec(CASES)[1];
  const ar = /ar: '([^']*)'/.exec(CASES)[1];
  assert.doesNotMatch(en, /[\u0600-\u06FF]/, 'the English notice carries Arabic');
  assert.match(ar, /[\u0600-\u06FF]/, 'the Arabic notice is not Arabic');
  assert.doesNotMatch(ar, /\b(Demonstration|nothing was stored|case id)\b/, 'the Arabic notice carries an English sentence: ' + ar.slice(0, 60));
});
