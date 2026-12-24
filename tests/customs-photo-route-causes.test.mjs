// The photo route must say which failure it hit. On 24 Dec 2026 the served route
// answered 503 "unavailable" to a valid JPEG twice, and that one code covered a
// missing AI binding, a retired model and a real provider outage alike, so the
// cause could not be told apart from outside.
//
// This checks the mapping only: no model is called and nothing is uploaded.

import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequest } from '../functions/api/customs/photo.js';

// A 100x100 JPEG header: SOI, SOF0 with the frame size, padding, EOI. The route
// checks the declared dimensions and the end marker, not the pixels.
function jpeg() {
  const b = [0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0x64, 0x00, 0x64, 0x03];
  while (b.length < 44) b.push(0x00);
  b.push(0xff, 0xd9);
  return new Uint8Array(b);
}

const ORIGIN = 'https://atlasworkbench.pages.dev';
const request = () => new Request(`${ORIGIN}/api/customs/photo`, {
  method: 'POST',
  headers: { origin: ORIGIN, 'content-type': 'image/jpeg' },
  body: jpeg(),
});

test('no AI binding is reported as not_configured, not as a passing outage', async () => {
  const res = await onRequest({ request: request(), env: {} });
  assert.equal(res.status, 503);
  assert.deepEqual(await res.json(), { ok: false, error: 'not_configured' });
});

test('a retired model is reported as model_retired', async () => {
  const env = { AI: { run: async () => { throw Object.assign(new Error('gone'), { code: 5028 }); } } };
  const res = await onRequest({ request: request(), env });
  assert.equal(res.status, 503);
  assert.deepEqual(await res.json(), { ok: false, error: 'model_retired' });
});

test('an unmapped provider error stays a plain unavailable', async () => {
  const env = { AI: { run: async () => { throw new Error('upstream exploded'); } } };
  const res = await onRequest({ request: request(), env });
  assert.equal(res.status, 503);
  assert.deepEqual(await res.json(), { ok: false, error: 'unavailable' });
});

test('a described product comes back as a description', async () => {
  const env = { AI: { run: async () => ({ response: 'Wireless earbuds in a charging case, plastic.' }) } };
  const res = await onRequest({ request: request(), env });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.match(body.description, /earbuds/);
});

test('a model answer that says not a product is refused as such', async () => {
  const env = { AI: { run: async () => ({ response: 'not a product' }) } };
  const res = await onRequest({ request: request(), env });
  assert.equal(res.status, 422);
  assert.deepEqual(await res.json(), { ok: false, error: 'not_a_product' });
});
