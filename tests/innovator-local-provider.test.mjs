/* A model we serve ourselves is a door in the same chain. These tests are about the wiring,
   not about a model: no server is started and nothing leaves the process. */
import test from 'node:test';
import assert from 'node:assert/strict';

import { localBase, localModel, localReady, providersReady, runChain } from '../functions/_lib/innovator-provider.mjs';

const messages = [{ role: 'user', content: 'What does the guide say about protecting an idea?' }];

function stub(answer = 'An answer from the local server.') {
  const calls = [];
  const restore = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    return new Response(JSON.stringify({
      choices: [{ message: { content: answer }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 12, completion_tokens: 20, total_tokens: 32 },
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  return { calls, restore: () => { globalThis.fetch = restore; } };
}

test('no LOCAL_MODEL_URL means the chain is exactly what it was', () => {
  assert.equal(localReady({}), false);
  assert.equal(localReady({ LOCAL_MODEL_URL: '   ' }), false);
  assert.equal(localReady({ LOCAL_MODEL_URL: 'not-a-url' }), false);
  assert.deepEqual(providersReady({ GROQ_API_KEY: 'x'.repeat(40) }), ['groq']);
});

test('a configured local server is the first door, ahead of every vendor', () => {
  const env = { LOCAL_MODEL_URL: 'http://127.0.0.1:8080', GROQ_API_KEY: 'x'.repeat(40) };
  assert.equal(localReady(env), true);
  assert.deepEqual(providersReady(env), ['local', 'groq']);
});

test('the endpoint is /v1/chat/completions whatever shape the base was given in', async () => {
  for (const [base, expected] of [
    ['http://127.0.0.1:8080', 'http://127.0.0.1:8080/v1/chat/completions'],
    ['http://127.0.0.1:8080/', 'http://127.0.0.1:8080/v1/chat/completions'],
    ['http://127.0.0.1:8080/v1', 'http://127.0.0.1:8080/v1/chat/completions'],
  ]) {
    const { calls, restore } = stub();
    try {
      const out = await runChain({ LOCAL_MODEL_URL: base }, messages, { order: ['local'] });
      assert.equal(out.ok, true, 'the local door answered');
      assert.equal(calls.length, 1);
      assert.equal(calls[0].url, expected);
      const body = JSON.parse(calls[0].init.body);
      assert.equal(body.stream, false);
      assert.equal(typeof body.max_tokens, 'number');
    } finally { restore(); }
  }
});

test('the answer comes back named as the local model, with its token count', async () => {
  const { restore } = stub('Local says: keep a dated record.');
  try {
    const out = await runChain({ LOCAL_MODEL_URL: 'http://127.0.0.1:8080', LOCAL_MODEL_ID: 'qwen3-4b-lora' }, messages, { order: ['local'] });
    assert.equal(out.ok, true);
    assert.equal(out.provider, 'local');
    assert.equal(out.model, 'qwen3-4b-lora');
    assert.equal(out.content, 'Local says: keep a dated record.');
    assert.deepEqual(out.tokens, { in: 12, out: 20, total: 32 });
    assert.equal(localModel({}), 'qwen3-4b-lora', 'the default id when the deployment names none');
  } finally { restore(); }
});

test('no key is sent unless the server was given one', async () => {
  const a = stub();
  try {
    await runChain({ LOCAL_MODEL_URL: 'http://127.0.0.1:8080' }, messages, { order: ['local'] });
    assert.equal(a.calls[0].init.headers.authorization, undefined);
  } finally { a.restore(); }
  const b = stub();
  try {
    await runChain({ LOCAL_MODEL_URL: 'http://127.0.0.1:8080', LOCAL_MODEL_API_KEY: 'local-secret' }, messages, { order: ['local'] });
    assert.equal(b.calls[0].init.headers.authorization, 'Bearer local-secret');
  } finally { b.restore(); }
});

test('a dead local server is a fallback, not a wall: the chain moves to the next door', async () => {
  const calls = [];
  const restore = globalThis.fetch;
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    if (String(url).startsWith('http://127.0.0.1:8080')) return new Response('connection refused', { status: 502 });
    return new Response(JSON.stringify({ choices: [{ message: { content: 'groq answered' }, finish_reason: 'stop' }] }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  try {
    const out = await runChain(
      { LOCAL_MODEL_URL: 'http://127.0.0.1:8080', GROQ_API_KEY: 'x'.repeat(40) },
      messages,
      { order: ['local', 'groq'] },
    );
    assert.equal(out.ok, true);
    assert.equal(out.provider, 'groq');
    assert.equal(out.content, 'groq answered');
    assert.ok(calls.some((u) => u.includes('127.0.0.1:8080')), 'the local door was tried first');
    assert.ok(out.attempts.some((a) => a.provider === 'local' && a.state !== 'answered'), 'the local failure is recorded');
  } finally { globalThis.fetch = restore; }
});
