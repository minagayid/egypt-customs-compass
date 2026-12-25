// A person who had a tooth out and cannot stop the bleeding is the reader this page exists to
// catch, and both languages were silent on it: "نزيف بعد خلع الضرس مستمر" and "bleeding after my
// tooth was pulled" came back routine. The emergency rule needs an extraction and an "I cannot
// stop it" phrasing, and the continuing forms people actually type were not in the table.
//
// Three rules now answer, and the level follows what the sentence carries:
//   - bleeding after an extraction, said plainly (paired phrasings) -> urgent
//   - the same bleed said as continuing -> urgent
//   - that bleed with a swelling, a fever or an airway word -> emergency
// The bleed that stopped matches none of them: «الدم وقف» is not a continuing bleed, and the tests
// hold that in both languages.
import test from 'node:test';
import assert from 'node:assert/strict';

import { screen } from '../functions/api/homz/redflags.mjs';

const level = (text) => screen(text).level;
const ids = (text) => screen(text).matches.map((m) => m.id);
const bleeding = (text) => ids(text).filter((id) => id.startsWith('dental-bleeding'));

test('the two sentences QA would least want shown are caught', () => {
  // Row #65: the continuing wording is emergency now, the same as the "will not stop" wording.
  assert.equal(level('نزيف بعد خلع الضرس مستمر'), 'emergency');
  assert.equal(level('bleeding after my tooth was pulled'), 'urgent');
});

test('Arabic: a continuing bleed after an extraction is urgent', () => {
  const positives = [
    'نزيف بعد خلع الضرس مستمر',
    'بعد الخلع بينزف من ساعة',
    'خلعت الضرس والدم لسه بيطلع',
    'الضرس اتخلع والدم مش بيوقف',
    'شلت سني والنزيف مستمر',
    'بعد ما خلعت الضرس الدم مش راضي يوقف',
    'نزيف بعد الخلع',
    'بعد خلع الضرس فيه دم',
  ];
  for (const text of positives) {
    const got = level(text);
    assert.ok(got === 'urgent' || got === 'emergency', text + ' came back ' + got);
    assert.ok(bleeding(text).length > 0, text + ' did not reach a bleeding rule');
  }
});

test('English: a continuing bleed after an extraction is urgent', () => {
  const positives = [
    'bleeding after my tooth was pulled',
    'bleeding after the extraction',
    'it keeps bleeding after the extraction',
    'bleeding a lot after i had my tooth out',
    'the extraction was this morning and it is still bleeding',
    'my tooth came out and the blood has not stopped',
  ];
  for (const text of positives) {
    const got = level(text);
    assert.ok(got === 'urgent' || got === 'emergency', text + ' came back ' + got);
    assert.ok(bleeding(text).length > 0, text + ' did not reach a bleeding rule');
  }
});

test('with a swelling, a fever or an airway word it is an emergency', () => {
  assert.equal(level('نزيف بعد خلع الضرس مستمر مع ورم في وشي'), 'emergency');
  assert.equal(level('نزيف بعد خلع الضرس مستمر مع سخونية'), 'emergency');
  assert.equal(level('نزيف بعد خلع الضرس مستمر ومش قادر أبلع'), 'emergency');
  assert.equal(level('still bleeding after the extraction and i cannot swallow'), 'emergency');
  assert.equal(level('still bleeding after the extraction with a fever'), 'emergency');
});

test('a bleed that has stopped is not a continuing bleed', () => {
  const stopped = [
    'الدم وقف بعد الخلع',
    'النزيف وقف خلاص بعد ما خلعت',
    'بعد الخلع الدم وقف',
    'the bleeding has stopped after the extraction',
    'no more bleeding after the extraction',
    'the bleeding stopped an hour after the extraction',
  ];
  for (const text of stopped) {
    assert.equal(level(text), 'routine', text + ' came back ' + level(text));
    assert.deepEqual(bleeding(text), [], text + ' reached a bleeding rule');
  }
});

test('a little blood on the gauze, a nosebleed and a cut in the mouth are not this', () => {
  const negatives = [
    'شوية دم على القطن في أول ساعة',
    'شوية دم على القطن بعد الخلع',
    'a little blood on the gauze',
    'a little blood on the gauze in the first hour',
    'عندي رعاف',
    'my nose is bleeding',
    'جرح في بقي',
    'a cut in my mouth',
  ];
  for (const text of negatives) {
    assert.equal(level(text), 'routine', text + ' came back ' + level(text));
  }
});

test('the gum-swelling cases are not promoted by the bleeding rules', () => {
  assert.equal(level('لثتي وارمة'), 'routine');
  assert.equal(level('اللثة وارمة وبتوجعني'), 'urgent');
  assert.equal(level('لثتي وارمة وفيها سخونية'), 'emergency');
  assert.deepEqual(bleeding('اللثة وارمة وبتوجعني'), []);
});
