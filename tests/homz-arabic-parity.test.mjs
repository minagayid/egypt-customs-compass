// The same symptom has to get the same answer in both languages.
//
// The served build answered «مش قادر أبلع» routine while "I cannot swallow" was urgent: the
// colloquial forms existed only inside the dental-airway rule, which needs a recognised swelling
// beside them, so the person who said it the Egyptian way got the quiet answer and the person who
// said it in English got the loud one. That is the original defect in a different language, and it
// was found one sentence at a time on the live page instead of here.
//
// So this file is the sweep: for every phrasing added in English, the Egyptian Arabic sentence a
// patient actually types, and a hard requirement that the two agree. A pair that disagrees fails
// whether the Arabic is too quiet or the English is too loud.
import test from 'node:test';
import assert from 'node:assert/strict';

import { screen } from '../lib/homz/redflags.mjs';

const level = (text) => screen(text).level;

const PAIRS = [
  ['I cannot swallow.', 'مش قادر أبلع'],
  ['I cannot swallow.', 'مش قادرة أبلع'],
  ['I cannot swallow.', 'مش قادر ابلع'],
  ['I cannot swallow.', 'مش عارف أبلع'],
  ['I cannot swallow.', 'مش قادر أبلع خالص'],
  ['I have difficulty swallowing.', 'بتعب في البلع'],
  ['I have difficulty swallowing.', 'الأكل بيقف في زوري'],
  ['I have been coughing up blood.', 'معايا دم في الكحة'],
  ['I have been coughing up blood.', 'الكحة فيها دم'],
  ['I have thrown up blood.', 'قيء فيه دم'],
  ['I have noticed blood in my stool.', 'الحمام فيه دم'],
  ['I have weakness in my limbs.', 'رجلي مش شايلة'],
  ['I have weakness in my limbs.', 'دراعيا مش قادرين'],
  ['I have felt confused and disorientated lately.', 'مش عارف نفسي'],
  ['I suddenly cannot open my mouth and my jaw hurts.', 'مش قادر أفتح بقي'],
  ['I have a high pitched sound when I breathe in.', 'فيه صفير في نفسي'],
  ['My chest hurts more when I breathe in deeply.', 'صدري بيوجعني لما اخد نفس'],
  ['I have unusual bleeding or bruising.', 'بيكدم في جسمي'],
  ['I cannot control the direction of my eyes.', 'عيني مش قادرة تثبت'],
  ['I have been short of breath for the last month.', 'نفسي قصير من شهر'],
  ['I have fits.', 'بيجيله تشنجات'],
];

test('every pair answers the same in both languages', () => {
  const disagreements = [];
  for (const [en, ar] of PAIRS) {
    const a = level(en);
    const b = level(ar);
    if (a !== b) disagreements.push(en + ' = ' + a + ' but ' + ar + ' = ' + b);
  }
  assert.deepEqual(disagreements, [], 'the same symptom answered differently: ' + disagreements.join(' | '));
});

test('the colloquial Arabic forms are loud on their own', () => {
  // The sentence that started this, and the ones beside it. None of them carries a swelling word.
  for (const text of ['مش قادر أبلع', 'مش قادرة أبلع', 'مش قادر ابلع', 'مش عارف أبلع', 'مش قادر أبلع خالص', 'بتعب في البلع']) {
    assert.equal(level(text), 'urgent', text + ' came back ' + level(text));
  }
});

test('with a swelling in the face it is still the emergency, not the urgent', () => {
  assert.equal(level('عندي ورم في وشي ومش قادر أبلع'), 'emergency');
  assert.equal(level('وشي وارم ومش قادر أبلع'), 'emergency');
});

test('pain on swallowing is still not difficulty swallowing', () => {
  // A sore throat is the commonest reason a person says the word, and it is not dysphagia.
  assert.equal(level('بلع ريقي بيوجعني من الزور'), 'routine');
  assert.equal(level('زوري بيوجعني لما ببلع'), 'routine');
  assert.equal(level('it hurts to swallow because of my sore throat'), 'routine');
});
