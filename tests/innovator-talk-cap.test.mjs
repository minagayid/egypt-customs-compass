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
  try {
    return await run();
  } finally {
    globalThis.fetch = original;
  }
};

const compose = {
  title: 'Rail brush cleaner',
  summary: 'A rail carries a brush across a panel.',
  parts: [{ name: 'rail', material: 'aluminium', size: '2 m', role: 'carries the brush' },
    { name: 'brush', material: 'nylon', size: '20 cm', role: 'cleans' },
    { name: 'drive', material: 'steel', size: '12 V', role: 'moves the rail' }],
  assembly: ['Cut the rail.', 'Fit the brush.', 'Mount the drive.', 'Wire the drive.', 'Test the travel.', 'Adjust the limit.'],
  use: 'Cleaning solar panels on a desert site.',
};

test('a compose turn asks for 3,000 output tokens, not 4,000', async () => {
  const bodies = [];
  await withFetch(async (url, init) => {
    bodies.push(JSON.parse(init.body));
    return Response.json({
      choices: [{ message: { content: JSON.stringify(compose) } }],
      usage: { prompt_tokens: 900, completion_tokens: 700, total_tokens: 1600 },
    }, { headers: { 'x-ratelimit-reset-tokens': '12s' } });
  }, () => onRequestPost({
    request: post({ mode: 'compose', messages: [{ role: 'user', content: 'A brush that cleans solar panels on a rail.' }], field: 'cleaning', language: 'en' }),
    env: { GROQ_API_KEY: KEY },
  }));
  assert.equal(bodies.length, 1);
  assert.equal(bodies[0].max_tokens, 3000);
});

test('a successful compose answer carries its provider, model and token counts', async () => {
  const res = await withFetch(async () => Response.json({
    choices: [{ message: { content: JSON.stringify(compose) } }],
    usage: { prompt_tokens: 900, completion_tokens: 700, total_tokens: 1600 },
  }, { headers: { 'x-ratelimit-reset-tokens': '12s' } }), () => onRequestPost({
    request: post({ mode: 'compose', messages: [{ role: 'user', content: 'A brush that cleans solar panels on a rail.' }], field: 'cleaning', language: 'en' }),
    env: { GROQ_API_KEY: KEY },
  }));
  const body = await res.json();
  assert.equal(body.title, compose.title);
  assert.equal(body.provider, 'groq');
  assert.equal(body.model, 'openai/gpt-oss-120b');
  assert.deepEqual(body.attempts[0].tokens, { in: 900, out: 700, total: 1600 });
});

test('a talk turn stays at 900 output tokens', async () => {
  const bodies = [];
  await withFetch(async (url, init) => {
    bodies.push(JSON.parse(init.body));
    return Response.json({
      choices: [{ message: { content: JSON.stringify({ reply: 'What is the detection method?', missing: ['detection method'], ready: false, brief: { problem: 'x' } }) } }],
      usage: { prompt_tokens: 400, completion_tokens: 200, total_tokens: 600 },
    });
  }, () => onRequestPost({
    request: post({ mode: 'talk', messages: [{ role: 'user', content: 'A sweat sensor for outdoor workers.' }], field: 'sensors', language: 'en' }),
    env: { GROQ_API_KEY: KEY },
  }));
  assert.equal(bodies[0].max_tokens, 900);
});
