// The list of cases this device has made.
//
// Before this, the page kept one case id and token in localStorage and "Start a
// new case" deleted them, so the prepared case became unreachable and
// undeletable while the page still promised it kept up to ten. The case was
// never lost on the server; the page forgot how to find it.
//
// Pure functions over a list, so the behaviour is testable without a browser and
// the page only draws what this returns.

export const CASES_KEY = 'homzdoctor.cases.v2';
export const CURRENT_KEY = 'homzdoctor.case.v1';
export const DRAFT_KEY = 'homzdoctor.draft.v1';
export const MAX_CASES = 10;

const clean = (value, max) => String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max);

export function makeEntry({ id, token, headline = '', status = 'waiting', created_at = null } = {}) {
  if (!id || !token) return null;
  return {
    id: String(id),
    token: String(token),
    headline: clean(headline, 140),
    status: clean(status, 20) || 'waiting',
    created_at: created_at || new Date().toISOString(),
  };
}

// Newest first, one row per case, never more than the page promises.
export function addCase(list, entry) {
  if (!entry) return Array.isArray(list) ? list : [];
  const kept = (Array.isArray(list) ? list : []).filter((item) => item && item.id !== entry.id);
  return [entry, ...kept].slice(0, MAX_CASES);
}

export function removeCase(list, id) {
  return (Array.isArray(list) ? list : []).filter((item) => item && item.id !== id);
}

export function findCase(list, id) {
  return (Array.isArray(list) ? list : []).find((item) => item && item.id === id) || null;
}

export function updateStatus(list, id, status) {
  return (Array.isArray(list) ? list : []).map((item) => (item && item.id === id ? { ...item, status: clean(status, 20) } : item));
}

// Whether the list had to drop something to stay within ten.
export function overflowed(list) {
  return (Array.isArray(list) ? list : []).length > MAX_CASES;
}

// The one decision that matters after a delete request: the row may only leave
// the list once the server has agreed. 404 means it is already gone, which is
// also a reason to stop listing it, but it is not the same as "deleted now".
export function deleteDecision(response) {
  if (!response) return 'kept';
  if (response.ok) return 'removed';
  if (response.status === 404) return 'already_gone';
  return 'kept';
}

// The row the page draws. No DOM here, so the test can read it directly.
export function rowFor(entry, { lang = 'en', currentId = null } = {}) {
  const ar = lang === 'ar';
  const when = entry && entry.created_at ? String(entry.created_at).slice(0, 10) : '';
  const status = entry && entry.status ? entry.status : 'waiting';
  return {
    id: entry && entry.id,
    headline: (entry && entry.headline) || (ar ? 'حالة بدون عنوان' : 'A case with no words'),
    when,
    status,
    statusLabel: ar ? STATUS_AR[status] || status : STATUS_EN[status] || status,
    isCurrent: Boolean(entry && entry.id === currentId),
  };
}

const STATUS_EN = { waiting: 'waiting for review', approved: 'reviewed', corrections: 'needs correcting' };
const STATUS_AR = { waiting: 'مستنية مراجعة', approved: 'اتراجعت', corrections: 'محتاجة تصحيح' };

// How many cases this device is holding, said without naming any of them.
//
// The list used to be open on the first paint, so a clinic reception tablet showed
// the next patient the previous patient's words before anyone touched it. The first
// paint says a number now, and the words are behind a control.
/* A device that used an earlier build still holds the cases that build saved. This
   deployment no longer keeps cases, so the count alone would contradict the sentence
   beside it: "1 case is saved on this device" next to "this demonstration keeps no
   cases". The cases are the visitor's own, so they are named as an earlier version's
   and left where they are, one tap from reading or removing them. */
