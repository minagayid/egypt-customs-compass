// Negation, in both languages, on the phrases QA typed.
//
// The defect these pin: the symptom reader matched words and ignored the words
// in front of them, so "no fever, no cough" selected fever and cough, and
// «مفيش حرارة» selected fever. Inventing findings in a triage record is the
// worst direction to be wrong in, so these are the regression tests.
import test from 'node:test';
import assert from 'node:assert/strict';

import { readStory, SYMPTOM_WORDS } from '../functions/api/homz/story-parse.mjs';
import { confirmLine, readSymptoms } from '../functions/api/homz/negation.mjs';
import { screen } from '../functions/api/homz/redflags.mjs';

const read = (text) => readStory(text).symptoms || { ids: [], denied: [] };

test('QA phrase: "no fever, no cough" is two absent symptoms', () => {
  const got = read('no fever, no cough');
  assert.deepEqual(got.ids, []);
  assert.deepEqual(got.denied.sort(), ['cough', 'fever']);
});

test('QA phrase: «مفيش حرارة» is an absent fever', () => {
  const got = read('مفيش حرارة');
  assert.deepEqual(got.ids, []);
  assert.deepEqual(got.denied, ['fever']);
});

test('a negation covers a list joined by و and ولا', () => {
  assert.deepEqual(read('مفيش سخونية ولا كحة').denied.sort(), ['cough', 'fever']);
  assert.deepEqual(read('no fever, no cough and no rash').denied.sort(), ['cough', 'fever', 'rash']);
});

test('the Arabic cues بدون, من غير, لا and مش all negate', () => {
  assert.deepEqual(read('بدون حرارة').denied, ['fever']);
  assert.deepEqual(read('من غير سخونية').denied, ['fever']);
  assert.deepEqual(read('لا حرارة ولا كحة').denied.sort(), ['cough', 'fever']);
  assert.deepEqual(read('مش عندي حرارة').denied, ['fever']);
});

test('the English cues no, not, without, denies and negative all negate', () => {
  assert.deepEqual(read("I don't have a fever").denied, ['fever']);
  assert.deepEqual(read('no fever').denied, ['fever']);
  assert.deepEqual(read('without fever').denied, ['fever']);
  assert.deepEqual(read('denies fever and cough').denied.sort(), ['cough', 'fever']);
  assert.deepEqual(read('negative for fever').denied, ['fever']);
});

test('a contrast ends the negation', () => {
  const en = read('no fever but a cough');
  assert.deepEqual(en.ids, ['cough']);
  assert.deepEqual(en.denied, ['fever']);

  const ar = read('عندي كحة بس مفيش سخونية');
  assert.deepEqual(ar.ids, ['cough']);
  assert.deepEqual(ar.denied, ['fever']);
});

test('two negations in a row affirm', () => {
  assert.deepEqual(read('not without fever').ids, ['fever']);
  assert.deepEqual(read('not without fever').denied, []);
});

test('a symptom denied twice is denied once', () => {
  const got = read('no fever and no fever at all');
  assert.deepEqual(got.ids, []);
  assert.deepEqual(got.denied, ['fever']);
});

test('a later affirmation beats an earlier negation', () => {
  const got = read('no fever last week. Fever came back last night');
  assert.deepEqual(got.ids, ['fever']);
  assert.deepEqual(got.denied, []);
});

test('a later negation beats an earlier affirmation', () => {
  const got = read('fever yesterday, no fever today');
  assert.deepEqual(got.ids, []);
  assert.deepEqual(got.denied, ['fever']);
});

test('«مش قادر» negates the ability, not the symptom', () => {
  // "I cannot breathe" is breathlessness, not the absence of it.
  const got = read('مش قادر أتنفس وعندي حرارة');
  assert.deepEqual(got.ids, ['fever']);
  assert.deepEqual(got.denied, []);
});

test('plain symptoms are still read as present', () => {
  assert.deepEqual(read('I have a fever and a cough').ids.sort(), ['cough', 'fever']);
  assert.deepEqual(read('عندي سخونية وكحة').ids.sort(), ['cough', 'fever']);
  assert.deepEqual(read('fever').ids, ['fever']);
});

test('negation does not silence the red-flag screen', () => {
  // The words still carry the emergency even when a fever is denied.
  assert.equal(screen('وجع في صدري وضيق نفس، مفيش حرارة').level, 'emergency');
  assert.equal(screen('chest pain and breathless, no fever').level, 'emergency');
});

test('the read-back line names what was understood, in both languages', () => {
  const en = confirmLine(readSymptoms('no fever, but a cough', SYMPTOM_WORDS), 'en');
  assert.match(en, /denied: fever/);
  assert.match(en, /present: cough/);

  const ar = confirmLine(readSymptoms('مفيش حرارة وعندي كحة', SYMPTOM_WORDS), 'ar');
  assert.match(ar, /نافي: سخونية/);
  assert.match(ar, /موجود: كحة/);
});

test('an empty sentence reads nothing and says so', () => {
  const empty = confirmLine(readSymptoms('', SYMPTOM_WORDS), 'en');
  assert.match(empty, /No symptoms/);
});
