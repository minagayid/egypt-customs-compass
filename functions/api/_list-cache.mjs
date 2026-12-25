/* Key-name listings, cached per isolate.
 *
 * A KV list costs one of the deployment's 1,000 free list operations a day, and a page that lists
 * on every view spends that allowance in a few hundred visitors - after which the listing stops
 * working for everybody, on every site that shares the account. So a listing reads its key names
 * once per window, per isolate, and answers the rest from memory.
 *
 * What that costs, said here because it is the price of the fix: a case written by another isolate
 * can take up to LIST_WINDOW_MS to appear in a listing. A write in this isolate forgets the
 * prefixes it touched, so the person who just filed a case sees it on their next request here; any
 * other isolate catches up inside the window. Twenty seconds is short next to the time it takes a
 * clinic to tell a lab a case is coming, and it is the difference between a listing that works all
 * day and one that stops at lunchtime.
 *
 * Only key names are held, never a record's contents. A case that changed still reads as its
 * current self, because the read of the record itself is not cached here.
 *
 * The cache is keyed by the KV binding object itself, so two deployments - or two stores in one
 * test process - never see each other's names.
 */
export const LIST_WINDOW_MS = 20000;
const MAX_PREFIXES = 64;
const stores = new WeakMap();

function bucket(kv) {
  let map = stores.get(kv);
  if (!map) {
    map = new Map();
    stores.set(kv, map);
  }
  return map;
}

/* Forget one prefix: the caller has just written something the listing would have missed. */
export function forget(kv, prefix) {
  if (kv) bucket(kv).delete(prefix);
}

/* Forget everything held for a store. Tests use it; a deployment does not need it. */
export function forgetAll(kv) {
  if (kv) stores.delete(kv);
}

/* The key names under a prefix, in KV's own order, listed at most once per window. */
export async function listKeyNames(kv, prefix, options = {}) {
  const windowMs = Number.isFinite(options.windowMs) ? options.windowMs : LIST_WINDOW_MS;
  const map = bucket(kv);
  const now = Date.now();
  const held = map.get(prefix);
  if (held && now - held.at < windowMs) return held.names;
  const names = [];
  let cursor = null;
  do {
    const page = await kv.list({ prefix, cursor, limit: 1000 });
    for (const key of (page && page.keys) || []) names.push(key.name);
    cursor = page && page.list_complete ? null : (page && page.cursor);
  } while (cursor);
  if (map.size >= MAX_PREFIXES) map.clear();
  map.set(prefix, { at: now, names });
  return names;
}
