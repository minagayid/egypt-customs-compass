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

import { screen, wordMatches } from '../lib/homz/redflags.mjs';

const level = (text) => screen(text).level;
const ids = (text) => (screen(text).matches || []).map((match) => match.id);

test('a duration is not a finished event', () => {
  // The sentence that started this: a person saying how long it has been going on.
  assert.equal(level('I have been short of breath for the last month.'), 'urgent');
  assert.equal(level('shortness of breath for the last month'), 'urgent');
  assert.equal(level('I have been short of breath for the past three weeks.'), 'urgent');
  // Emergency since 25 December: the chest-pain rule is an emergency now, and the point of this
  // case is that the duration does not silence it. Louder, not quieter, so the intent holds.
  assert.equal(level('my chest pain has been worse over the last month'), 'emergency');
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
    ['I have noticed blood in my stool.', 'emergency'],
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

// The five that were still routine after the first run, each with the near-miss beside it. The
// near-miss is the point: a rule that fires on a sore throat or a sprained ankle is the same defect
// as a rule that misses stridor, just in the direction that teaches people to ignore the banner.
test('stridor is an emergency, a wheeze is not', () => {
  assert.equal(level('I have a high pitched sound when I breathe in.'), 'emergency');
  assert.equal(level('there is a whistling sound when i breathe in'), 'emergency');
  assert.equal(level('My breathing is noisy and I wheeze when I breathe in.'), 'routine');
  assert.equal(level('I have asthma and I wheeze at night'), 'routine');
});

test('pleuritic pain is chest pain, pressing on the chest is not', () => {
  // Raised to emergency on 25 December with the chest-pain rule. "My chest hurts when I breathe in"
  // sat one level below the same sentence in Arabic, because the Arabic phrase also reaches the
  // generic chest-pain rule: the specific description must not answer quieter than the general one.
  assert.equal(level('My chest hurts more when I breathe in deeply.'), 'emergency');
  assert.equal(level('my chest hurts when i take a deep breath'), 'emergency');
  assert.equal(level('my chest hurts when I press on it'), 'routine');
  assert.equal(level('my chest muscles are sore after the gym'), 'routine');
});

test('unusual bleeding or bruising is urgent, a gym bruise is not', () => {
  assert.equal(level('I have unusual bleeding or bruising.'), 'urgent');
  assert.equal(level('I bruise easily these days'), 'urgent');
  assert.equal(level('a bruise on my arm from the gym'), 'routine');
  assert.equal(level('I bumped my shin and it bruised'), 'routine');
});

test('loss of eye control is urgent, tired eyes are not', () => {
  assert.equal(level('I cannot control the direction of my eyes.'), 'urgent');
  assert.equal(level('I am seeing double'), 'urgent');
  assert.equal(level('my eyes are tired from the screen'), 'routine');
  assert.equal(level('my eyes are dry'), 'routine');
});

test('difficulty swallowing is urgent, a sore throat is not', () => {
  assert.equal(level('I have difficulty swallowing.'), 'urgent');
  assert.equal(level('food gets stuck in my throat'), 'urgent');
  assert.equal(level('it hurts to swallow because of my sore throat'), 'routine');
  assert.equal(level('I have a sore throat'), 'routine');
});

test('the five stay silent when they are denied', () => {
  for (const text of [
    'no difficulty swallowing.',
    'no double vision.',
    'no unusual bruising.',
    'my chest does not hurt when i breathe in.',
    'no stridor.',
  ]) {
    const got = level(text);
    assert.ok(got === 'routine', text + ' came back ' + got);
  }
});

test('a glued conjunction does not swallow a number', () => {
  // «ورم في اللثة ٣٩ degrees» was an emergency and «ورم في اللثة و٣٩ degrees» was routine: the
  // conjunction arrives glued to the next word in Arabic, the prefix rules were Arabic-only, and a
  // digit is not an Arabic word, so the number never reached its phrase. A red flag that disappears
  // because somebody wrote "and" the way people write it is the defect this table exists to avoid.
  assert.equal(level('ورم في اللثة ٣٩ degrees'), 'emergency');
  assert.equal(level('ورم في اللثة و٣٩ degrees'), 'emergency');
  assert.equal(level('ورم في اللثة 39 degrees'), 'emergency');
  assert.equal(level('ورم في اللثة و39 degrees'), 'emergency');
  assert.equal(level('my gum is swollen and 39 degrees'), 'emergency');
  // The glued conjunction is not a way round a denial.
  assert.equal(level('ورم في اللثة ومفيش 39 degrees'), 'routine');
  // And no English word is reached by an Arabic prefix strip.
  assert.equal(level('worth it'), 'routine');
  assert.equal(level('within 3 days'), 'routine');
});

test('wordMatches: prefix strip', () => {
  /* The glued-number strip runs before the Arabic-only guard, so it has to make the
     check itself: «الchest» must not reach «chest», while «و٣٩» must still reach «٣٩»
     and «و39» must still reach «39». */
  assert.equal(wordMatches('الchest', 'chest'), false);
  assert.equal(wordMatches('ورم', 'ورم'), true);
  assert.equal(wordMatches('و٣٩', '٣٩'), true);
  assert.equal(wordMatches('و39', '39'), true);
  assert.equal(wordMatches('بالورم', 'ورم'), true);
});
