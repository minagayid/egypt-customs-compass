// Two decisions the form makes about stored state, kept out of the page so they
// can be tested: what a medicines field holds, and what a missing case means.

// The medicines box is a textarea of one medicine per line, and the draft stores
// whatever the payload had. It has been a string in one place and an array in
// another, and the restore path only accepted the array, which is why the one
// field a clinician most wants back was the one field that came back empty.
export function medsText(value) {
  if (Array.isArray(value)) return value.filter(Boolean).join('\n');
  if (value == null) return '';
  return String(value);
}

// A case that answers 404 is gone: expired, deleted, or wiped by a deploy. That
// is not a network problem, so it must not be reported as one and must not leave
// the person on a page with nothing to press.
export function staleCaseAction(response, hasStoredCase = false) {
  if (!response || !hasStoredCase) return 'keep';
  return response.status === 404 ? 'clear' : 'keep';
}

// What a person should be told when their case is gone, in their language.
export function staleCaseMessage(lang = 'en') {
  return lang === 'ar'
    ? 'الحالة اللي كانت مفتوحة مش موجودة على السيرفر. ممكن تكون انتهت مدتها أو اتحذفت، فالاستمارة فاضية لحالة جديدة.'
    : 'The case you had open is no longer on the server. It may have expired or been deleted, so the form is open for a new one.';
}

// A draft that survives the reload a person actually does: type, then reload.
//
// The save runs on the keystroke itself and again a moment later, coalescing a
// burst. It is never only on a timer, because a timer that has not fired yet is a
// keystroke that does not exist, and on a phone a reload can kill the page before
// any timer runs. The trailing save is short: a few hundred milliseconds, not the
// couple of seconds that lost typed text.
export const DRAFT_SAVE_DELAY_MS = 250;

export function createDraftSaver({ save, delayMs = DRAFT_SAVE_DELAY_MS, setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
  let timer = null;
  let savedAt = 0;
  const run = () => {
    if (timer) { clearTimer(timer); timer = null; }
    savedAt = Date.now();
    try { save(); } catch { /* a draft is a convenience, never a requirement */ }
  };
  return {
    // Called on every input event. Saves now, and once more when the burst ends.
    touch() {
      run();
      if (timer) clearTimer(timer);
      timer = setTimer(() => { timer = null; try { save(); } catch {} }, delayMs);
    },
    // Called when the page is going away, where a pending timer would be lost.
    flush() {
      if (timer || !savedAt) run();
    },
    pending() { return Boolean(timer); },
    delayMs,
  };
}
