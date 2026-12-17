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
