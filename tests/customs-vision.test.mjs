import assert from 'node:assert/strict';
import test from 'node:test';
import { describeImage } from '../lib/customs/vision.mjs';
import { handleEstimate } from '../lib/customs/handler.mjs';

const IMAGE = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/FOsAAAAASUVORK5CYII=';
const MODEL = '@cf/meta/llama-3.2-11b-vision-instruct';
const mocked = (run) => ({ AI: { run } });

test('valid image uses only the existing Workers AI binding', async () => {
  let calls = 0;
  const result = await describeImage(IMAGE, mocked(async (model, input, options) => {
    calls++;
    assert.equal(model, MODEL);
    assert.deepEqual(input.image.slice(0, 8), [137, 80, 78, 71, 13, 10, 26, 10]);
    assert.equal(input.max_tokens, 220);
    assert.notEqual(input.prompt.trim().toLowerCase(), 'agree');
    assert.equal(options, undefined);
    return { response: '  Plastic fixture.  ' };
  }));
  assert.deepEqual(result, { ok: true, description: 'Plastic fixture.', provider: 'workers-ai:' + MODEL });
  assert.equal(calls, 1);
});

test('external keys alone cannot send a product image to a third party', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => assert.fail('external photo request'));
  const r = await describeImage(IMAGE, { GROQ_API_KEY: 'test-only', VISION_API_KEY: 'test-only', VISION_MODEL: 'test-only', VISION_BASE_URL: 'https://example.test' });
  assert.equal(r.cause, 'not_configured');
  assert.match(r.needs, /text field/);
  assert.equal(fetch.mock.callCount(), 0);
});

test('malformed, unsupported or over-limit data is handled without model work', async () => {
  const env = mocked(() => assert.fail('unexpected inference'));
  for (const input of [null, 'data:image/png;base64,A', 'data:image/png;base64,@@@@', 'data:text/html;base64,MTIz', 'data:image/png;base64,' + 'A'.repeat(4 * Math.ceil((2 * 1024 * 1024 + 1) / 3))]) {
    const r = await describeImage(input, env);
    assert.equal(r.cause, 'invalid_image');
    assert.match(r.reason, /2 MiB/);
  }
});

const outcomes = [
  ['explicit terms', Object.assign(new Error('provider internals'), { code: 5016 }), 'terms_required'],
  ['prefixed terms', new Error('AiError: 5016: provider internals'), 'terms_required'],
  ['invalid data', Object.assign(new Error('provider internals'), { code: '5004' }), 'invalid_image'],
  ['size rejected by provider', new Error('3006: provider internals'), 'invalid_image'],
  ['daily allowance', new Error('3036: provider internals'), 'quota_exhausted'],
  ['retirement', Object.assign(new Error('provider internals'), { code: '5028' }), 'model_retired'],
  ['unavailable binding model', Object.assign(new Error('provider internals'), { code: 5007 }), 'not_configured'],
  ['requires paid model', new Error('5035: provider internals'), 'not_configured'],
  ['generic status is not consent', new Error('HTTP 403 provider internals'), 'unavailable'],
  ['busy is not daily allowance', Object.assign(new Error('provider internals'), { code: 3040 }), 'unavailable'],
  ['unstructured incidental digits not treated as a provider code', new Error('provider internals item=5016'), 'unavailable'],
];

for (const [name, err, cause] of outcomes) {
  test('stable failure: ' + name, async (t) => {
    const fetch = t.mock.method(globalThis, 'fetch', async () => assert.fail('external photo request'));
    let calls = 0;
    const r = await describeImage(IMAGE, { ...mocked(async () => { calls++; throw err; }), GROQ_API_KEY: 'test-only' });
    assert.equal(r.cause, cause);
    assert.equal(calls, 1);
    assert.equal(fetch.mock.callCount(), 0);
    assert.match(r.needs, /text field/);
    assert.doesNotMatch(JSON.stringify(r), /provider internals/);
  });
}

test('structured provider response and blank answers fail closed', async () => {
  assert.equal((await describeImage(IMAGE, mocked(async () => ({ success: false, errors: [{ code: 5028, message: 'provider internals' }] })))).cause, 'model_retired');
  const blank = await describeImage(IMAGE, mocked(async () => ({ response: '   ' })));
  assert.equal(blank.ok, false);
  assert.equal(blank.cause, 'unavailable');
});

test('existing route error shape adds one stable cause, and manual text still reaches classifier', async () => {
  const env = mocked(async () => { throw new Error('5016: provider internals'); });
  const classifier = { byText: async (s) => { assert.equal(s, 'Plastic fixture'); return { status: 'no_match', candidates: [] }; } };
  const answer = await handleEstimate({ image: IMAGE }, { classifier, env });
  assert.equal(answer.ok, false);
  assert.equal(answer.error.code, 'image_not_read');
  assert.equal(answer.error.cause, 'terms_required');
  assert.match(answer.error.message, /model terms/);
  assert.match(answer.error.needs, /text field/);
  assert.doesNotMatch(JSON.stringify(answer), /provider internals/);
  const manual = await handleEstimate({ input: 'Plastic fixture' }, { classifier, env });
  assert.equal(manual.error.code, 'no_match');
});


test('the 2 MiB decoded cap leaves space under the 3 MiB public JSON cap', async () => {
  const padded = 'data:image/png;base64,' + Buffer.alloc(2 * 1024 * 1024).toString('base64');
  const body = JSON.stringify({ image: padded, input: 'Small fixture', value: { currency: 'EGP', invoice: 100 } });
  assert.ok(Buffer.byteLength(body) < 3 * 1024 * 1024);
  const accepted = await describeImage(padded, mocked(async (model, input) => {
    assert.equal(input.image.length, 2 * 1024 * 1024);
    return { response: 'Small fixture' };
  }));
  assert.equal(accepted.ok, true);
  const tooBig = 'data:image/png;base64,' + Buffer.alloc(2 * 1024 * 1024 + 1).toString('base64');
  assert.equal((await describeImage(tooBig, mocked(() => assert.fail('over decoded limit')))).cause, 'invalid_image');
});

test('the model not-a-product abstention never reaches the tariff classifier', async () => {
  const classifier = { byText: async () => assert.fail('no tariff search for abstention') };
  for (const response of ['not a product', ' Not a product. ', '“Not a product.”', 'NOT   A   PRODUCT!']) {
    const result = await handleEstimate({ image: IMAGE }, { classifier, env: mocked(async () => ({ response })) });
    assert.equal(result.ok, false);
    assert.equal(result.error.code, 'image_not_read');
    assert.equal(result.error.cause, 'not_a_product');
    assert.match(result.error.needs, /text field/);
  }
});
