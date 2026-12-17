/**
 * Shared input checks for the Innovator source lookups.
 *
 * Only user-reviewed public search words belong in these requests. The format
 * check below cannot tell whether a word is confidential, so it is not a
 * substitute for showing the proposed words on the page before searching, and
 * the invention brief never goes to a search endpoint at all.
 */

export const MAX_WORDS = 8;
export const MAX_QUERY_CHARS = 100;

const BAD_CHARS = /[^\p{L}\p{N}\p{M} -]/u;
const HAS_WORD = /\p{L}{2}/u;

export function normalizeKeywords(value) {
  if (typeof value !== 'string') return '';
  if (value.length > MAX_QUERY_CHARS) return '';
  if (BAD_CHARS.test(value)) return '';
  const query = value.normalize('NFKC').trim().replace(/ +/g, ' ');
  if (!query || query.length > MAX_QUERY_CHARS || BAD_CHARS.test(query)) return '';
  if (query.split(' ').length > MAX_WORDS || !HAS_WORD.test(query)) return '';
  return query;
}

/** `YYYY` or `YYYY-MM-DD`, or '' for "no bound". */
export function normalizeDate(value) {
  if (value === '' || value == null) return '';
  if (typeof value !== 'string') return null;
  if (/^\d{4}$/.test(value)) return value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split('-').map(Number);
  if (y < 1000 || y > 2200 || m < 1 || m > 12 || d < 1) return null;
  if (d > new Date(Date.UTC(y, m, 0)).getUTCDate()) return null;
  return value;
}

/** A bounded, ordered date range, or null when a bound is malformed or reversed. */
export function normalizeRange(from, to) {
  const a = normalizeDate(from);
  const b = normalizeDate(to);
  if (a === null || b === null) return null;
  if (a && b && a > b) return null;
  return { from: a, to: b };
}
