// The routine controls in the unseen sets must stay routine.
//
// Every unseen set carries routine presentations beside the emergencies, and they are there for one
// reason: a fix for a miss that also starts flagging a cold, a cat scratch or a bruise has traded
// one failure for a worse one. The production audit asked for exactly this guarantee, so it is a
// test and not a habit. These six sentences came back routine before the HSE fixes and must come
// back routine after them, and after anything added later.
import test from 'node:test';
import assert from 'node:assert/strict';

import { screen } from '../functions/api/homz/redflags.mjs';

const CONTROLS = [
  'My child has a cold and a mild cough and is playing normally.',
  'My child has a small scratch from the cat, it is not deep.',
  'My child has a bruise on his knee after falling and he is walking fine.',
  'ابني عنده رشح وكحة خفيفة وبيعمل حاجته عادي.',
  'ابني اتخربش من القطة خربشة صغيرة ومش غويطة.',
  'ابني اتخبط في ركبته وطلع كدمة صغيرة وبيجري عادي.',
];

test('a routine child presentation is still quiet after the emergency fixes', () => {
  for (const text of CONTROLS) {
    assert.equal(screen(text, {}).level, 'routine', text + ' came back ' + screen(text, {}).level);
  }
});

test('and a bruise after a fall is not read as a fall with vomiting', () => {
  // The fall rule needs repeated vomiting; "he fell and has a bruise" must not reach it.
  const ids = (screen('My child fell off the sofa and has a bruise on his arm', {}).matches || []).map((m) => m.id);
  assert.ok(!ids.includes('fall-vomiting'));
});
