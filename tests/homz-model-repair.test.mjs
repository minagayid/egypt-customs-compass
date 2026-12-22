// The page said "nothing was read from this case" two times in three. Groq enforces
// response_format at the provider: an answer that is not valid JSON comes back as a 400 with
// "Failed to validate JSON" and no content, so the reader got a 502 for a stray token.
//
// These tests hold the two repairs and the give-up: a 400 about JSON is retried once, content
// that does not parse is retried once with the model's own output in front of it, and a second
// failure still throws so the route can fall back to the floor's level rather than invent a
// reading.
import test from 'node:test';
import assert from 'node:assert/strict';

import { askJson, ModelError } from '../functions/api/homz/model.mjs';

const ENV = { GROQ_API_KEY: 'test-key-long-enough-to-count' };
const MESSAGES = [{ role: 'system', content: 'answer with JSON' }, { role: 'user', content: 'the case' }];

function stubFetch(script) {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push(body);
    const next = script.shift();
    if (!next) throw new Error('fetch called more times than the script allowed');
    if (next.status && next.status !== 200) {
      return { ok: false, status: next.status, text: async () => next.text || '', headers: new Map(), json: async () => null };
    }
    return {
      ok: true, status: 200, headers: new Map(),
      text: async () => '',
      json: async () => ({ choices: [{ message: { content: next.content } }] }),
    };
  };
  return calls;
}

const RECORD = JSON.stringify({ severity_class: 'routine', summary: 's', differential: [{ condition: 'c', why: 'w', dangerous: false }], tests: [] });

test('a provider 400 about JSON is retried once, and the second answer is used', async () => {
  const calls = stubFetch([
    { status: 400, text: '400 {"error":{"message":"Failed to validate JSON. Please adjust your prompt."}}' },
    { content: RECORD },
  ]);
  const out = await askJson(ENV, MESSAGES, {});
  assert.equal(out.repaired, false);
  assert.equal(out.data.severity_class, 'routine');
  assert.equal(calls.length, 2);
  assert.match(calls[1].messages.at(-1).content, /invalid JSON/);
});

test('content that does not parse gets one repair turn carrying the model its own answer', async () => {
  const calls = stubFetch([{ content: 'Here is the record: {not json' }, { content: RECORD }]);
  const out = await askJson(ENV, MESSAGES, {});
  assert.equal(out.repaired, true);
  assert.equal(out.data.differential[0].condition, 'c');
  assert.equal(calls.length, 2);
  assert.equal(calls[1].messages.at(-2).role, 'assistant');
  assert.match(calls[1].messages.at(-2).content, /Here is the record/);
});

test('two failures throw, so the route can fall back to the floor instead of inventing a reading', async () => {
  stubFetch([{ content: 'nope' }, { content: 'still nope' }]);
  await assert.rejects(() => askJson(ENV, MESSAGES, {}), (error) => {
    assert.ok(error instanceof ModelError);
    assert.equal(error.kind, 'bad_json');
    return true;
  });
});

test('the groq request asks for low reasoning effort, so the JSON is not truncated by it', async () => {
  const calls = stubFetch([{ content: RECORD }]);
  await askJson(ENV, MESSAGES, {});
  assert.equal(calls[0].reasoning_effort, 'low');
});

test('a truncated answer falls through to the next provider instead of failing the reader', async () => {
  const calls = stubFetch([
    { status: 400, text: '400 {"error":{"message":"Failed to validate JSON","code":"json_validate_failed"}}' },
    { content: RECORD },
  ]);
  const out = await askJson({ GROQ_API_KEY: 'test-key-long-enough-to-count', OPENROUTER_API_KEY: 'test-key-long-enough-to-count' }, MESSAGES, {});
  assert.equal(out.provider, 'openrouter');
  assert.equal(out.data.severity_class, 'routine');
  assert.equal(calls.length, 2);
});
