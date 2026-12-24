import test from 'node:test';
import assert from 'node:assert/strict';
import { validateTalk } from '../functions/_lib/innovator-talk.mjs';
import { onRequestPost } from '../functions/api/innovator/talk.js';

/* The provider field exists so a batch job can spend the Workers AI binding and
   leave the account's Groq day for the pages people open. These tests hold the
   three things that make it safe: the set of names is closed, a named provider
   is the only one asked, and an absent field behaves exactly as before. */

const post = (body) => new Request('https://example.test/api/innovator/talk', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
});

const turn = {
  reply: 'A glazed box with an absorber plate and a chimney will dry mango slices. What is the tray made of?',
  missing: ['tray material'],
  ready: false,
  brief: { problem: 'dry mango slices without electricity', field: 'solar drying', parts: ['glazed box', 'absorber plate'], constraints: ['no electricity'], users: 'small farms' },
};

const ask = { mode: 'talk', messages: [{ role: 'user', content: 'I want to dry mangoes with the sun' }] };

test('the provider field names one of the three providers or nothing at all', () => {
  assert.equal(validateTalk(ask).provider, 'auto', 'absent means the old order');
  assert.equal(validateTalk({ ...ask, provider: 'workers-ai' }).provider, 'workers-ai');
  assert.equal(validateTalk({ ...ask, provider: ' Workers-AI ' }).provider, 'workers-ai');
  assert.equal(validateTalk({ ...ask, provider: 'groq' }).provider, 'groq');
  assert.equal(validateTalk({ ...ask, provider: 'auto' }).provider, 'auto');
  assert.equal(validateTalk({ ...ask, provider: 'openai/gpt-oss-120b' }), null, 'a model is not a provider');
  assert.equal(validateTalk({ ...ask, provider: '@cf/meta/llama-3.3-70b-instruct-fp8-fast' }), null, 'a model is not a provider');
  assert.equal(validateTalk({ ...ask, provider: 'openrouter' }).provider, 'openrouter', 'the third free door can be named');
  assert.equal(validateTalk({ ...ask, provider: 'openai' }), null, 'a provider that is not one of the three cannot be named');
  assert.equal(validateTalk({ ...ask, provider: '' }), null);
  assert.equal(validateTalk({ ...ask, provider: 7 }), null);
});

test('a request naming the binding is answered by the binding, and Groq is never called', async () => {
  const realFetch = globalThis.fetch;
  let fetched = 0;
  globalThis.fetch = async () => { fetched += 1; throw new Error('Groq must not be called'); };
  let bound = 0;
  try {
    const res = await onRequestPost({
      request: post({ ...ask, provider: 'workers-ai' }),
      env: {
        GROQ_API_KEY: 'gsk_test_key_long_enough',
        WORKERS_AI_ENABLED: 'true',
        AI: { run: async () => { bound += 1; return { response: JSON.stringify(turn) }; } },
      },
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.provider, 'workers-ai');
    assert.equal(bound >= 1, true, 'the binding answered');
    assert.equal(fetched, 0, 'Groq was left untouched');
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('a request naming Groq is answered by Groq, and the binding is never called', async () => {
  const realFetch = globalThis.fetch;
  let fetched = 0;
  let bound = 0;
  globalThis.fetch = async () => {
    fetched += 1;
    return new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify(turn) } }],
      usage: { prompt_tokens: 10, completion_tokens: 10, total_tokens: 20 },
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  try {
    const res = await onRequestPost({
      request: post({ ...ask, provider: 'groq' }),
      env: {
        GROQ_API_KEY: 'gsk_test_key_long_enough',
        WORKERS_AI_ENABLED: 'true',
        AI: { run: async () => { bound += 1; return { response: JSON.stringify(turn) }; } },
      },
    });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).provider, 'groq');
    assert.equal(fetched, 1);
    assert.equal(bound, 0, 'the binding was not asked');
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('a named provider that this deployment does not have is an error, not a substitution', async () => {
  const res = await onRequestPost({
    request: post({ ...ask, provider: 'workers-ai' }),
    env: { GROQ_API_KEY: 'gsk_test_key_long_enough' },
  });
  assert.equal(res.status, 503);
  const body = await res.json();
  assert.equal(body.error, 'provider_not_configured');
  assert.equal(body.provider, 'workers-ai');
  assert.deepEqual(body.providers, ['groq'], 'the ready list says what is configured');
});

test('no provider field keeps the order the pages already get', async () => {
  const realFetch = globalThis.fetch;
  let fetched = 0;
  globalThis.fetch = async () => {
    fetched += 1;
    return new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify(turn) } }],
      usage: { prompt_tokens: 10, completion_tokens: 10, total_tokens: 20 },
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  try {
    const res = await onRequestPost({
      request: post(ask),
      env: {
        GROQ_API_KEY: 'gsk_test_key_long_enough',
        WORKERS_AI_ENABLED: 'true',
        AI: { run: async () => ({ response: JSON.stringify(turn) }) },
      },
    });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).provider, 'groq', 'Groq still answers first when nothing is named');
    assert.equal(fetched, 1);
  } finally {
    globalThis.fetch = realFetch;
  }
});

/* The model field, added for the subtitle batch: a closed list per provider, and a
   named model is the one actually asked for. */

