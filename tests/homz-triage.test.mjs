// The red-flag line is the one piece of this project that decides whether
// somebody waits months or goes to a hospital today, so it is tested against the
// sentences people actually write rather than against its own internals.
import test from 'node:test';
import assert from 'node:assert/strict';

import { screen, caveat, emergencyLine, normalize } from '../functions/api/homz/redflags.mjs';
import { readStory, bandForAge } from '../functions/api/homz/story-parse.mjs';

const level = (text, options) => screen(text, options).level;

test('the presentation QA typed in Egyptian Arabic is an emergency', () => {
  // Verbatim from the run that found the defect: chest pain since yesterday,
  // breathless, cold sweat, appointment in three months.
  const text = 'وجع في صدري من امبارح وبحس بضيق نفس وعرق بارد، عندي موعد كمان ٣ شهور';
  assert.equal(level(text), 'emergency');
});

test('a knee complaint stays routine', () => {
  assert.equal(level('وجع في الركبة وقت طلوع السلالم'), 'routine');
  assert.equal(level('knee pain when climbing stairs'), 'routine');
});

test('chest pain with sweating is an emergency in English too', () => {
  assert.equal(level('I have chest pain and I am sweating'), 'emergency');
});

test('stroke signs, bleeding, anaphylaxis and suicidal words all escalate', () => {
  assert.equal(level('وشي مايل ومش قادر أتكلم من الصبح'), 'emergency');
  assert.equal(level('بتقيأ دم من ساعتين'), 'emergency');
  assert.equal(level('لساني وارم وضيق نفس بعد دوا'), 'emergency');
  assert.equal(level('عايز أموت ومش عارف أكمل'), 'emergency');
  assert.equal(level('حامل في الشهر التاني وفي نزيف'), 'emergency');
});

test('breathlessness alone is urgent, not routine', () => {
  assert.equal(level('حاسس بضيق في النفس'), 'urgent');
  // The preposition is attached to the word, which is how people write it.
  assert.equal(level('عندي بضيق في النفس من امبارح'), 'urgent');
});

test('a word inside another word is not a match', () => {
  // "دم" used to match inside "قدمي" before the matcher became word-boundary
  // based; a false emergency is its own kind of harm.
  assert.equal(level('قدمي بتوجعني'), 'routine');
  assert.equal(level('عندي صداع خفيف'), 'routine');
});

test('a fever in a baby under one is urgent once the age is known', () => {
  assert.equal(level('طفلي عنده سخونية', { age: '0-1' }), 'urgent');
  assert.equal(level('طفلي عنده سخونية', { age: '18-64' }), 'routine');
});

test('the words carry their own caveat and their own number', () => {
  assert.match(emergencyLine('en'), /123/);
  assert.match(emergencyLine('ar'), /١٢٣/);
  assert.match(caveat('en'), /not a diagnosis/i);
  assert.match(caveat('ar'), /مش تشخيص/);
  // The caveat has to admit the limit, because a clean screen is not a clean bill.
  assert.match(caveat('en'), /cannot catch everything/i);
});

test('normalisation folds the spellings people use for the same word', () => {
  assert.equal(normalize('أتنفس'), normalize('اتنفس'));
  assert.equal(normalize('سخونية'), normalize('سخونيه'));
  assert.equal(normalize('٤٥'), '45');
});

test('the sentence gives up its fields without a model', () => {
  const read = readStory('وجع في بطن بنتي من ٣ ايام، عندها ٧ سنين، وشدته ٨ من ١٠');
  assert.equal(read.age.band, '2-11');
  assert.equal(read.age.years, 7);
  assert.equal(read.duration.band, 'd2');
  assert.equal(read.severity.value, 8);
});

test('an appointment in the future is not how long the symptom has lasted', () => {
  const read = readStory('وجع في صدري من امبارح، عندي ٥٨ سنة، وموعدي بعد ٣ شهور');
  assert.equal(read.duration.band, 'd1');
  assert.equal(read.age.band, '18-64');
  assert.equal(read.appointment_mentioned, true);
});

test('symptoms are read with the article and the conjunction attached', () => {
  const read = readStory('بقالي اسبوعين بكح وسخونية');
  assert.deepEqual(read.symptoms.ids.sort(), ['cough', 'fever']);
  assert.equal(read.duration.band, 'd3');
});

test('nothing is invented when the sentence says nothing', () => {
  const read = readStory('بطني بتوجعني');
  assert.equal(read.age, undefined);
  assert.equal(read.duration, undefined);
  assert.equal(read.severity, undefined);
});

test('age bands land on the right side of each boundary', () => {
  assert.equal(bandForAge(1), '0-1');
  assert.equal(bandForAge(2), '2-11');
  assert.equal(bandForAge(11), '2-11');
  assert.equal(bandForAge(12), '12-17');
  assert.equal(bandForAge(18), '18-64');
  assert.equal(bandForAge(64), '18-64');
  assert.equal(bandForAge(65), '65+');
});
