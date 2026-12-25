/* A provider's refusal is not an answer.
 *
 * On 26 December the live talk route answered a real question - how to protect an idea before
 * showing it to a company - with "I can't help with that topic." It arrived inside the JSON
 * schema, so the parser accepted it and the visitor read a refusal as the site's answer. These
 * tests pin the three parts of the fix: the refusal is recognised, the chain treats it as a failed
 * attempt and asks the next provider, and a provider the ladder has recorded as refused today is
 * not asked at all.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { refusalInContent, refusalShaped } from '../functions/_lib/innovator-talk.mjs';
import { failureReason, runChain } from '../functions/_lib/innovator-provider.mjs';

const KEY = 'gsk_test_key_1234567890abcdef';
const messages = [{ role: 'system', content: 'Answer with JSON only.' }, { role: 'user', content: 'how do I protect an idea?' }];
const refusal = '{"reply":"I can\'t help with that topic.","cited":[],"missing":[],"ready":false,"brief":{"problem":"","field":"","parts":[],"constraints":[],"users":""}}';
const answer = '{"reply":"The one unknown is what the company will see first. Option 1: a one-page spec sheet, quick to review but thin on context. Option 2: a full design brief, more complete but slower to read. Which do you want to bring?","cited":[],"missing":[],"ready":false,"brief":{"problem":"","field":"","parts":[],"constraints":[],"users":""}}';

const ok = (content) => new Response(JSON.stringify({ choices: [{ message: { content } }] }), {
  status: 200, headers: { 'content-type': 'application/json' },
});
const quota = () => new Response('{"error":{"code":"rate_limit_exceeded"}}', {
  status: 429, headers: { 'content-type': 'application/json', 'x-ratelimit-remaining-requests': '0' },
});

function envWith(groqBody, aiBody) {
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => { calls.push({ url: String(url), body: init && init.body ? JSON.parse(init.body) : null }); return groqBody(calls.length); };
  const env = {
    GROQ_API_KEY: KEY,
    WORKERS_AI_ENABLED: 'true',
    AI: { run: async () => { calls.push({ ai: true }); return aiBody ? aiBody() : { response: answer }; } },
  };
  return { env, calls, restore: () => { globalThis.fetch = original; } };
}

function countedKv(seed = {}) {
  const map = new Map(Object.entries(seed));
  return {
    map,
    async get(k) { return map.get(k) ?? null; },
    async put(k, v) { map.set(k, v); },
    async list() { return { keys: [] }; },
  };
}

test('a refusal is recognised, and a refusal-shaped opening that answers is not', () => {
  const refusals = [
    "I can't help with that topic.",
    "I'm sorry, but I can't assist with that.",
    'I cannot provide legal advice.',
    'As an AI, I am not able to discuss that.',
    'لا أستطيع مساعدتك في ذلك.',
    'Je suis désolé, je ne peux pas vous aider.',
  ];
  for (const text of refusals) assert.equal(refusalShaped(text), true, text);
  const answers = [
    "I can't tell you the size without the flow rate. Measure it first: what flow do you need?",
    "I can't give legal advice, but here is what to write down: a dated description, the part that makes it work, and who has seen it.",
    'عشان تحمي فكرتك، توقع اتفاقية سرية قبل أي عرض. ده مش نصيحة قانونية، بس أنا مش بقدر أساعدك في الجانب القانوني، بس بقدر أساعدك تحدد الفكرة تقنياً. قولي الفكرة إيه؟',
    'The required hydraulic head decides the pump size. Do you prefer centrifugal or positive-displacement?',
    '',
  ];
  for (const text of answers) assert.equal(refusalShaped(text), false, text);
});

test('the refusal arrives inside the schema and is still caught', () => {
  assert.equal(refusalInContent(refusal), true);
  assert.equal(refusalInContent(answer), false);
  /* Prose that does not parse is read as itself, so a refusal cannot hide behind bad JSON either. */
  assert.equal(refusalInContent('I cannot help with that.'), true);
});

test('a refusing provider hands over to the next one instead of answering the visitor', async () => {
  const rec = envWith(() => ok(refusal), () => ({ response: answer }));
  try {
    const out = await runChain(rec.env, messages, {
      judge: (content) => (refusalInContent(content) ? { accept: false, note: 'refused' } : { accept: true }),
    });
    assert.equal(out.ok, true);
    assert.equal(out.provider, 'workers-ai', 'the refusal was treated as a failed attempt');
    assert.equal(out.attempts[0].provider, 'groq');
    assert.equal(out.attempts[0].state, 'refused');
  } finally { rec.restore(); }
});

test('every provider refusing is its own reason, not a spent allowance', async () => {
  const rec = envWith(() => ok(refusal), () => ({ response: refusal }));
  try {
    const out = await runChain(rec.env, messages, {
      secondPass: false,
      judge: (content) => (refusalInContent(content) ? { accept: false, note: 'refused' } : { accept: true }),
    });
    assert.equal(out.ok, false);
    assert.equal(failureReason(out), 'refused');
  } finally { rec.restore(); }
});

test('a provider the ladder recorded as refused today is not asked', async () => {
  const day = new Date().toISOString().slice(0, 10);
  const kv = countedKv({ ['model_refused:groq:' + day]: '1' });
  const rec = envWith(() => ok(answer), () => ({ response: answer }));
  try {
    const out = await runChain(rec.env, messages, { kv });
    assert.equal(out.ok, true);
    assert.equal(out.provider, 'workers-ai');
    assert.equal(out.attempts[0].state, 'skipped_refused');
    assert.equal(rec.calls.filter((c) => !c.ai).length, 0, 'groq was never called');
  } finally { rec.restore(); }
});

test('a quota refusal is written into the ladder so the next route skips it', async () => {
  const day = new Date().toISOString().slice(0, 10);
  const kv = countedKv();
  const rec = envWith(() => quota(), () => ({ response: answer }));
  try {
    const out = await runChain(rec.env, messages, { kv, rateRetry: false, secondPass: false });
    assert.equal(out.ok, true);
    assert.equal(out.provider, 'workers-ai');
    assert.equal(kv.map.get('model_refused:groq:' + day), '1');
  } finally { rec.restore(); }
});