const EIGHT_B = '@cf/meta/llama-3.1-8b-instruct-fp8-fast';

test('a model may only be named from the closed list, and only with its own provider', () => {
  assert.equal(validateTalk({ ...ask, provider: 'workers-ai', model: EIGHT_B }).model, EIGHT_B);
  assert.equal(validateTalk({ ...ask, provider: 'workers-ai' }).model, '', 'absent means the provider default');
  assert.equal(validateTalk({ ...ask, model: EIGHT_B }), null, 'a model without a provider is ambiguous');
  assert.equal(validateTalk({ ...ask, provider: 'auto', model: EIGHT_B }), null, 'auto cannot carry a model');
  assert.equal(validateTalk({ ...ask, provider: 'workers-ai', model: '@cf/meta/llama-2-7b' }), null, 'not on the list');
  assert.equal(validateTalk({ ...ask, provider: 'groq', model: EIGHT_B }), null, 'a Workers model is not a Groq model');
  assert.equal(validateTalk({ ...ask, provider: 'groq', model: 'openai/gpt-oss-20b' }).model, 'openai/gpt-oss-20b');
  assert.equal(validateTalk({ ...ask, provider: 'workers-ai', model: 'openai/gpt-oss-20b' }), null);
});

test('the named model is the one the binding is asked for', async () => {
  const seen = [];
  const res = await onRequestPost({
    request: post({ ...ask, provider: 'workers-ai', model: EIGHT_B }),
    env: {
      GROQ_API_KEY: 'gsk_test_key_long_enough',
      WORKERS_AI_ENABLED: 'true',
      AI: { run: async (model) => { seen.push(model); return { response: JSON.stringify(turn) }; } },
    },
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.provider, 'workers-ai');
  assert.equal(body.model, EIGHT_B);
  assert.equal(seen[0], EIGHT_B, 'the binding ran the named model');
});

test('no model named keeps the 70B default', async () => {
  const seen = [];
  const res = await onRequestPost({
    request: post({ ...ask, provider: 'workers-ai' }),
    env: {
      GROQ_API_KEY: 'gsk_test_key_long_enough',
      WORKERS_AI_ENABLED: 'true',
      AI: { run: async (model) => { seen.push(model); return { response: JSON.stringify(turn) }; } },
    },
  });
  assert.equal(res.status, 200);
  assert.equal(seen[0], '@cf/meta/llama-3.3-70b-instruct-fp8-fast');
});

const withFetch = async (fn, run) => {
  const original = globalThis.fetch;
  globalThis.fetch = fn;
  try { return await run(); } finally { globalThis.fetch = original; }
};

test('with groq and the binding spent, OpenRouter answers', async () => {
  const seen = [];
  const res = await withFetch(async (url, init) => {
    seen.push(String(url));
    if (String(url).includes('groq.com')) {
      return new Response('{"error":"daily"}', { status: 429, headers: { 'x-ratelimit-remaining-requests': '0' } });
    }
    if (String(url).includes('openrouter.ai')) {
      return Response.json({
        choices: [{ message: { content: JSON.stringify({ reply: 'From the third door.', missing: [], ready: false, brief: { problem: 'x' } }) }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 100, completion_tokens: 20, total_tokens: 120 },
      });
    }
    throw new Error('unexpected provider ' + url);
  }, () => onRequestPost({
    request: post({ mode: 'talk', messages: [{ role: 'user', content: 'A clamp for a bike rack.' }], language: 'en' }),
    env: {
      GROQ_API_KEY: 'gsk_test_key_long_enough',
      OPENROUTER_API_KEY: 'sk-or-test-key-long-enough',
      WORKERS_AI_ENABLED: 'true',
      AI: { run: async () => { throw new Error('daily free allocation of neurons used up (4006)'); } },
    },
  }));
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.provider, 'openrouter');
  assert.equal(body.reply, 'From the third door.');
  assert.equal(body.capacity, undefined, 'a real answer is not a capacity sentence');
  /* Both Groq models first (qwen, then gpt-oss), then the binding, then the third door. */
  assert.deepEqual(seen.map((u) => u.split('/')[2]), ['api.groq.com', 'api.groq.com', 'openrouter.ai'], 'the binding was tried before it and failed');
});

test('the capacity sentence only appears when all three are out', async () => {
  const res = await withFetch(async (url) => (String(url).includes('openrouter.ai')
    ? new Response('{"error":{"message":"free-models-per-day exceeded"}}', { status: 429, headers: { 'x-ratelimit-remaining-requests': '0' } })
    : new Response('{"error":"daily"}', { status: 429, headers: { 'x-ratelimit-remaining-requests': '0' } })), () => onRequestPost({
    request: post({ mode: 'talk', messages: [{ role: 'user', content: 'A clamp.' }], language: 'en' }),
    env: {
      GROQ_API_KEY: 'gsk_test_key_long_enough',
      OPENROUTER_API_KEY: 'sk-or-test-key-long-enough',
      WORKERS_AI_ENABLED: 'true',
      AI: { run: async () => { throw new Error('daily free allocation of neurons used up (4006)'); } },
    },
  }));
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.capacity, 'out');
  assert.equal((body.attempts || []).length, 4, 'both Groq models, the binding and the third door were tried before the sentence');
});
