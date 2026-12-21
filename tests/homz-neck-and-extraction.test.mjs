// Two gaps reproduced on the live build.
//
// 1. Swelling that moves from the jaw into the neck was silent, while a face swelling with an
//    airway word fired. Neck descent with a fever is the presentation that kills people, and the
//    airway rules carried the face and not the descent.
// 2. «ضرسي اتخلع» did not fire while «سنّة اتخلعت من مكانها» did. Same sentence shape, different
//    noun: the avulsion rule listed the سن forms and not the ضرس ones.
//
// Both are table coverage, both are fixed in the escalating direction only, and the negatives are
// the half that decides whether the additions are safe: a gland, a lip, a blow, a gum swelling on
// its own, and the face-only case that this change must leave exactly where it was.
import test from 'node:test';
import assert from 'node:assert/strict';

import { screen } from '../functions/api/homz/redflags.mjs';

const level = (text) => screen(text).level;
const ids = (text) => screen(text).matches.map((m) => m.id);

test('the three sentences that were silent are emergencies', () => {
  assert.equal(level('تورم في رقبتي وفكي مع حرارة'), 'emergency');
  assert.equal(level('تورم بينزل من فكي لرقبتي مع سخونية'), 'emergency');
  assert.equal(level('swelling from my jaw to my neck and I have a fever'), 'emergency');
});

test('the descent from the jaw into the neck is the emergency, with or without a fever', () => {
  // The rule that already treated "swelling down my neck" as an emergency did not know the Arabic
  // ways of saying the same thing, or the English "from my jaw to my neck".
  assert.equal(level('تورم بينزل من فكي لرقبتي'), 'emergency');
  assert.equal(level('ورم بينزل من فكي لرقبتي'), 'emergency');
  assert.equal(level('فكي ورقبتي وارمين'), 'emergency');
  assert.equal(level('swelling from my jaw to my neck'), 'emergency');
  assert.equal(level('swelling in my neck and jaw'), 'emergency');
  assert.ok(ids('تورم بينزل من فكي لرقبتي').includes('dental-swelling-spreading'));
});

test('neck descent with an airway word is an emergency too', () => {
  assert.equal(level('تورم في رقبتي وفكي ومش قادر أتنفس'), 'emergency');
  assert.equal(level('swelling from my jaw to my neck and i cannot swallow'), 'emergency');
  assert.ok(ids('swelling from my jaw to my neck and i cannot swallow').includes('dental-airway'));
});

test('a gland, a lip, a blow, a gum swelling and a face on its own are not this change', () => {
  assert.equal(level('الغدة في رقبتي وارمة'), 'routine');
  assert.equal(level('my gland is swollen'), 'routine');
  assert.equal(level('شفايفي وارمة'), 'routine');
  assert.equal(level('my lip is swollen'), 'routine');
  assert.equal(level('خدي وارم من الخبطة'), 'routine');
  assert.equal(level('my cheek is swollen from a blow'), 'routine');
  assert.equal(level('لثتي وارمة'), 'routine');
  assert.equal(level('my neck is stiff'), 'routine');
  // The face on its own keeps the level it had: this change adds the neck, it does not promote the
  // face. The dental rules must not be what answers it.
  assert.ok(!ids('تورم في وشي').some((id) => id.startsWith('dental-')));
});

test('a tooth that came out is an emergency whichever word is used for the tooth', () => {
  assert.equal(level('ضرسي اتخلع'), 'emergency');
  assert.equal(level('ضرس اتخلع'), 'emergency');
  assert.equal(level('ضرسي طلع من مكانه'), 'emergency');
  assert.equal(level('سنّة اتخلعت من مكانها'), 'emergency');
  assert.ok(ids('ضرسي اتخلع').includes('dental-avulsion'));
  // and it is the avulsion rule answering, not the bleeding rule, which needs a bleed
  assert.ok(!ids('ضرسي اتخلع').includes('dental-bleeding'));
});

test('an extraction with a bleed that will not stop is still the bleeding emergency', () => {
  assert.equal(level('ضرسي اتخلع والدم مش بيوقف'), 'emergency');
  assert.equal(level('خلعت ضرسي والدم مش بيوقف'), 'emergency');
  assert.ok(ids('ضرسي اتخلع والدم مش بيوقف').includes('dental-bleeding'));
});

test('a toothache, a filling and a routine extraction sentence stay where they were', () => {
  assert.equal(level('ضرسي بيوجعني'), 'routine');
  assert.equal(level('عندي حشو قديم'), 'routine');
  assert.equal(level('my tooth hurts'), 'routine');
});
