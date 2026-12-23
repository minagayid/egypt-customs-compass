// A swelling around the tooth itself, with pain or an abscess word, came back routine. The face
// rule (dental-swelling-face) deliberately does not cover it: the face is not involved, so that
// rule's phrases do not match, and the older dental rules need an abscess word, a fever or an
// airway sign.
//
// Routine is the wrong answer here. A periapical abscess that hurts needs a dentist, and routine
// tells a reader there is no hurry. `dental-swelling-local` is urgent, and it needs both halves on
// purpose: a gum swelling with no pain and no abscess word is a periodontal complaint or a bump,
// and a bump alone is not a reason to send somebody to a dentist today.
//
// The level is our judgement, not a guideline's, and the rule says so in its own comment.
import test from 'node:test';
import assert from 'node:assert/strict';

import { screen } from '../functions/api/homz/redflags.mjs';

const level = (text, options) => screen(text, options).level;
const ids = (text) => screen(text).matches.map((m) => m.id);

test('the rule is in the table, at urgent, and needs both halves', () => {
  const rule = screen('ورم حوالين الضرس وبيوجعني').matches.find((m) => m.id === 'dental-swelling-local');
  assert.ok(rule, 'the rule did not match a gum swelling with pain');
  assert.equal(rule.level, 'urgent');
  assert.match(rule.en, /around the tooth or in the gum/);
  assert.match(rule.ar, /حوالين الضرس أو في اللثة/);
});

test('Arabic: a local swelling with pain or an abscess word is urgent', () => {
  const positives = [
    'ورم حوالين الضرس وبيوجعني',
    'اللثة وارمة عند الضرس وبتوجعني',
    'ورم فوق الضرس وفيه ألم',
    'لثتي وارمة وفيها وجع',
    'ورم في اللثة والضرس بيوجعني',
    'ورم تحت الضرس ووجع شديد',
    'ورم جنب الضرس ومؤلم',
    'ورم في اللثة وفي خراج',
    'خراج في اللثة وورم حواليه',
    'ورم حوالين سني وبوجع',
    'تورم في اللثة عند الضرس ووجعاني',
  ];
  for (const text of positives) {
    assert.equal(level(text), 'urgent', text + ' came back ' + level(text));
  }
});

test('English: a local swelling with pain or an abscess word is urgent', () => {
  const positives = [
    'swelling around the tooth and it hurts',
    'my gum is swollen and painful',
    'swollen gum around a tooth, throbbing',
    'swelling over the tooth, hurts when i bite',
    'swelling beside the tooth with pain',
    'gum swelling with an abscess',
    'swelling above the tooth and it aches',
    'swelling next to my tooth, tender',
    'swelling around my tooth, painful to touch',
    'a lump on my gum that hurts',
    'my gums are swollen and sore',
  ];
  for (const text of positives) {
    assert.equal(level(text), 'urgent', text + ' came back ' + level(text));
  }
});

test('Arabic: a swelling with no pain and no abscess word is not this rule', () => {
  const negatives = [
    'ورم في اللثة بس والضرس مش بيوجعني',
    'اللثة وارمة بس مش بتوجعني',
    'لثتي وارمة من التفريش',
    'عندي حبة في اللثة من غير وجع',
    'عندي ورم في اللثة بدون ألم',
    'الغدة في رقبتي وارمة',
    'شفايفي وارمة',
    'خدي وارم من الخبطة',
    'ضرسي بيوجعني من غير ورم',
    'سني فيه حشو من زمان ومش بيوجعني',
    'سني فيه حشو قديم',
    'ضرسي حساس للبرد',
  ];
  for (const text of negatives) {
    assert.equal(level(text), 'routine', text + ' came back ' + level(text));
  }
});

test('English: a swelling with no pain and no abscess word is not this rule', () => {
  const negatives = [
    'my gum is swollen but it does not hurt',
    'swollen gum, no pain',
    'swelling around the tooth, no pain at all',
    'a bump on my gum',
    'my gum is swollen after brushing',
    'my gland is swollen',
    'my lip is swollen',
    'a bump on my lip',
    'my cheek is swollen from a blow',
    'my tooth hurts, no swelling',
    'my tooth is sensitive to cold',
    'i have an old filling',
  ];
  for (const text of negatives) {
    assert.equal(level(text), 'routine', text + ' came back ' + level(text));
  }
});

test('the emergencies still outrank the local rule', () => {
  assert.equal(level('ورم في اللثة وسخونية'), 'emergency');
  assert.equal(level('swelling around the tooth and a fever'), 'emergency');
  assert.equal(level('ورم في اللثة ومش قادر أتنفس'), 'emergency');
  assert.equal(level('ورم في وشي وسخونية'), 'emergency');
  assert.equal(level('خراج في الضرس وورم في وشي'), 'emergency');
});

test('a negation in front of the pain does not fire the rule', () => {
  assert.equal(level('ورم في اللثة بس مفيش وجع'), 'routine');
  assert.equal(level('swelling around the tooth but no pain'), 'routine');
  assert.ok(!ids('ورم في اللثة بس مفيش وجع').includes('dental-swelling-local'));
});

test('the misspelled local-swelling sentence: what it actually does, written down', () => {
  // "ووري حواليه" is a misspelling of ورم, and no swelling phrase matches it, so this rule cannot
  // fire on it. The honest record is routine, with the reason beside it, rather than a phrase
  // invented to make the sentence come out the way we would like. If that typo is worth catching,
  // it is a spelling variant in the table and a decision of its own.
  const text = 'حشو في الضرس الشمال تحت، ووري حواليه من امبارح بالليل ومش قادر افتح بقي';
  assert.ok(!ids(text).includes('dental-swelling-local'));
  assert.ok(!ids(text).includes('dental-airway'), 'the airway rule needs a recognised swelling word too');
  // The typo still does not make this a swelling rule. What makes the sentence urgent is the last
  // clause, «مش قادر افتح بقي»: trismus, and its own rule now. The answer moved from routine to
  // urgent because a phrase was added on purpose, not because the typo started matching.
  assert.equal(level(text), 'urgent');
  assert.ok(ids(text).includes('trismus'));
});
