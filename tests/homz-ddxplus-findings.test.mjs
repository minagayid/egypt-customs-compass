// What a synthetic corpus found, held in place.
//
// 1000 synthetic patient records from DDXPlus went through the screen. Two classes of finding came
// back, and both were invisible to the hand-written fixtures because nobody had written the sentence:
//
//   1. A duration was being read as a finished event. "I have been short of breath for the last
//      month" answered routine, silently, and 30 of the 1000 records hid a loud symptom the same way.
//   2. Whole phrasings were missing: "difficulty breathing", coughing up blood, blood in the stool,
//      weakness in the limbs, confusion, and a mouth that will not open without a swelling word.
//
// Every case below is a pair. The loud direction is the one that matters — a missed alarm — and the
// quiet direction is there so the fix cannot be "flag more": a resolved episode and a denial both
// still have to come back routine, or the banner becomes noise and the noise is what people learn to
// ignore.
import test from 'node:test';
import assert from 'node:assert/strict';

import { screen } from '../lib/homz/redflags.mjs';

const level = (text) => screen(text).level;
const ids = (text) => (screen(text).matches || []).map((match) => match.id);

test('a duration is not a finished event', () => {
  // The sentence that started this: a person saying how long it has been going on.
  assert.equal(level('I have been short of breath for the last month.'), 'urgent');
  assert.equal(level('shortness of breath for the last month'), 'urgent');
  assert.equal(level('I have been short of breath for the past three weeks.'), 'urgent');
  assert.equal(level('my chest pain has been worse over the last month'), 'urgent');
  assert.equal(level('I have had a cough for weeks and I am short of breath'), 'urgent');
});

test('a resolved episode still does not reach the band', () => {
  assert.equal(level('I had the tooth out last year and it bled for a day.'), 'routine');
  assert.equal(level('الضرس اتخلع من زمان وخدي كان وارم'), 'routine');
  assert.equal(level('من سنة خلعت ضرس وكان الدم مش بيوقف يومها'), 'routine');
  assert.equal(level('when i was a child i passed out once'), 'routine');
});

test('a recent window is a duration too, not a resolved event', () => {
  // "within the last month" was the phrase that silenced a whole record: the surgery note at the end
  // of the clause took the breathlessness at the front of it with it.
  assert.equal(level('shortness of breath, I have had surgery within the last month.'), 'urgent');
  assert.equal(level('I have been coughing up blood, and it started in the last month.'), 'urgent');
});

test('a denial still wins over a duration', () => {
  assert.equal(level('no chest pain for the last month.'), 'routine');
  assert.equal(level('no shortness of breath for the last month.'), 'routine');
  assert.equal(level('مفيش ضيق نفس من شهر'), 'routine');
});

test('breathlessness said the way people say it', () => {
  for (const text of [
    'I have difficulty breathing.',
    'I have difficulty in breathing.',
    'It is difficult to breathe.',
    'I have trouble breathing at night.',
    'I get out of breath walking to the shop.',
    'I have breathlessness.',
    'عندي صعوبة في التنفس',
  ]) {
    assert.equal(level(text), 'urgent', text + ' came back ' + level(text));
  }
});

test('blood, weakness, confusion and a locked jaw are not routine', () => {
  const cases = [
    ['I have been coughing up blood.', 'urgent'],
    ['I coughed up blood this morning.', 'urgent'],
    ['I have thrown up blood.', 'emergency'],
    ['I vomited something that looks like coffee grounds.', 'emergency'],
    ['I have noticed blood in my stool.', 'urgent'],
    ['I have weakness in my limbs.', 'urgent'],
    ['I have felt confused and disorientated lately.', 'urgent'],
    ['I suddenly cannot open my mouth and my jaw hurts.', 'urgent'],
    ['بكح دم من امبارح', 'urgent'],
    ['برجع دم', 'emergency'],
    ['دم في البراز', 'emergency'],
  ];
  for (const [text, want] of cases) {
    assert.equal(level(text), want, text + ' came back ' + level(text));
  }
});

test('the same phrasings denied are still routine', () => {
  for (const text of [
    'no blood in my stool.',
    'I am not confused.',
    'I have no weakness in my limbs.',
    'no difficulty breathing.',
    'I do not have trouble opening my mouth.',
  ]) {
    const got = level(text);
    assert.ok(got === 'routine', text + ' came back ' + got);
  }
});

test('a seizure is a seizure in the plural too', () => {
  // "I have fits." answered routine while "I had a fit." was an emergency: the table had the
  // singular only, and a plural is not a different disease.
  assert.equal(level('I have fits.'), 'emergency');
  assert.equal(level('I had a fit.'), 'emergency');
  assert.equal(level('she has convulsions'), 'emergency');
});

test('a coughing fit is not a seizure', () => {
  // Adding "fits" to the seizure rule made "I have intense coughing fits" an emergency, which is
  // exactly the noise that teaches a reader to ignore the banner. The plural is matched only in the
  // forms that mean a seizure.
  assert.equal(level('I have intense coughing fits.'), 'routine');
  assert.equal(level('my coughing fits are worse at night'), 'routine');
  assert.equal(level('I have fits.'), 'emergency');
});

test('a knock on the cheek is still not confusion', () => {
  // «الخبطه» (a blow) reached the confusion rule through the Arabic prefix rule, which read the
  // leading ل of «لخبطه» as a prefix. The term is gone; the sentence must stay routine.
  assert.equal(level('خدي وارم من الخبطة'), 'routine');
  assert.equal(level('my cheek is swollen from a blow'), 'routine');
});
