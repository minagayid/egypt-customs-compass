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
