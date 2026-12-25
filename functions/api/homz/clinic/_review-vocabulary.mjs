// One vocabulary for a decision about a case, wherever it is recorded.
//
// The clinic review route validated `approved` and `corrections`; the reviewer route validated
// `accepted` and `rejected` for the same idea, and wrote whichever word arrived into the case's
// status. The queue counts know `waiting`, `approved` and `corrections`, so a case the reviewer
// "accepted" was counted as neither waiting nor approved: a decision the queue could not see.
//
// One vocabulary, validated here and nowhere else. The words a page uses are the words this
// validates; `accepted` and `rejected` are read as the same two answers so a page written against
// the older route still works, and the record always says `approved` or `corrections`.

export const DECISIONS = ['approved', 'corrections'];

/* What an older page may send, and what it means. */
export const ALIASES = {
  accepted: 'approved',
  approve: 'approved',
  rejected: 'corrections',
  reject: 'corrections',
};

export function canonicalDecision(raw) {
  const word = String(raw == null ? '' : raw).trim().toLowerCase();
  if (DECISIONS.includes(word)) return word;
  return ALIASES[word] || null;
}

/* The words a page shows for each answer, so the button and the validation come from one place. */
export const LABELS = {
  approved: { en: 'Approve', ar: 'موافقة' },
  corrections: { en: 'Ask for corrections', ar: 'طلب تعديلات' },
};
