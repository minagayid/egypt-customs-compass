// Deleting a case deletes its photographs, measured rather than assumed.
//
// The record and the photographs live under different keys, so "the case is gone" and "the
// photograph is gone" are two different facts. This files a case with a photograph, counts
// what is in the store, deletes the case through the route a person actually uses, and counts
// again. Nothing here trusts the record's own list of images.
import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost as createCase } from '../functions/api/homz/cases.js';
import { onRequestDelete as deleteRoute } from '../functions/api/homz/case.js';
import { getImage, readCaseIndex } from '../functions/api/homz/_lib.mjs';

const ORIGIN = 'https://pilot.example.test';
// A 1x1 transparent PNG, small enough to be a real photograph as far as the route is concerned.
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

function memKV() {
  const map = new Map();
  return {
    map,
    async get(k) { return map.has(k) ? map.get(k) : null; },
    async getWithMetadata(k) {
      if (!map.has(k)) return { value: null, metadata: null };
      return { value: map.get(k), metadata: map.metadata ? map.metadata.get(k) : null };
    },
    async put(k, v, o = {}) {
      map.set(k, v);
      if (o && o.metadata) { map.metadata = map.metadata || new Map(); map.metadata.set(k, o.metadata); }
    },
    async delete(k) { map.delete(k); },
    async list({ prefix = '', limit = 1000 } = {}) {
      return { keys: [...map.keys()].filter((k) => k.startsWith(prefix)).slice(0, limit).map((name) => ({ name })), list_complete: true };
    },
  };
}

const keys = (store) => [...store.map.keys()].sort();

test('a photograph is stored under its own key, and deleting the case removes it from the store', async () => {
  const store = memKV();
  const env = { HOMZ_MODE: 'clinic', HOMZ_KV: store };

  console.log('keys before filing: ' + JSON.stringify(keys(store)));

  const created = await createCase({
    request: new Request(ORIGIN + '/api/homz/cases', {
      method: 'POST',
      headers: { origin: ORIGIN, 'content-type': 'application/json' },
      body: JSON.stringify({
        consent: { acknowledged: true, wording: 'store-note-120d', lang: 'en' },
        intake: { main: 'fictional case with one photograph', age: '18-64', duration: 'd2', severity: 3 },
        images: [{ name: 'photo.png', data: 'data:image/png;base64,' + PNG }],
      }),
    }),
    env,
    waitUntil: () => {},
  });
  assert.equal(created.status, 201);
  const body = await created.json();
  const after = keys(store);
  console.log('keys after filing:  ' + JSON.stringify(after));
  assert.ok(after.includes('case:' + body.id), 'the case record is stored');
  assert.ok(after.includes('img:' + body.id + ':0'), 'the photograph is stored under its own key');

  const photoBefore = await getImage(env, body.id, 0);
  assert.ok(photoBefore && photoBefore.bytes && photoBefore.bytes.byteLength > 0, 'the photograph reads back before the delete');
  console.log('photograph before delete: ' + photoBefore.bytes.byteLength + ' bytes, ' + photoBefore.mime);

  const deleted = await deleteRoute({
    request: new Request(ORIGIN + '/api/homz/case?id=' + body.id + '&token=' + body.token, { method: 'DELETE' }),
    env,
  });
  assert.equal(deleted.status, 200);
  assert.equal((await deleted.json()).deleted, true);

  const final = keys(store);
  console.log('keys after delete:  ' + JSON.stringify(final));
  // The listing index is one shared key, not part of any one case: what must be gone is every key
  // that names this case, and the index's entry for it.
  assert.deepEqual(final.filter((key) => key.includes(body.id)), [], 'nothing of that case is left in the store, photographs included');
  assert.deepEqual(await readCaseIndex(env), [], 'and the listing index no longer names it');
  assert.equal(await getImage(env, body.id, 0), null, 'the photograph does not read back');
  assert.equal(store.map.has('img:' + body.id + ':0'), false, 'and its key is gone');
});

test('two photographs and a second case: deleting one leaves the other case and its photographs alone', async () => {
  const store = memKV();
  const env = { HOMZ_MODE: 'clinic', HOMZ_KV: store };
  const file = (main, images) => createCase({
    request: new Request(ORIGIN + '/api/homz/cases', {
      method: 'POST',
      headers: { origin: ORIGIN, 'content-type': 'application/json' },
      body: JSON.stringify({ consent: { acknowledged: true, wording: 'store-note-120d', lang: 'en' }, intake: { main, age: '18-64', duration: 'd2', severity: 3 }, images }),
    }),
    env,
    waitUntil: () => {},
  });
  const drop = await (await file('the case that is deleted', [
    { name: 'a.png', data: 'data:image/png;base64,' + PNG },
    { name: 'b.png', data: 'data:image/png;base64,' + PNG },
  ])).json();
  const keep = await (await file('the case that stays', [{ name: 'c.png', data: 'data:image/png;base64,' + PNG }])).json();

  console.log('keys with two cases: ' + JSON.stringify(keys(store)));
  assert.ok(store.map.has('img:' + drop.id + ':0') && store.map.has('img:' + drop.id + ':1'));

  await deleteRoute({ request: new Request(ORIGIN + '/api/homz/case?id=' + drop.id + '&token=' + drop.token, { method: 'DELETE' }), env });

  console.log('keys after deleting one: ' + JSON.stringify(keys(store)));
  assert.equal(store.map.has('case:' + drop.id), false);
  assert.equal(store.map.has('img:' + drop.id + ':0'), false);
  assert.equal(store.map.has('img:' + drop.id + ':1'), false);
  assert.equal(store.map.has('case:' + keep.id), true, 'the other case is untouched');
  assert.equal(store.map.has('img:' + keep.id + ':0'), true, 'and so is its photograph');
});
