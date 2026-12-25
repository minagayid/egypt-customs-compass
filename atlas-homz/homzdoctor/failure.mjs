// What a person is told when something breaks, and where the exception goes.
//
// A runtime's own words are not a thing to hand a patient: "Cannot read properties of undefined
// (reading 'id')" is our bug talking, and it was reaching the page. The sentence a person reads is
// ours, says it was not their fault, and carries a reference. The exception goes to the console
// with the same reference, so the person can quote one short string and we can find the whole
// thing. The reference is generated in one place so the two cannot disagree.

let count = 0;

export function failureRef(what, now = Date.now()) {
  count += 1;
  const stamp = Number(now).toString(36).toUpperCase().slice(-5);
  const kind = String(what || 'error').replace(/[^a-z]/gi, '').slice(0, 8).toUpperCase() || 'ERROR';
  return 'HD-' + stamp + '-' + kind + '-' + count;
}

export function reportFailure(error, what, log = console) {
  const ref = failureRef(what);
  try { log.error('[homzdoctor] ' + ref, what || '', error); } catch { /* a log that throws is not a reason to throw */ }
  return ref;
}

const LINE = {
  en: 'Something went wrong on our side, not yours. Try again, and if it happens again quote this reference: ',
  ar: 'حصلت مشكلة من عندنا، مش من عندك. جرّب تاني، ولو حصلت تاني ابعت الرقم ده: ',
};

export function failureLine(error, what, lang = 'en', log = console) {
  const ref = reportFailure(error, what, log);
  return (lang === 'ar' ? LINE.ar : LINE.en) + ref;
}

/* When the server made the reference, the page shows that one: the person's quote has to find the
   line the server wrote, not a second reference the browser invented. */
export function failureLineFor(reference, lang = 'en') {
  const ref = typeof reference === 'string' && /^HD-[A-Z0-9-]{3,40}$/.test(reference) ? reference : failureRef('client');
  return (lang === 'ar' ? LINE.ar : LINE.en) + ref;
}

/* A server's own sentence may be shown only when the server named a refusal. A 500 can carry a
   message the runtime wrote, and that is the same leak in a different coat. */
export function serverMessage(data) {
  if (!data || typeof data.error !== 'string' || !data.error) return '';
  return typeof data.message === 'string' ? data.message : '';
}