export function savedCountText(count, lang = 'en', { earlierBuild = false } = {}) {
  const n = Number.isFinite(Number(count)) ? Math.max(0, Math.round(Number(count))) : 0;
  if (lang !== 'ar') {
    if (n === 0) return 'No cases are saved on this device, and nothing is saved on the server.';
    if (!earlierBuild) {
      if (n === 1) return '1 case is saved on this device, not on the server.';
      return `${n} cases are saved on this device, not on the server.`;
    }
    if (n === 1) return '1 case is saved on this device, saved by an earlier version of this page. This demonstration no longer keeps cases; you can open it or delete it here.';
    return `${n} cases are saved on this device, saved by an earlier version of this page. This demonstration no longer keeps cases; you can open or delete them here.`;
  }
  const digits = (value) => String(value);
  if (n === 0) return 'مفيش حالات محفوظة على الجهاز ده، ومفيش حاجة محفوظة على السيرفر.';
  const older = 'محفوظة بنسخة أقدم من الصفحة دي. العرض ده مابقاش بيحفظ حالات؛ تقدر تفتحها أو تمسحها من هنا.';
  if (!earlierBuild) {
    if (n === 1) return 'حالة واحدة محفوظة على الجهاز ده، مش على السيرفر.';
    if (n === 2) return 'حالتين محفوظين على الجهاز ده، مش على السيرفر.';
    if (n <= 10) return `${digits(n)} حالات محفوظة على الجهاز ده، مش على السيرفر.`;
    return `${digits(n)} حالة محفوظة على الجهاز ده، مش على السيرفر.`;
  }
  if (n === 1) return `حالة واحدة محفوظة على الجهاز ده، ${older}`;
  if (n === 2) return `حالتين محفوظين على الجهاز ده، محفوظين بنسخة أقدم من الصفحة دي. العرض ده مابقاش بيحفظ حالات؛ تقدر تفتحهم أو تمسحهم من هنا.`;
  return `${digits(n)} حالات محفوظة على الجهاز ده، ${older}`;
}

// What the panel shows. Nothing that carries a patient's words is visible until
// the list is opened, and the state is kept in memory only: a reload starts closed.
export function casesPanelState({ count = 0, open = false, hasDraft = false, lang = 'en', earlierBuild = false } = {}) {
  const n = Number.isFinite(Number(count)) ? Math.max(0, Math.round(Number(count))) : 0;
  // A saved draft is reason enough for the panel to exist. The person who typed
  // something and left before submitting has no case yet, which is exactly when the
  // offer to get their words back matters, and hiding the panel on a count of zero
  // hid the offer with it.
  const wanted = n > 0 || Boolean(hasDraft);
  return {
    visible: wanted,
    listVisible: n > 0 && Boolean(open),
    summary: savedCountText(n, lang, { earlierBuild }),
  };
}

// Clearing this device removes what this device remembers about cases: the list,
// the case the page would reopen by itself, and any draft. It touches no network
// and no server, and it says so.
export function clearLocalState(storage) {
  const keys = [CASES_KEY, CURRENT_KEY, DRAFT_KEY];
  let cleared = 0;
  for (const key of keys) {
    try {
      if (storage.getItem(key) != null) { storage.removeItem(key); cleared += 1; }
    } catch { /* a storage that refuses is not a reason to throw */ }
  }
  return { cleared, keys };
}

// What the page does when it loads.
//
// It used to reopen the last case by itself, which is right on a person's own phone
// and wrong everywhere this product is actually used: a clinic reception tablet or
// a kiosk, where the next patient picks up the device. Landing inside the previous
// patient's symptom text before touching anything is the worst version of showing
// the list, so the page never opens a case on load in either language. The stored
// case stays where it is, one tap away, and a draft is not put into the form either:
// it is the words of whoever typed last.
export function bootPlan({ hasStoredCase = false, hasDraft = false, hasHandoff = false, action = 'boot' } = {}) {
  // Nothing is put into the form by any path. Start a new case clears it, and a saved
  // draft is offered as something a person can see and press. A button labelled "start
  // a new case" that arrives pre-filled is how two complaints end up in one box with
  // nobody noticing, and it was live until 18 December.
  if (action === 'new') {
    return { openStoredCase: false, restoreDraft: false, showForm: true, casesClosed: true, draftOffered: Boolean(hasDraft) };
  }
  return {
    openStoredCase: false,
    restoreDraft: false,
    showForm: true,
    // The panel is shown closed, saying how many, when this device holds a case.
    casesClosed: true,
    hasStoredCase: Boolean(hasStoredCase),
    draftOffered: Boolean(hasDraft) && !hasHandoff,
  };
}

// Whether the panel offers a saved draft, and what it says. A draft nobody can see is
// a draft the next person loses by pressing Start a new case, so it is shown whenever
// one exists, whether the list is open or closed.
export function draftOffer({ hasDraft = false, lang = 'en' } = {}) {
  if (!hasDraft) return { show: false, line: '', action: '' };
  return {
    show: true,
    line: lang === 'ar'
      ? 'في مسودة محفوظة على الجهاز ده من مرة سابقة، ومش ظاهرة في الخانة.'
      : 'A draft from an earlier visit is saved on this device, and it is not in the form.',
    action: lang === 'ar' ? 'افتح المسودة' : 'Open the draft',
  };
}
