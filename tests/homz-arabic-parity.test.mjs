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
const ids = (text) => (screen(text).matches || []).map((match) => match.id);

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
  // The face, in both languages. A plain swelling is the dental rule at urgent, and it reaches the
  // adrenaline rule only when an allergy comes with it.
  ['my face is swollen', 'وشي وارم'],
  ['swollen tongue', 'لساني وارم'],
  ['throat closing', 'زوري بيتقفل'],
  ['my lip is swollen', 'شفايفي وارمة'],
  ['my lip is swollen and I have an allergy', 'شفايفي وارمة ومعايا حساسية'],
  ['شفايفي وارمة من الخبطة', 'I knocked my lip and it is swollen'],
  ['my tongue is swollen', 'لساني وارم'],
  ['swollen lips with an allergy', 'شفايفي وارمة مع حساسية'],
  ['my face is swollen after eating', 'وشي وارم بعد أكل'],
  ['face swelling with an allergy', 'وشي وارم مع حساسية'],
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

test('a plain facial swelling is the dental answer in both languages, not the adrenaline one', () => {
  // The rule that carries an adrenaline instruction fired on «وشي وارم» while "my face is swollen"
  // was routine: the two languages disagreed about the same face, and the loud answer masked the
  // right one. Both are routine alone now, and both reach the adrenaline rule with an allergy.
  assert.equal(level('وشي وارم'), 'routine');
  assert.equal(level('my face is swollen'), 'routine');
  assert.ok(!ids('وشي وارم').includes('anaphylaxis'));
  assert.equal(level('وشي وارم مع حساسية'), 'emergency');
  assert.equal(level('my face is swollen after eating'), 'emergency');
  assert.equal(level('لساني وارم'), 'emergency');
  assert.equal(level('swollen tongue'), 'emergency');
});

test('lips follow the face: urgent alone, emergency with an allergy', () => {
  // "Swollen lips" used to sit inside the adrenaline rule with no allergy anywhere, which is the
  // same defect the face had. Lips are urgent on their own in both languages, and emergency only
  // when an allergy comes with them or the tongue or throat is involved.
  assert.equal(level('شفايفي وارمة'), 'urgent');
  assert.equal(level('my lip is swollen'), 'urgent');
  assert.ok(!ids('شفايفي وارمة').includes('anaphylaxis'));
  assert.equal(level('شفايفي وارمة مع حساسية'), 'emergency');
  assert.equal(level('swollen lips with an allergy'), 'emergency');
});

test('a benign cause takes the lip down, an allergy still outranks it', () => {
  // A banner on a cold sore is a banner people learn to ignore. The swelling phrase still has to be
  // there; the benign cause is what takes it back to routine, and only for the lip rule.
  for (const text of ['I have a swollen lip from a cold sore', 'شفايفي وارمة من الهربس', 'عضيت شفايفي وبقت وارمة',
    'my lip is swollen from a piercing', 'I bit my lip and it is swollen']) {
    assert.equal(level(text), 'routine', text + ' came back ' + level(text));
  }
  // The exception is not a negation by the back door: a sentence naming both still escalates.
  assert.equal(level('swollen lips from a cold sore and an allergy'), 'emergency');
  assert.equal(level('شفايفي وارمة من الهربس ومعايا حساسية'), 'emergency');
  // And it does not reach the face: a swollen face with a tooth behind it is the dental swelling
  // rule, which is an emergency since 25 December (SDCEP: swelling of the face is an emergency).
  assert.equal(level('ضرسي مكسور ووشي وارم من الخبطة'), 'emergency');
  assert.ok(!ids('ضرسي مكسور ووشي وارم من الخبطة').includes('lip-swelling'));
});

test('the plain English forms of an allergy and a knock are not second-class', () => {
  // Both of these came back one level quieter than the same sentence in Arabic. "I have an allergy"
  // is the plainest way to say it, so a group that cannot be reached by it cannot be reached by the
  // next three phrasings either. And the benign list knew «خبطت شفايفي» but not «من الخبطة».
  assert.equal(level('my lip is swollen and I have an allergy'), 'emergency');
  assert.equal(level('شفايفي وارمة ومعايا حساسية'), 'emergency');
  assert.equal(level('my lips are swollen and I have an allergy'), 'emergency');
  assert.equal(level('شفايفي وارمة من الخبطة'), 'routine');
  assert.equal(level('I knocked my lip and it is swollen'), 'routine');
  // The tongue and the throat are emergencies in both languages, in the order each language writes.
  assert.equal(level('my tongue is swollen'), 'emergency');
  assert.equal(level('لساني وارم'), 'emergency');
  assert.equal(level('my throat is closing'), 'emergency');
  assert.equal(level('زوري بيتقفل'), 'emergency');
  // A plain face is still quiet, and an allergy on its own is not a case.
  assert.equal(level('my face is swollen'), 'routine');
  assert.equal(level('I have an allergy to peanuts'), 'routine');
});
