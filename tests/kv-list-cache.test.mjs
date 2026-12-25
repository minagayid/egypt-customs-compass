// A listing is one KV list per window, not one per page view.
//
// The free plan allows 1,000 list operations a day, and Mina's audit measured 747 already used.
// The HomzDoctor case list, the account count and both DentaLoop listings each spent one list on
// every request - and the lab queue polls, so a single open tab could spend the day's allowance on
// its own. These hold the three things that make the fix safe: the second view inside the window
// costs nothing, a write in the same isolate is visible at once, and two stores never share names.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { memDb } from './helpers/d1.mjs';
import { listKeyNames, forget, forgetAll, LIST_WINDOW_MS } from '../functions/api/_list-cache.mjs';
import { queueFor, markCase, makeToken, tenantKey } from '../functions/api/dentaloop/case.js';
import { listCases, putCase, accountCount } from '../functions/api/homz/_lib.mjs';

const sha256Hex = (text) => createHash('sha256').update(text).digest('hex');
const LAB = 'reference-lab';
const SECRET = 'test-secret-0123456789abcdef';

/* A KV that counts its list operations, because the count is the whole point. */
function store(entries = []) {
  const map = new Map(entries);
  const counts = { list: 0, get: 0, put: 0 };
  return {
    map, counts,
    async get(key) { counts.get += 1; return map.has(key) ? map.get(key) : null; },
    async put(key, value) { counts.put += 1; map.set(key, value); },
    async delete(key) { map.delete(key); },
    async list({ prefix = '', cursor = null, limit = 1000 } = {}) {
      counts.list += 1;
      const names = [...map.keys()].filter((k) => k.startsWith(prefix)).sort();
      const start = cursor ? Number(cursor) : 0;
      const page = names.slice(start, start + limit);
      const done = start + limit >= names.length;
      return { keys: page.map((name) => ({ name })), list_complete: done, cursor: done ? null : String(start + limit) };
    },
  };
}

function labRecord() {
  return JSON.stringify({ slug: LAB, name: 'Reference lab', tenant: 'dentaloop', kind: 'reference', created_at: '2026-12-21T07:00:00.000Z', token_hash: sha256Hex(SECRET), claimed_at: null });
}

function caseRecord(reference) {
  return JSON.stringify({
    reference, tenant: 'dentaloop', lab_slug: LAB, lab_name: 'Reference lab', lab_kind: 'reference',
    created_at: '2026-12-21T08:00:00.000Z', status: 'submitted', by_user: 'user-1', state: 'open',
    order: { dentist: 'Test', practice: 'Test practice', case_teeth: [36], material: 'zirconia', shade: 'A2', due: '2026-12-28', urgency: 'routine', units: [{ fdi: 36 }] },
    versions: [{ n: 1, at: '2026-12-21T08:00:00.000Z', by: 'Test', moved: [], teeth: [36], units: 1 }],
    demo: false, scan: { name: 'scan.stl', bytes: 10, sha256: 'x', stored: true },
  });
}

function dentaloopStore() {
  const kv = store([
    [tenantKey('dentaloop', 'lab', LAB), labRecord()],
    [tenantKey('dentaloop', 'case', LAB + ':DL-ONE'), caseRecord('DL-ONE')],
    [tenantKey('dentaloop', 'ref', 'DL-ONE'), JSON.stringify({ lab_slug: LAB })],
  ]);
  return { kv, env: { ATLAS_ACCOUNTS_KV: kv, ATLAS_ACCOUNTS_DB: memDb() }, token: makeToken('dentaloop', SECRET) };
}

test('the lab queue lists once for as many reads as a lab makes', async () => {
  const { kv, env, token } = dentaloopStore();
  const first = await queueFor(LAB, token, env);
  const second = await queueFor(LAB, token, env);
  const third = await queueFor(LAB, token, env, { includeDemo: true });
  assert.equal(first.ok, true);
  assert.deepEqual(second.cases.map((c) => c.reference), ['DL-ONE']);
  assert.equal(third.cases.length, 1);
  assert.equal(kv.counts.list, 1, 'a polling queue still costs a list operation per poll');
});

test('a case the lab marks is visible on the next read in the same isolate', async () => {
  const { kv, env, token } = dentaloopStore();
  await queueFor(LAB, token, env);
  await markCase('DL-ONE', token, env, true);
  const after = await queueFor(LAB, token, env);
  assert.deepEqual(after.cases.map((c) => c.reference), [], 'a case just moved to demo stayed in the open queue');
  const withDemo = await queueFor(LAB, token, env, { includeDemo: true });
  assert.deepEqual(withDemo.cases.map((c) => c.reference), ['DL-ONE']);
  assert.equal(kv.counts.list, 2, 'the write did not forget the listing, or it forgot too much');
});

test('the window is short and is written down where the choice is made', async () => {
  assert.ok(LIST_WINDOW_MS > 0 && LIST_WINDOW_MS <= 60000, 'the listing window is not a short one');
  const source = await import('node:fs').then((fs) => fs.readFileSync(new URL('../functions/api/_list-cache.mjs', import.meta.url), 'utf8'));
  assert.match(source, /up to LIST_WINDOW_MS/, 'the code does not say how stale a listing can be');
});

test('a store keeps its own names: two deployments never share a listing', async () => {
  const a = store([['case:one', '{}']]);
  const b = store([['case:one', '{}'], ['case:two', '{}']]);
  assert.deepEqual(await listKeyNames(a, 'case:'), ['case:one']);
  assert.deepEqual(await listKeyNames(b, 'case:'), ['case:one', 'case:two']);
  assert.equal(a.counts.list, 1);
  assert.equal(b.counts.list, 1);
});

test('the cache expires: after the window the names are read again', async () => {
  const kv = store([['case:one', '{}']]);
  await listKeyNames(kv, 'case:', { windowMs: 5 });
  await new Promise((resolve) => setTimeout(resolve, 12));
  await listKeyNames(kv, 'case:', { windowMs: 5 });
  assert.equal(kv.counts.list, 2, 'a listing was held past its window');
  forget(kv, 'case:');
  await listKeyNames(kv, 'case:', { windowMs: 60000 });
  assert.equal(kv.counts.list, 3, 'forget did not drop the held names');
  forgetAll(kv);
});

test('the HomzDoctor case list costs one listing for a page, and a filed case shows at once', async () => {
  const kv = store();
  const env = { HOMZ_MODE: 'clinic', HOMZ_KV: kv };
  await listCases(env);
  await listCases(env);
  assert.equal(kv.counts.list, 1, 'the case list still lists on every view');
  const id = 'd3c0a000-0000-4000-8000-00000000c001';
  await putCase(env, { id, created_at: '2026-12-25T20:00:00.000Z' });
  const after = await listCases(env);
  assert.deepEqual(after.map((c) => c.id), [id], 'a case filed now is missing from the list');
});

test('the account count costs one listing and keeps its cap of twenty', async () => {
  const kv = store(Array.from({ length: 30 }, (_, i) => ['clinic:user' + i + '@example.test', '{}']));
  const env = { HOMZ_MODE: 'clinic', HOMZ_KV: kv };
  assert.equal(await accountCount(env), 20);
  assert.equal(await accountCount(env), 20);
  assert.equal(kv.counts.list, 1, 'the account count lists on every call');
});
