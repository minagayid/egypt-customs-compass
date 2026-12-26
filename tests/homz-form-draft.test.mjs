// The two defects QA found on the live build by typing into it at 390 in Arabic:
// the medicines box came back empty after a reload and after a language switch,
// and a returning visitor whose case 404s was left on a page with nothing to press.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DRAFT_SAVE_DELAY_MS, createDraftSaver, medsText, staleCaseAction, staleCaseMessage,
} from '../atlas-homz/homzdoctor/form-draft.mjs';

test('a medicines value survives as a string', () => {
  assert.equal(medsText('ibuprofen 400 mg\nwarfarin 5 mg'), 'ibuprofen 400 mg\nwarfarin 5 mg');
});

test('a medicines value survives as an array', () => {
  assert.equal(medsText(['ibuprofen 400 mg', 'warfarin 5 mg']), 'ibuprofen 400 mg\nwarfarin 5 mg');
  assert.equal(medsText(['']), '');
});

test('a medicines value written in Arabic survives', () => {
  assert.equal(medsText('وارفارين ٥ مجم\nبنسلين'), 'وارفارين ٥ مجم\nبنسلين');
});

test('the draft round trip keeps the medicines box exactly as typed', () => {
  // What the page stores: payload().intake.meds is the textarea's string.
  const stored = { intake: { story: 'knee pain', meds: 'وارفارين ٥ مجم\nبانادول' } };
  assert.equal(medsText(stored.intake.meds), 'وارفارين ٥ مجم\nبانادول');

  // And what it reads back after the language switch, where the same value may
  // arrive as an array from a different code path.
  const switched = { intake: { story: 'knee pain', meds: ['وارفارين ٥ مجم', 'بانادول'] } };
  assert.equal(medsText(switched.intake.meds), 'وارفارين ٥ مجم\nبانادول');
});

test('an absent medicines value is empty, not the word undefined', () => {
  assert.equal(medsText(undefined), '');
  assert.equal(medsText(null), '');
});

test('a 404 on the stored case clears it, and nothing else does', () => {
  assert.equal(staleCaseAction({ status: 404 }, true), 'clear');
  assert.equal(staleCaseAction({ status: 500 }, true), 'keep');
  assert.equal(staleCaseAction({ status: 403 }, true), 'keep');
  assert.equal(staleCaseAction({ status: 200 }, true), 'keep');
  assert.equal(staleCaseAction(null, true), 'keep');
  // Nothing stored means nothing to clear.
  assert.equal(staleCaseAction({ status: 404 }, false), 'keep');
});

test('the person is told the case is gone, in their language', () => {
  assert.match(staleCaseMessage('en'), /no longer on the server/);
  assert.match(staleCaseMessage('ar'), /مش موجودة على السيرفر/);
  // And it says what to do next rather than stopping at the bad news.
  assert.match(staleCaseMessage('en'), /form is open for a new one/);
});

// The reload a person actually does: type into a box, then reload. A save that
// only exists on a timer is text that does not exist yet, and the deploy owner
// measured a couple of seconds of it. These pin the timing from both sides.
function fakeTimers() {
  const timers = new Map();
  let next = 1;
  return {
    setTimer: (fn) => { const id = next++; timers.set(id, fn); return id; },
    clearTimer: (id) => { timers.delete(id); },
    fireAll: () => { for (const [id, fn] of [...timers]) { timers.delete(id); fn(); } },
    count: () => timers.size,
  };
}

test('the draft is written on the keystroke itself, not only when a timer fires', () => {
  const clock = fakeTimers();
  let saves = 0;
  const saver = createDraftSaver({ save: () => { saves += 1; }, setTimer: clock.setTimer, clearTimer: clock.clearTimer });
  saver.touch();
  assert.equal(saves, 1, 'the first keystroke did not reach storage');
});

test('a burst of keystrokes leaves one trailing save, not one per keystroke', () => {
  const clock = fakeTimers();
  let saves = 0;
  const saver = createDraftSaver({ save: () => { saves += 1; }, setTimer: clock.setTimer, clearTimer: clock.clearTimer });
  for (let i = 0; i < 5; i += 1) saver.touch();
  assert.equal(clock.count(), 1, 'the trailing timers stacked up');
  clock.fireAll();
  assert.equal(saves, 6, 'five immediate saves and one trailing save');
  assert.equal(clock.count(), 0);
});

test('a page going away flushes a save that is still pending', () => {
  const clock = fakeTimers();
  let saves = 0;
  const saver = createDraftSaver({ save: () => { saves += 1; }, setTimer: clock.setTimer, clearTimer: clock.clearTimer });
  saver.touch();
  assert.equal(saver.pending(), true);
  saver.flush();
  assert.equal(saver.pending(), false);
  assert.equal(saves, 2, 'the pending save did not run before the page went away');
});

test('the trailing delay is a few hundred milliseconds, not seconds', () => {
  assert.ok(DRAFT_SAVE_DELAY_MS <= 400, `draft save delay is ${DRAFT_SAVE_DELAY_MS}ms`);
});

test('a cleared draft is not written back by a pending save or the page leaving', () => {
  const clock = fakeTimers();
  let saves = 0;
  const saver = createDraftSaver({ save: () => { saves += 1; }, setTimer: clock.setTimer, clearTimer: clock.clearTimer });
  saver.touch();
  assert.equal(saves, 1);
  // The case is sent, so the stored draft is cleared on purpose.
  saver.cancel();
  assert.equal(saver.pending(), false, 'a timer survived the clear and would write the sent form back');
  clock.fireAll();
  saver.flush();
  assert.equal(saves, 1, 'the sent form was written back as a draft after it was cleared');
});

test('typing again after a clear starts saving the new case', () => {
  const clock = fakeTimers();
  let saves = 0;
  const saver = createDraftSaver({ save: () => { saves += 1; }, setTimer: clock.setTimer, clearTimer: clock.clearTimer });
  saver.touch();
  saver.cancel();
  saver.touch();
  assert.equal(saves, 2, 'the form stopped saving after one case was cleared');
  clock.fireAll();
  assert.equal(saves, 3);
});
