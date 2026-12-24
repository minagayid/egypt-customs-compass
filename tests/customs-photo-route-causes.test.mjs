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

test('a spent daily allowance says so, whichever code the provider uses', async () => {
  // 3036 and 4006 are the same condition: the free neurons for today are gone. 4006 arrived from
  // the live account on 24 Dec and used to fall through to 'unavailable', which reads as a passing
  // outage for something that is not coming back until the allowance resets.
  for (const code of [3036, 4006]) {
    const env = { AI: { run: async () => { throw Object.assign(new Error('quota'), { code }); } } };
    const res = await onRequest({ request: request(), env });
    assert.equal(res.status, 429, `code ${code} did not come back as a spent allowance`);
    assert.deepEqual(await res.json(), { ok: false, error: 'quota_exhausted' });
  }
  // The provider's own sentence, as it arrived: "4006: you have used up your daily free allocation".
  const env = { AI: { run: async () => { throw new Error('4006: you have used up your daily free allocation of 10,000 neurons'); } } };
  const res = await onRequest({ request: request(), env });
  assert.equal(res.status, 429);
  assert.deepEqual(await res.json(), { ok: false, error: 'quota_exhausted' });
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
