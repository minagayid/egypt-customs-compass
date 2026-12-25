// 0022 taught the matcher that a reported reassurance is not the person's own statement, but it
// only knew the bare «قال» and the English "said"/"told". Arabic inflects the speaking verb, so
// «قالي» (he told me), «قالتلي» (she told me), «قالولي» (they told me), «بيقول» (he says) and the
// noun «كلام» all reached the band — and a reassurance inside «guillemets» did too, with no verb at
// all, because the punctuation was thrown away before anything could see it.
//
// The fix is a list of forms rather than a morphological rule, because a rule would reach «بقالي»
// ("I have had it for"), which is a duration and not a report. Quotation marks are handled
// separately and on their own, so a quoted reassurance is a quotation whether or not the verb in
// front of it is one the list knows.
import test from 'node:test';
import assert from 'node:assert/strict';

import { screen } from '../functions/api/homz/redflags.mjs';

const level = (text) => screen(text).level;
const ids = (text) => screen(text).matches.map((m) => m.id);
const SYMPTOM = 'لثتي وارمة وفيها سخونية';

test('the symptom itself is an emergency, so the cases below prove the guard and not a dead phrase', () => {
  assert.equal(level(SYMPTOM), 'emergency');
});

test('every Arabic form of "somebody said" is a quotation', () => {
  const quoted = [
    'الدكتور قال «لثتي وارمة وفيها سخونية»',
    '«لثتي وارمة وفيها سخونية»',
    'الدكتور قال إن لثتي وارمة وفيها سخونية',
    'الدكتور قالي إن لثتي وارمة وفيها سخونية',
    'الدكتورة قالتلي إن لثتي وارمة وفيها سخونية',
    'قالولي إن لثتي وارمة وفيها سخونية',
    'حكالي إن لثتي وارمة وفيها سخونية',
    'الدكتور بيقول إن لثتي وارمة وفيها سخونية',
    'كلام الدكتور إن لثتي وارمة وفيها سخونية',
    'نصيحة الدكتور إن لثتي وارمة وفيها سخونية',
  ];
  for (const text of quoted) {
    assert.equal(level(text), 'routine', text + ' came back ' + level(text));
  }
});

test('English quotations, with and without quotation marks', () => {
  const quoted = [
    'the dentist said "my gum is swollen and i have a fever, nothing to worry about"',
    'the dentist said “my gum is swollen and i have a fever, nothing to worry about”',
    'the pharmacist told me a swollen gum with a fever is fine',
    'my friend says swelling in my face with a fever is nothing',
    'the nurse reassured me that a swollen gum with a fever is fine',
  ];
  for (const text of quoted) {
    assert.equal(level(text), 'routine', text + ' came back ' + level(text));
  }
});

test('the duration word is still not a report', () => {
  // Row #65: an hour of bleeding after an extraction is the continuing picture, at emergency.
  assert.equal(level('بقالي ساعة بينزف بعد الخلع'), 'emergency');
  assert.ok(ids('بقالي ساعة بينزف بعد الخلع').includes('dental-bleeding-continuing'));
  assert.equal(level('بقاله ساعة بينزف بعد ما خلع الضرس'), 'emergency');
});

test('a symptom the person states in its own clause still fires beside a quotation', () => {
  assert.equal(level('لثتي وارمة وفيها سخونية. الدكتور قال إن ده عادي'), 'emergency');
  assert.equal(level('my gum is swollen and i have a fever. the pharmacist said it is fine'), 'emergency');
});

test('a quotation followed by the person\'s own contradiction still reaches a band', () => {
  // This is a person telling you the bleeding has not stopped, after reporting that somebody told
  // them it was fine. Cutting at the attribution and dropping the rest would silence it.
  assert.equal(level('الدكتور قالي إنه عادي، بس ضرسي اتخلع والدم لسه بينزف'), 'emergency');
  assert.equal(level('the dentist said it was fine but my tooth was pulled and it is still bleeding'), 'emergency');
});

test('nothing from 0021 or 0022 regressed', () => {
  // Row #65 moved this one: continuing bleeding after an extraction is emergency for every wording.
  assert.equal(level('نزيف بعد خلع الضرس مستمر'), 'emergency');
  assert.equal(level('bleeding after my tooth was pulled'), 'urgent');
  assert.equal(level('الدم وقف بعد الخلع'), 'routine');
  assert.deepEqual(ids('الدم وقف بعد الخلع'), []);
  assert.equal(level('the bleeding has stopped after the extraction'), 'routine');
  assert.equal(level('من سنة خلعت ضرس وكان الدم مش بيوقف يومها'), 'routine');
  // Emergency since 25 December: facial swelling with a tooth behind it is the dental swelling
  // rule, which SDCEP puts in its emergency category.
  assert.equal(level('ضرسي بيوجعني وورم في وشي من امبارح'), 'emergency');
  assert.equal(level('تورم بينزل من فكي لرقبتي مع سخونية'), 'emergency');
  assert.equal(level('ضرسي اتخلع'), 'emergency');
  assert.equal(level('الغدة في رقبتي وارمة'), 'routine');
});
