import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost } from '../functions/api/innovator/talk.js';

const KEY = 'gsk_test_key_long_enough';
const post = (body) => new Request('https://example.test/api/innovator/talk', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
});
const withFetch = async (fn, run) => {
  const original = globalThis.fetch;
  globalThis.fetch = fn;
  try { return await run(); } finally { globalThis.fetch = original; }
};
const quotaFetch = async () => new Response('{"error":{"message":"Rate limit reached ... tokens per day (TPD): Limit 200000, Used 200000"}}', {
  status: 429, headers: { 'x-ratelimit-remaining-requests': '0' },
});
const talkBody = (extra = {}) => ({ mode: 'talk', messages: [{ role: 'user', content: 'A clamp that holds a bag to a bike rack.' }], language: 'en', ...extra });

test('a spent allowance answers the visitor with a sentence, not an error', async () => {
  const res = await withFetch(quotaFetch, () => onRequestPost({ request: post(talkBody()), env: { GROQ_API_KEY: KEY } }));
  const body = await res.json();
  assert.equal(res.status, 200, 'not a 429 for the person reading the page');
  assert.match(body.reply, /free capacity for today/);
  assert.match(body.reply, /\d\d:\d\d \(Cairo time\)/);
  assert.match(body.reply, /still works/);
  assert.equal(body.capacity, 'out');
  assert.equal(body.label, 'capacity_not_a_search');
  assert.equal(body.ready, false);
  assert.deepEqual(body.cited, []);
  assert.equal(body.attempts[0].state, 'quota', 'the real reason is still in the record');
  assert.ok(!('error' in body), 'no error code for the visitor');
});

test('the sentence is in the language the page asked for', async () => {
  for (const [lang, needle] of [['ar', 'القاهرة'], ['fr', 'Caire'], ['de', 'Kairoer'], ['ru', 'каирскому'], ['hi', 'काहिरा'], ['zh-hans', '开罗'], ['es', 'El Cairo']]) {
    const res = await withFetch(quotaFetch, () => onRequestPost({ request: post(talkBody({ language: lang })), env: { GROQ_API_KEY: KEY } }));
    const body = await res.json();
    assert.equal(res.status, 200, lang);
    assert.match(body.reply, new RegExp(needle), lang);
  }
});

test('a batch job that pinned a provider still sees the failure', async () => {
  const res = await withFetch(quotaFetch, () => onRequestPost({ request: post(talkBody({ provider: 'groq' })), env: { GROQ_API_KEY: KEY } }));
  const body = await res.json();
  assert.equal(res.status, 503, 'a machine caller must not read a polite sentence as content');
  assert.equal(body.error, 'capacity_out');
  assert.equal(body.capacity, 'out');
  assert.match(body.message, /free capacity for today/);
});

test('compose keeps a failure status and carries the sentence the page shows', async () => {
  const res = await withFetch(quotaFetch, () => onRequestPost({
    request: post({ mode: 'compose', messages: [{ role: 'user', content: 'A clamp that holds a bag.' }], language: 'en' }),
    env: { GROQ_API_KEY: KEY },
  }));
  const body = await res.json();
  assert.equal(res.status, 503);
  assert.equal(body.error, 'capacity_out');
  assert.match(body.message, /free capacity for today/);
});

test('a busy minute says try again in a minute, and a real fault is still a fault', async () => {
  const busy = await withFetch(async () => new Response('{"error":{"message":"rate limit"}}', { status: 429, headers: { 'x-ratelimit-remaining-requests': '17' } }),
    () => onRequestPost({ request: post(talkBody()), env: { GROQ_API_KEY: KEY } }));
  const busyBody = await busy.json();
  assert.equal(busy.status, 200);
  assert.equal(busyBody.capacity, 'busy');
  assert.match(busyBody.reply, /in a minute/);

  const broken = await withFetch(async () => new Response('{"error":"bad"}', { status: 500 }),
    () => onRequestPost({ request: post(talkBody()), env: { GROQ_API_KEY: KEY } }));
  assert.equal(broken.status, 502, 'a real fault is not dressed up as capacity');
  assert.equal((await broken.json()).error, 'model_failed');
});
