// What the page does with a response it did not expect.
//
// A failed assessment used to reach the patient as a raw TypeError: the page read
// `data.case.assessment.narrowed` before checking that any of that existed, and the exception's own
// message - "Cannot read properties of undefined (reading 'narrowed')" - was printed in the error
// line. A patient reading a stack-trace fragment in a medical page is the same class of defect as a
// page answering in the wrong language: the machine speaking to somebody who asked for a sentence.
//
// So a response is read here first, and only a shape this page knows how to draw is returned. The
// sentence a person sees on a failure is ours, in their language, and never the runtime's.

/** The two sentences a failure can produce, in both languages the case pages are written in. */
export const RESPONSE_COPY = {
  unreadable: {
    en: 'The answer came back in a form this page could not read, so nothing was shown. Try again, and if it keeps happening the case did not go through.',
    ar: 'الرد رجع بشكل الصفحة مش قادرة تقراها، فمفيش حاجة اتعرضت. جرّب تاني، ولو اتكرر يبقى الحالة ما اشتغلتش.',
  },
  incomplete: {
    en: 'The answer was missing part of the case, so it was not shown rather than shown half-built. Try again.',
    ar: 'الرد كان ناقص جزء من الحالة، فمتعرضتش بدل ما تتعرض ناقصة. جرّب تاني.',
  },
};

const text = (value) => (typeof value === 'string' ? value.trim() : '');

/** A case this page can draw: an identity, a status, and the intake it was built from. */
export function isDrawableCase(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  if (typeof value.id !== 'string' || !value.id.trim()) return false;
  if (typeof value.status !== 'string' || !value.status.trim()) return false;
  if (!value.intake || typeof value.intake !== 'object' || Array.isArray(value.intake)) return false;
  return true;
}

/**
 * The case in a create or edit response, or the sentence to show instead.
 *
 * `ok: false` carries `copy`, a key into RESPONSE_COPY, so the page prints its own sentence in the
 * reader's language. The runtime's message is never returned, in either branch.
 */
export function readCaseResponse(data, lang = 'en') {
  const pick = (key) => (RESPONSE_COPY[key] && RESPONSE_COPY[key][lang === 'ar' ? 'ar' : 'en']) || RESPONSE_COPY[key].en;
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { ok: false, copy: 'unreadable', message: pick('unreadable') };
  const value = data.case;
  if (value === undefined || value === null) return { ok: false, copy: 'unreadable', message: pick('unreadable') };
  if (!isDrawableCase(value)) return { ok: false, copy: 'incomplete', message: pick('incomplete') };
  return { ok: true, case: value, demo: Boolean(data.demo), notice: text(data.notice) };
}

/** The same for an assessment response, where the case is optional but must be drawable when sent. */
export function readAssessmentResponse(data, lang = 'en') {
  const pick = (key) => (RESPONSE_COPY[key] && RESPONSE_COPY[key][lang === 'ar' ? 'ar' : 'en']) || RESPONSE_COPY[key].en;
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { ok: false, copy: 'unreadable', message: pick('unreadable') };
  const assessment = data.assessment;
  if (!assessment || typeof assessment !== 'object' || Array.isArray(assessment)) {
    return { ok: false, copy: 'unreadable', message: pick('unreadable') };
  }
  if (typeof assessment.status !== 'string' || !assessment.status.trim()) {
    return { ok: false, copy: 'incomplete', message: pick('incomplete') };
  }
  if (data.case !== undefined && data.case !== null && !isDrawableCase(data.case)) {
    return { ok: false, copy: 'incomplete', message: pick('incomplete') };
  }
  return { ok: true, assessment, case: isDrawableCase(data.case) ? data.case : null };
}
