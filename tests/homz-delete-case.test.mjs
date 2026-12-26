// Deleting a case has to take its photographs with it. The scan rule for DentaLoop is
// the same rule: a delete carries every attachment, so nothing is left behind that the
// person believes was deleted.
import test from 'node:test';
import assert from 'node:assert/strict';
import { deleteCase, getCase, putCase, putImage, getImage, readCaseIndex } from '../functions/api/homz/_lib.mjs';

function memKV() {
  const map = new Map();
  return {
    map,
    async get(k) { const e = map.get(k); if (!e) return null; if (e.exp && e.exp <= Date.now()) { map.delete(k); return null; } return e.value; },
    async getWithMetadata(k) { const e = map.get(k); return { value: e ? e.value : null, metadata: e ? e.meta : null }; },
    async put(k, v, o = {}) { map.set(k, { value: v, meta: o.metadata || null, exp: o.expirationTtl ? Date.now() + o.expirationTtl * 1000 : 0 }); },
    async delete(k) { map.delete(k); },
    async list({ prefix = '', limit = 1000 } = {}) { return { keys: [...map.keys()].filter((k) => k.startsWith(prefix)).slice(0, limit).map((name) => ({ name })) }; },
  };
}

const ONE = '11111111-2222-3333-4444-555555555555';
const TWO = '66666666-7777-8888-9999-aaaaaaaaaaaa';
const KEEP = 'bbbbbbbb-cccc-dddd-eeee-ffffffffffff';
const DROP = '00000000-1111-2222-3333-444444444444';

const record = (id) => ({ id, created_at: '2026-12-18T00:00:00.000Z', images: [{ name: 'a', mime: 'image/png' }, { name: 'b', mime: 'image/png' }] });

test('deleting a case removes the record and every photograph', async () => {
  // These exercise the clinic storage path, so the deployment has to say it is a clinic:
  // a demonstration refuses every write by design, which homz-demo-mode covers.
  const env = { HOMZ_KV: memKV(), HOMZ_MODE: 'clinic' };
  await putImage(env, ONE, 0, new Uint8Array([1, 2, 3]), 'image/png');
  await putImage(env, ONE, 1, new Uint8Array([4, 5, 6]), 'image/png');
  await putCase(env, record(ONE));
  assert.ok(env.HOMZ_KV.map.has('case:' + ONE));
  assert.ok(env.HOMZ_KV.map.has('img:' + ONE + ':0'));
  assert.ok(env.HOMZ_KV.map.has('img:' + ONE + ':1'));

  await deleteCase(env, ONE);

  assert.equal(await getCase(env, ONE), null, 'the case record is gone');
  assert.equal(await getImage(env, ONE, 0), null, 'the first photograph is gone');
  assert.equal(await getImage(env, ONE, 1), null, 'the second photograph is gone');
  // The shared listing index is the one key that outlives a case; it must not name this one.
  assert.deepEqual([...env.HOMZ_KV.map.keys()], ['idx:cases'], 'nothing of the case is left in the store');
  assert.deepEqual(await readCaseIndex(env), [], 'and the index does not name it');
});

test('deleting a case with no photographs still removes the record', async () => {
  // These exercise the clinic storage path, so the deployment has to say it is a clinic:
  // a demonstration refuses every write by design, which homz-demo-mode covers.
  const env = { HOMZ_KV: memKV(), HOMZ_MODE: 'clinic' };
  await putCase(env, { id: TWO, created_at: '2026-12-18T00:00:00.000Z', images: [] });
  await deleteCase(env, TWO);
  assert.equal(await getCase(env, TWO), null);
  assert.deepEqual([...env.HOMZ_KV.map.keys()], ['idx:cases'], 'the case is gone');
  assert.deepEqual(await readCaseIndex(env), [], 'and the index does not name it');
});

test('the store used to be empty after a delete, and is not any more, on purpose', async () => {
  /* This file used to assert `deepEqual(keys, [])` after a delete, and that assertion was true.
     It is not any more, and the reason belongs here rather than only in a commit message: the case
     listing is an index now (`idx:cases`, one shared KV value written wherever a case is written),
     because a listing that lists the namespace costs one of 1,000 metered list operations a day and
     a queue left open spends 4,320. The index is the one key that outlives a case.

     What must stay true, and is asserted above: nothing that names the case survives - not the
     record, not a photograph, not the index entry. And the photograph listing on delete is
     deliberately still uncached and unindexed, one list per delete, because a stale copy of it
     would leave a person's photographs in the store after they deleted the case. That is written
     down in docs/engineering/homz-kv-budget.md so a later reader does not optimise it to zero. */
  const env = { HOMZ_KV: memKV(), HOMZ_MODE: 'clinic' };
  await putCase(env, record(ONE));
  await deleteCase(env, ONE);
  const left = [...env.HOMZ_KV.map.keys()];
  assert.deepEqual(left, ['idx:cases'], 'the shared listing index is what is left, and nothing else');
  assert.deepEqual(await readCaseIndex(env), [], 'and it names no case');
});

test('deleting one case does not touch another case or its photographs', async () => {
  // These exercise the clinic storage path, so the deployment has to say it is a clinic:
  // a demonstration refuses every write by design, which homz-demo-mode covers.
  const env = { HOMZ_KV: memKV(), HOMZ_MODE: 'clinic' };
  await putCase(env, record(KEEP));
  await putImage(env, KEEP, 0, new Uint8Array([9]), 'image/png');
  await putCase(env, record(DROP));
  await putImage(env, DROP, 0, new Uint8Array([8]), 'image/png');

  await deleteCase(env, DROP);

  assert.ok(env.HOMZ_KV.map.has('case:' + KEEP));
  assert.ok(env.HOMZ_KV.map.has('img:' + KEEP + ':0'));
  assert.ok(!env.HOMZ_KV.map.has('case:' + DROP));
  assert.ok(!env.HOMZ_KV.map.has('img:' + DROP + ':0'));
});

test('photographs are deleted even when the case record cannot be read', async () => {
  // The store holds the photographs but the record is missing or corrupt. A delete that
  // walked the record's own image list would leave them behind.
  // These exercise the clinic storage path, so the deployment has to say it is a clinic:
  // a demonstration refuses every write by design, which homz-demo-mode covers.
  const env = { HOMZ_KV: memKV(), HOMZ_MODE: 'clinic' };
  await putImage(env, ONE, 0, new Uint8Array([7]), 'image/png');
  await deleteCase(env, ONE);
  assert.deepEqual([...env.HOMZ_KV.map.keys()], []);
});
