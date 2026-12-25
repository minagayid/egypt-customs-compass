// The language path: asked in Egyptian Arabic, answered in Arabic a patient can read.
//
// What these tests hold: the rule sent to the model asks for the patient's language AND for plain
// words, in both directions; the public demonstration can show the path with fixed fictional
// sentences in both languages, and still refuses anything that looks like a visitor's own words.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { languageRule } from '../functions/api/homz/assess.js';
import { screen } from '../functions/api/homz/redflags.mjs';

const demo = readFileSync(new URL('../functions/api/homz/demo-assess.js', import.meta.url), 'utf8');

test('the rule asks for the language the person used, not a default', () => {
  assert.match(languageRule('زوري بيوجعني وسخونية'), /Arabic/);
  assert.match(languageRule('my throat hurts'), /English/);
  // A sentence with no Arabic in it is not an Arabic case, whatever the page's language is.
  assert.match(languageRule('sore throat ٣ أيام'), /Arabic/);
  assert.match(languageRule(''), /English/);
});

test('the rule asks for plain words, in both directions', () => {
  const ar = languageRule('زوري بيوجعني');
  assert.match(ar, /way a patient talks/, 'Arabic answers are not asked to be plain');
  assert.match(ar, /no English or Latin medical terms/, 'Arabic answers may still carry Latin terms');
  assert.match(ar, /describe it in plain Arabic first/, 'an Arabic term has no fallback rule');
  const en = languageRule('my throat hurts');
  assert.match(en, /way a patient talks/, 'English answers are not asked to be plain');
  assert.match(en, /no medical jargon/, 'English answers may still carry jargon');
  assert.match(en, /say what it means in plain English first/);
});

test('the demonstration carries the same picture in both languages, and no free text', () => {
  // The fixture block is the public surface: it is the only thing the route will run.
  for (const id of ['throat-ar', 'throat-en']) {
    assert.match(demo, new RegExp("'" + id + "'"), id + ' is not a fixture');
  }
  assert.match(demo, /حالة خيالية/, 'the Arabic fixture is not Arabic');
  // A visitor's own words are still refused: the body may name a fixture and a language, nothing else.
  assert.match(demo, /k !== 'fixtureId' && k !== 'lang'/, 'the demonstration started accepting free text');
});

test('both tellings are the same clinical picture, so the answers can be compared', () => {
  const ar = 'حالة خيالية: زوري بيوجعني وسخونية بقالي يومين';
  const en = 'FICTIONAL: my throat hurts and I have had a fever for two days';
  const a = screen(ar, { age: '18-64' });
  const e = screen(en, { age: '18-64' });
  assert.equal(a.level, e.level, 'the two tellings screen at different levels: ' + a.level + ' vs ' + e.level);
  assert.equal(a.level, 'routine');
});
