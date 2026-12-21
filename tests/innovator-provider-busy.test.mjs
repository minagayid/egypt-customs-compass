import test from 'node:test';
import assert from 'node:assert/strict';
import { failureMessage, failureReason, failureRetryAfter, failureStatus, runChain } from '../functions/_lib/innovator-provider.mjs';
import { buildRetryMessages } from '../functions/_lib/innovator-concepts.mjs';

const KEY = 'gsk_test_key_long_enough';
const messages = [{ role: 'user', content: 'Return JSON with one field.' }];

const withFetch = async (fn, run) => {
  const original = globalThis.fetch;
  globalThis.fetch = fn;
  try {
    return await run();
  } finally {
    globalThis.fetch = original;
  }
};

const groqAnswer = (text, tokens = { prompt_tokens: 1200, completion_tokens: 800, total_tokens: 2000 }) => Response.json({
  choices: [{ message: { content: text } }],
  usage: tokens,
});

test('a per-minute limit is waited out and the same provider is asked again', async () => {
  let calls = 0;
  const result = await withFetch(async () => {
    calls += 1;
    if (calls === 1) {
      return Response.json(
        { error: { message: 'Rate limit reached on tokens per minute (TPM): Limit 8000, Used 7980' } },
        { status: 429, headers: { 'retry-after': '0.05' } },
      );
    }
    return groqAnswer('{"reply":"ok"}');
  }, () => runChain({ GROQ_API_KEY: KEY }, messages, { maxTokens: 100, jsonMode: true }));

  assert.equal(calls, 2);
  assert.equal(result.ok, true);
  assert.equal(result.provider, 'groq');
  assert.deepEqual(result.attempts.map((a) => a.state), ['rate_wait', 'answered']);
  assert.equal(result.attempts[0].waitedMs, 50);
  /* The provider's own count, so a spend can be measured rather than guessed. */
  assert.deepEqual(result.attempts[1].tokens, { in: 1200, out: 800, total: 2000 });
});

test('a busy model says it is busy, and a spent allowance says it is spent', async () => {
  const busy = { attempts: [{ state: 'rate_wait' }, { state: 'rate' }], providers: ['groq'] };
  const spent = { attempts: [{ state: 'quota' }], providers: ['workers-ai'] };
  const both = { attempts: [{ state: 'rate' }, { state: 'quota' }], providers: ['groq', 'workers-ai'] };

  assert.match(failureMessage(busy), /busy for the moment/);
  assert.doesNotMatch(failureMessage(busy), /00:00/);
  assert.match(failureMessage(spent), /resets at 00:00 UTC/);
  assert.match(failureMessage(both), /busy for the moment/);
  assert.match(failureMessage(both), /00:00 UTC/);
  assert.equal(failureReason(busy), 'busy');
  assert.equal(failureReason(spent), 'quota');
  assert.equal(failureReason(both), 'busy_then_quota');
  assert.equal(failureStatus(busy), 429);
  assert.equal(failureRetryAfter(busy), 60);
  assert.equal(failureRetryAfter(both), null);
});

test('a first pass that dies fast gets one more inside the same request', async () => {
  let calls = 0;
  const result = await withFetch(async () => {
    calls += 1;
    if (calls === 1) return Response.json({ error: { message: 'upstream 502' } }, { status: 502 });
    return groqAnswer('{"reply":"second pass"}');
  }, () => runChain({ GROQ_API_KEY: KEY }, messages, { jsonMode: true, budgetMs: 45000 }));
  assert.equal(calls, 2);
  assert.equal(result.ok, true);
  assert.equal(result.attempts[0].state, 'failed');
  assert.equal(result.attempts[1].state, 'answered');
});

test('the repair does not echo the rejected answer back', () => {
  const long = 'x'.repeat(1200);
  const sources = [{ doi: '10.1000/a', kind: 'abstract', text: long }];
  const items = [{ id: 'doi:10.1000/a', doi: '10.1000/a', title: 'A' }];
  const out = buildRetryMessages({
    items, field: 'f', query: '', sources, previousRaw: 'PREVIOUS-ANSWER-MARKER', problems: ['concept 1: cites none of the ticked records'],
  });
  const flat = out.map((m) => m.content).join('\n');
  assert.doesNotMatch(flat, /PREVIOUS-ANSWER-MARKER/);
  assert.match(flat, /cites none of the ticked records/);
  /* 900 characters of each record, not the 1,500 the first ask uses. */
  assert.ok(flat.includes('x'.repeat(900)));
  assert.ok(!flat.includes('x'.repeat(901)));
  assert.equal(out.length, 3);
});

test('the Groq call asks for low reasoning effort, and a refusal of it is not fatal', async () => {
  const bodies = [];
  let n = 0;
  const result = await withFetch(async (url, init) => {
    bodies.push(JSON.parse(init.body));
    n += 1;
    if (n === 1) return Response.json({ error: { message: 'reasoning_effort is not supported for this model' } }, { status: 400 });
    return groqAnswer('{"reply":"ok"}');
  }, () => runChain({ GROQ_API_KEY: KEY }, messages, { jsonMode: true }));
  assert.equal(bodies[0].reasoning_effort, 'low');
  assert.equal(bodies[1].reasoning_effort, undefined);
  assert.equal(result.ok, true);
});
