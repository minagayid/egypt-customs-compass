import test from 'node:test';
import assert from 'node:assert/strict';
import {
  failureMessage, failureStatus, groqReady, providerReady, providersReady, runChain,
} from '../functions/_lib/innovator-provider.mjs';

const KEY = 'gsk_test_key_1234567890abcdef';
const messages = [
  { role: 'system', content: 'Answer with JSON only.' },
  { role: 'user', content: 'write something' },
];
const ok = (content) => new Response(JSON.stringify({ choices: [{ message: { content } }] }), {
  status: 200, headers: { 'content-type': 'application/json' },
});
const quota = () => new Response('{"error":{"code":"rate_limit_exceeded"}}', {
  status: 429, headers: { 'content-type': 'application/json', 'x-ratelimit-remaining-requests': '0' },
});

function recorder(handler, aiHandler) {
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), body: init && init.body ? JSON.parse(init.body) : null, headers: (init && init.headers) || {} });
    return handler(calls.length, init);
  };
  const env = { GROQ_API_KEY: KEY };
  if (aiHandler) {
    env.WORKERS_AI_ENABLED = 'true';
    env.AI = { run: async (model, inputs, options) => { calls.push({ model, inputs, options }); return aiHandler(calls.length, inputs); } };
  }
  return { env, calls, restore: () => { globalThis.fetch = original; } };
}

test('Groq is asked first, with the key, the model and the json_object hint', async () => {
  const rec = recorder(() => ok('{"concepts":[]}'));
  try {
    const out = await runChain(rec.env, messages, { maxTokens: 2600, temperature: 0.35, jsonMode: true });
    assert.equal(out.ok, true);
    assert.equal(out.provider, 'groq');
    assert.equal(out.model, 'openai/gpt-oss-120b');
    assert.equal(rec.calls.length, 1);
    assert.match(rec.calls[0].url, /api\.groq\.com\/openai\/v1\/chat\/completions$/);
    assert.equal(rec.calls[0].body.model, 'openai/gpt-oss-120b');
    assert.deepEqual(rec.calls[0].body.response_format, { type: 'json_object' });
    assert.equal(rec.calls[0].headers.authorization, 'Bearer ' + KEY);
    assert.equal(out.attempts[0].state, 'answered');
    assert.equal(typeof out.attempts[0].ms, 'number');
  } finally { rec.restore(); }
});

test('a json_object hint is not sent when the messages never mention JSON', async () => {
  const rec = recorder(() => ok('plain text'));
  try {
    await runChain(rec.env, [{ role: 'user', content: 'say hello' }], { jsonMode: true });
    assert.equal(rec.calls[0].body.response_format, undefined);
  } finally { rec.restore(); }
});

test('Workers AI is on by default and the switch turns it off', () => {
  const binding = { AI: { run: async () => ({ response: '{}' }) } };
  assert.equal(providersReady(binding).includes('workers-ai'), true, 'a binding is enough on the free plan');
  assert.equal(providerReady(binding), true);
  for (const off of ['false', 'FALSE', 'off', '0']) {
    assert.equal(providersReady({ ...binding, WORKERS_AI_ENABLED: off }).includes('workers-ai'), false, 'off means off: ' + off);
  }
  assert.equal(providersReady({ ...binding, WORKERS_AI_ENABLED: 'true' }).includes('workers-ai'), true);
});

test('a quota wall on Groq hands over to Workers AI and both attempts are recorded', async () => {
  const rec = recorder(() => quota(), () => ({ response: '{"concepts":[]}' }));
  try {
    const out = await runChain(rec.env, messages, { jsonMode: true, firstMs: 45000, nextMs: 25000 });
    assert.equal(out.ok, true);
    assert.equal(out.provider, 'workers-ai');
    /* Groq's daily cap is per model, so both of its models are tried before the
       provider is called spent: gpt-oss first, then qwen. */
    assert.equal(out.attempts.length, 3);
    assert.equal(out.attempts[0].provider, 'groq');
    assert.equal(out.attempts[0].model, 'openai/gpt-oss-120b');
    assert.equal(out.attempts[0].state, 'quota');
    assert.match(out.attempts[0].detail, /rate_limit_exceeded/);
    assert.equal(out.attempts[1].provider, 'groq');
    assert.equal(out.attempts[1].model, 'qwen/qwen3.8-27b');
    assert.equal(out.attempts[1].state, 'quota');
    assert.equal(out.attempts[2].provider, 'workers-ai');
    assert.equal(out.attempts[2].state, 'answered');
    assert.deepEqual(out.providers, ['groq', 'workers-ai']);
  } finally { rec.restore(); }
});

test('when every provider is out of allowance the answer is 429 and says when it resets', async () => {
  const rec = recorder(() => quota(), () => { throw new Error('4006: daily free allocation of 10,000 neurons used up'); });
  try {
    const out = await runChain(rec.env, messages, { jsonMode: true });
    assert.equal(out.ok, false);
    assert.equal(failureStatus(out), 429);
    assert.match(failureMessage(out), /00:00 UTC/);
    assert.equal(out.attempts.length, 3, 'both Groq models, then the binding');
  } finally { rec.restore(); }
});

test('a format refusal is retried once without the hint before moving on', async () => {
  let n = 0;
  const rec = recorder(() => {
    n += 1;
    return n === 1
      ? new Response('{"error":{"message":"response_format is not supported for this model"}}', { status: 400 })
      : ok('{"concepts":[]}');
  });
  try {
    const out = await runChain(rec.env, messages, { jsonMode: true });
    assert.equal(out.ok, true);
    assert.equal(rec.calls.length, 2);
    assert.ok(rec.calls[0].body.response_format);
    assert.equal(rec.calls[1].body.response_format, undefined);
  } finally { rec.restore(); }
});

test('a deployment with no key and no binding says so instead of pretending', async () => {
  assert.equal(groqReady({ GROQ_API_KEY: 'short' }), false);
  assert.deepEqual(providersReady({}), []);
  const out = await runChain({}, messages, {});
  assert.equal(out.ok, false);
  assert.equal(out.error.state, 'unconfigured');
  assert.equal(failureStatus(out), 502);
  assert.match(failureMessage(out), /No model provider is configured/);
});

test('a judge that rejects an empty list moves the chain on to the next provider', async () => {
  const rec = recorder(() => ok('{"concepts":[]}'), () => ({ response: '{"concepts":[{"title":"x"}]}' }));
  try {
    const out = await runChain(rec.env, messages, {
      jsonMode: true,
      judge: (text) => (text.includes('"x"') ? { accept: true, value: text } : { accept: false, note: 'no_concepts' }),
    });
    assert.equal(out.ok, true);
    assert.equal(out.provider, 'workers-ai');
    assert.equal(out.attempts[0].state, 'no_concepts');
  } finally { rec.restore(); }
});
