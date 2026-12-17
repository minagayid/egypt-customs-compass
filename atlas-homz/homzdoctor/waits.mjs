// Waiting, with a floor under it.
//
// The Prepare button once waited on the medicines lookup with no timeout, and a
// slow NLM service left a person on "Sending the case and looking the medicines
// up…" for minutes with nothing to press. A nice-to-have must never be able to
// hold the result hostage, and a wait must always end in one of two states: the
// result, or a sentence a person can act on.

export const CREATE_TIMEOUT_MS = 15000;
export const ASSESS_TIMEOUT_MS = 25000;
export const CASE_TIMEOUT_MS = 15000;
export const NEARBY_TIMEOUT_MS = 8000;
export const MEDICINES_TIMEOUT_MS = 25000;

export class WaitTimeout extends Error {
  constructor(label, ms) {
    super(`${label} did not answer within ${Math.round(ms / 1000)}s`);
    this.name = 'WaitTimeout';
    this.label = label;
    this.ms = ms;
  }
}

// Resolves or rejects with the promise, or rejects with WaitTimeout. The timer is
// always cleared, so a fast answer does not leave a stray timeout behind.
export function withTimeout(promise, ms, label = 'request') {
  if (!(ms > 0)) return promise;
  let timer = null;
  const guard = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new WaitTimeout(label, ms)), ms);
  });
  return Promise.race([promise, guard]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

// What the person is told when the medicine check is the part that did not
// finish. It says what still happened, what is missing, and what to do.
export function medicinesIncompleteMessage(lang = 'en') {
  return lang === 'ar'
    ? 'الحالة اتحفظت، لكن مراجعة الأدوية ما كملتش. يعني التفاعلات بين الأدوية مش متأكدين منها هنا، والدكتور لازم يراجعها بنفسه قبل أي دوا.'
    : 'Your case was saved, but the medicine check did not finish. That means interactions between your medicines are not confirmed here, and a prescriber has to check them before any medicine is given.';
}

// And when the whole request is the part that did not finish. A create that times
// out may still have landed on the server, so the sentence does not promise it
// failed; it says where to look.
export function createTimedOutMessage(lang = 'en') {
  return lang === 'ar'
    ? 'السيرفر ما ردش في الوقت المتوقع. الحالة ممكن تكون اتحفظت فعلًا: جرّب «شوف المراجعة» بعد شوية، أو ابعت تاني لو مش لاقيها في حالاتك.'
    : 'The server did not answer in time. Your case may already be saved: try "Check for the review" in a moment, or send it again if it is not in your cases.';
}
