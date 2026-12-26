// What a HomzDoctor listing costs in KV List operations, measured rather than intended.
//
// On 25 Dec KV List reached 747 of the 1,000 free daily operations, and the case listing was one of
// the paths paying a list per page view. `functions/api/_list-cache.mjs` took that to one list per
// twenty seconds per isolate - which is still 4,320 a day for a queue left open, against an
// allowance of 1,000. The case listing is an index now, and this file counts the list calls the
// listing, an account's own listing and a delete actually make.
import test from 'node:test';
import assert from 'node:assert/strict';
import { forgetAll } from '../functions/api/_list-cache.mjs';
import { deleteCase, getCase, listCases, listCasesFor, putCase } from '../functions/api/homz/_lib.mjs';

function countingKV() {
  const map = new Map();
  const calls = { list: 0, get: 0, put: 0, delete: 0 };
  return {
    map,
    calls,
    reset() { calls.list = 0; calls.get = 0; calls.put = 0; calls.delete = 0; },
    async get(k) { calls.get += 1; const e = map.get(k); if (!e) return null; if (e.exp && e.exp <= Date.now()) { map.delete(k); return null; } return e.value; },
    async getWithMetadata(k) { calls.get += 1; const e = map.get(k); if (!e) return { value: null, metadata: null }; return { value: e.value, metadata: e.meta || null }; },
    async put(k, v, o = {}) { calls.put += 1; map.set(k, { value: String(v), meta: o.metadata || null, exp: o.expirationTtl ? Date.now() + o.expirationTtl * 1000 : 0 }); },
    async delete(k) { calls.delete += 1; map.delete(k); },
    async list({ prefix = '', limit = 1000 } = {}) { calls.list += 1; return { keys: [...map.keys()].filter((k) => k.startsWith(prefix)).slice(0, limit).map((name) => ({ name })), list_complete: true }; },
  };
}

const uuid = (n) => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`;
const env = () => {
  const kv = countingKV();
  // A clinic deployment, which is the one that stores anything: the demo mode refuses writes.
  return { kv, env: { HOMZ_MODE: 'clinic', HOMZ_KV: kv } };
};

test('listing cases costs no KV list operation at all', async () => {
  const { kv, env: e } = env();
  for (let n = 1; n <= 3; n += 1) {
    await putCase(e, { id: uuid(n), created_at: `2026-12-2${n}T10:00:00.000Z`, by_user: n === 2 ? 'user-b' : 'user-a', intake: { main: 'toothache' } });
  }
  kv.reset();
  forgetAll(kv);
  for (let i = 0; i < 20; i += 1) await listCases(e);
  assert.equal(kv.calls.list, 0, 'twenty listings and not one list operation, cache or no cache');
  const cases = await listCases(e);
  assert.equal(cases.length, 3, 'and every case is still listed');
  assert.deepEqual(cases.map((r) => r.id), [uuid(3), uuid(2), uuid(1)], 'newest first');
});

test('a listing costs no list even after the key-name window has lapsed', async () => {
  // The cache would answer the first listing and then list again twenty seconds later. The index is
  // the reason it does not: this is the queue left open, which is the case the cache cannot carry.
  const { kv, env: e } = env();
  await putCase(e, { id: uuid(1), created_at: '2026-12-21T10:00:00.000Z', by_user: 'user-a' });
  kv.reset();
  forgetAll(kv);
  for (let i = 0; i < 5; i += 1) {
    await listCases(e);
    forgetAll(kv); // every listing falls outside the twenty-second window
  }
  assert.equal(kv.calls.list, 0, 'five cold listings, no list operation');
});

test('an account listing reads only its own cases, and lists nothing', async () => {
  const { kv, env: e } = env();
  await putCase(e, { id: uuid(1), created_at: '2026-12-21T10:00:00.000Z', by_user: 'user-a' });
  await putCase(e, { id: uuid(2), created_at: '2026-12-22T10:00:00.000Z', by_user: 'user-b' });
  await putCase(e, { id: uuid(3), created_at: '2026-12-23T10:00:00.000Z', by_user: 'user-a' });
  kv.reset();
  const mine = await listCasesFor(e, 'user-a');
  assert.equal(kv.calls.list, 0, 'no listing');
  assert.deepEqual(mine.map((r) => r.id), [uuid(3), uuid(1)], 'only this account, newest first');
  assert.equal(kv.calls.get, 3, 'the index plus its own two records, not every case in the store');
});

test('a store written before the index falls back to one listing, then stops', async () => {
  const { kv, env: e } = env();
  /* Cases written before this patch: records in the store, no index. */
  for (let n = 1; n <= 2; n += 1) {
    kv.map.set(`case:${uuid(n)}`, { value: JSON.stringify({ id: uuid(n), created_at: `2026-12-2${n}T10:00:00.000Z`, by_user: 'user-a' }) });
  }
  kv.reset();
  const first = await listCases(e);
  assert.equal(first.length, 2, 'the fallback finds the cases');
  assert.equal(kv.calls.list, 1, 'one list, through the cache the product lane added');
  kv.reset();
  forgetAll(kv);
  await listCases(e);
  assert.equal(kv.calls.list, 0, 'and never again: the rebuilt index is written down');
});

test('deleting a case takes its record and photographs, and clears the index', async () => {
  const { kv, env: e } = env();
  await putCase(e, { id: uuid(1), created_at: '2026-12-21T10:00:00.000Z', by_user: 'user-a' });
  kv.map.set(`img:${uuid(1)}:0`, { value: 'photo', meta: { mime: 'image/jpeg' } });
  kv.reset();
  await deleteCase(e, uuid(1));
  // One list, and it is the photograph sweep the product lane deliberately left uncached: a cached
  // copy of that listing would leave a person's photographs in the store after they deleted the case.
  assert.equal(kv.calls.list, 1, 'the photograph sweep, once, on a delete');
  assert.equal(kv.map.has(`img:${uuid(1)}:0`), false, 'the photograph is gone');
  assert.equal(await getCase(e, uuid(1)), null, 'and the case');
  const listed = await listCases(e);
  assert.equal(listed.length, 0, 'and the listing no longer names it');
});
