/* A symptom a person denies is not a symptom. Before this, "Fever 39.2 for two days and a cough,
   no chest pain." came back as "flagged as needing care today, patterns matched: chest pain" -
   urgent care recommended for the one thing the sentence ruled out. These tests hold the denial
   in both languages, hold that a plain mention still fires, and hold the conservative middle:
   a sentence that mentions the symptom twice, once denied, still fires. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { screen } from '../functions/api/homz/redflags.mjs';

const ids = (text, options) => screen(text, options).matches.map((m) => m.id);
const fires = (text, options) => screen(text, options).level !== 'routine';

test('a denial in English does not fire the pattern it denies', () => {
  assert.equal(fires('Fever 39.2 for two days and a cough, no chest pain.'), false,
    'the sentence that was flagged: it denies chest pain');
  assert.equal(fires('No chest pain.'), false);
  assert.equal(fires('Denies chest pain and shortness of breath.'), false);
  assert.equal(fires('Without chest pain, without breathlessness.'), false);
  assert.equal(fires('No history of chest pain.'), false);
  assert.equal(fires('Never had chest pain.'), false);
  assert.equal(fires('Free of chest pain.'), false);
  assert.equal(fires('Chest pain ruled out.'), false);
});

test('a denial in Arabic does not fire the pattern it denies', () => {
  assert.equal(fires('سخونية ٣٩ لمدة يومين وكحة، مفيش وجع في صدري.'), false);
  assert.equal(fires('مفيش وجع في صدري'), false);
  assert.equal(fires('من غير وجع في صدري'), false);
  assert.equal(fires('بدون ضيق نفس'), false);
  assert.equal(fires('مش عندي وجع في صدري'), false);
  assert.equal(fires('لا يوجد نزيف'), false);
});

test('a plain mention still fires, in both languages', () => {
  assert.equal(fires('Chest pain and shortness of breath since this morning.'), true);
  assert.equal(fires('I have chest pain.'), true);
  assert.equal(fires('وجع في صدري وضيق نفس'), true);
  assert.equal(fires('عندي وجع في صدري'), true);
});

test('a sentence with both a denial and a mention fires, as the conservative direction', () => {
  assert.equal(fires('No chest pain at rest, but chest pain when I climb the stairs.'), true);
  assert.equal(fires('No fever, but chest pain and shortness of breath.'), true);
  assert.equal(fires('مفيش وجع في صدري بس ضيق نفس شديد'), true);
});

test('a negator far from the phrase is not treated as one', () => {
  assert.equal(fires('Not sure what it is, but chest pain and sweating.'), true,
    '"not" three words back is unrelated to the symptom');
});

test('the other patterns in the list are not silenced by a nearby denial of something else', () => {
  assert.equal(fires('No chest pain, but I am vomiting blood.'), true);
  assert.equal(fires('No chest pain, but the worst headache of my life started suddenly.'), true);
});

test('the infant rule respects a denial too', () => {
  assert.equal(ids('No fever, the baby is feeding well.', { age: '0-1' }).includes('infant-fever'), false);
  assert.equal(ids('Fever 38.5 in the baby.', { age: '0-1' }).includes('infant-fever'), true);
});
