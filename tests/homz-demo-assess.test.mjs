// The public demonstration refused before the model: HOMZ_MODE defaults to demo and the clinical
// check answered with a typed refusal, so the page a person lands on never showed the pipeline
// working. The storage boundary was right; the product was wrong.
//
// The boundary stays where it is. This route builds the case in memory, runs one model call, and
// keeps nothing about the person — not a case, not an image, not an identifier. The one write it
// makes is a counter: a single key per day with no IP, no hash and no session in it, because
// without a cap one visitor can spend the free allowance the whole page depends on.
import test from 'node:test';
import assert from 'node:assert/strict';

import { DEMO_MODEL_CALLS_PER_DAY, DEMO_STORY_LIMIT, demoCounterKey, onRequestPost, takeDemoCall } from '../functions/api/homz/demo-assess.js';

const origin = 'https://atlasworkbench.pages.dev';

function envWith({ model = true, stored = {} } = {}) {
  const writes = [];
  const store = { ...stored };
  const kv = {
    get: async (key) => (key in store ? store[key] : null),
    put: async (key, value) => { writes.push({ key, value }); store[key] = value; },
    delete: async (key) => { writes.push({ key, deleted: true }); delete store[key]; },
  };
  const env = {
    HOMZ_MODE: 'demo',
    HOMZ_KV: kv,
    GROQ_API_KEY: 'gsk_test_key_long_enough',
  };
  if (!model) delete env.GROQ_API_KEY;
  return { env, writes, store };
}

function request(body) {
  return new Request(origin + '/api/homz/demo-assess', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin },
    body: JSON.stringify(body),
  });
}

const answer = JSON.stringify({
  severity_class: 'routine',
  differential: [{ condition: 'viral pharyngitis', why: 'sore throat and fever', dangerous: false }],
  tests: [{ kind: 'lab', name: 'throat swab', excludes: 'bacterial pharyngitis' }],
  missing: [],
  recommendation: 'otc',
  notes: 'draft',
});

function stubFetch(calls) {
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), body: init && init.body ? JSON.parse(init.body) : null });
    return {
      ok: true, status: 200, headers: { get: () => null },
      json: async () => ({ choices: [{ message: { content: answer } }] }),
    };
  };
  return () => { globalThis.fetch = original; };
}

test('a demo request reaches the model and stores nothing but the counter', async () => {
  const { env, writes } = envWith();
  const calls = [];
  const restore = stubFetch(calls);
  try {
    const response = await onRequestPost({ request: request({ intake: { story: 'sore throat and fever for three days', age: '18-64', duration: 'd2', severity: 6 } }), env });
    const body = await response.json();
    assert.equal(response.status, 200, JSON.stringify(body));
    assert.equal(calls.length, 1, 'the model was not called exactly once');
    assert.equal(body.demo, true);
    assert.equal(body.persisted, false);
    assert.ok(body.assessment, 'no assessment came back');
    assert.equal(body.assessment.id, undefined, 'the reading carried an id');
    assert.match(body.notice, /nothing about you was stored/);
    // The only write is the day's counter: no case key, no image, no token, nothing about a person.
    assert.equal(writes.length, 1, 'more than one write: ' + JSON.stringify(writes));
    assert.equal(writes[0].key, demoCounterKey());
    assert.equal(writes[0].value, '1');
  } finally {
    restore();
  }
});

test('the counter is the only key anything touches, and it carries no identifier', async () => {
  const { env, writes } = envWith();
  const calls = [];
  const restore = stubFetch(calls);
  try {
    await onRequestPost({ request: request({ intake: { story: 'headache for two days', age: '18-64', duration: 'd2', severity: 4 } }), env });
    for (const write of writes) {
      assert.match(write.key, /^demo_calls:\d{4}-\d{2}-\d{2}$/, 'a write outside the counter: ' + write.key);
    }
    assert.ok(!JSON.stringify(writes).includes('headache'), 'the sentence reached the counter');
  } finally {
    restore();
  }
});

test('the model may raise the urgency but never lower it', async () => {
  const { env } = envWith();
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push(String(url));
    const lowered = JSON.stringify({ ...JSON.parse(answer), severity_class: 'routine' });
    return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ choices: [{ message: { content: lowered } }] }) };
  };
  try {
    // A red-flag sentence the fixed table reads as an emergency, with a model answer that says
    // routine: the floor keeps the emergency.
    const response = await onRequestPost({ request: request({ intake: { story: 'ورم في وشي ومش قادر ابلع', age: '18-64', duration: 'd1', severity: 7 } }), env });
    const body = await response.json();
    assert.equal(body.assessment.severity_class, 'emergency');
    assert.equal(body.assessment.effective_level, 'emergency');
    assert.equal(body.assessment.model_said, 'routine');
  } finally {
    globalThis.fetch = original;
  }
});

test('the daily cap refuses without calling the model', async () => {
  const { env, writes } = envWith({ stored: { [demoCounterKey()]: String(DEMO_MODEL_CALLS_PER_DAY) } });
  const calls = [];
  const restore = stubFetch(calls);
  try {
    const response = await onRequestPost({ request: request({ intake: { story: 'sore throat', age: '18-64', duration: 'd2', severity: 5 } }), env });
    const body = await response.json();
    assert.equal(response.status, 429);
    assert.equal(body.error, 'demo_cap_reached');
    assert.equal(calls.length, 0, 'the model was called past the cap');
    assert.equal(writes.length, 0, 'the cap still wrote');
  } finally {
    restore();
  }
});

test('takeDemoCall counts up to the cap and then stops', async () => {
  const { env } = envWith();
  const first = await takeDemoCall(env);
  assert.deepEqual([first.allowed, first.used], [true, 1]);
  const full = envWith({ stored: { [demoCounterKey()]: String(DEMO_MODEL_CALLS_PER_DAY - 1) } });
  const last = await takeDemoCall(full.env);
  assert.deepEqual([last.allowed, last.used], [true, DEMO_MODEL_CALLS_PER_DAY]);
  const over = await takeDemoCall(full.env);
  assert.equal(over.allowed, false);
});

test('the cheap guards: a sentence is required, it has a length cap, and it is same-origin only', async () => {
  const { env } = envWith();
  const calls = [];
  const restore = stubFetch(calls);
  try {
    const empty = await onRequestPost({ request: request({ intake: { story: '   ', age: '18-64', duration: 'd2', severity: 5 } }), env });
    assert.equal(empty.status, 400);
    const long = await onRequestPost({ request: request({ intake: { story: 'a'.repeat(DEMO_STORY_LIMIT + 1), age: '18-64', duration: 'd2', severity: 5 } }), env });
    assert.equal(long.status, 400);
    const cross = await onRequestPost({
      // The site's own URL with somebody else's Origin header: that is what a cross-origin post
      // looks like once it reaches the function.
      request: new Request(origin + '/api/homz/demo-assess', {
        method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://evil.example' },
        body: JSON.stringify({ intake: { story: 'sore throat', age: '18-64', duration: 'd2', severity: 5 } }),
      }),
      env,
    });
    assert.equal(cross.status, 403);
    assert.equal(calls.length, 0, 'a refused request reached the model');
  } finally {
    restore();
  }
});

test('no key on the deployment says so instead of pretending to read the case', async () => {
  const { env } = envWith({ model: false });
  const calls = [];
  const restore = stubFetch(calls);
  try {
    const response = await onRequestPost({ request: request({ intake: { story: 'sore throat', age: '18-64', duration: 'd2', severity: 5 } }), env });
    assert.equal(response.status, 503);
    assert.equal(calls.length, 0);
  } finally {
    restore();
  }
});

// The KV free tier allows 100,000 reads a day and one write per second to the same key. Both
// limits sit under a single global counter, so the route has to survive them without turning a
// budget guard into a broken page.

test('a write that collides on the one-per-second key still serves the reading', async () => {
  const { env, writes } = envWith();
  env.HOMZ_KV.put = async (key, value) => {
    writes.push({ key, value, failed: true });
    const error = new Error('KV PUT failed: 429 Too Many Requests');
    throw error;
  };
  const calls = [];
  const restore = stubFetch(calls);
  const warned = [];
  const originalWarn = console.warn;
  console.warn = (...args) => { warned.push(args.join(' ')); };
  try {
    const response = await onRequestPost({ request: request({ intake: { story: 'sore throat and fever for three days', age: '18-64', duration: 'd2', severity: 6 } }), env });
    const body = await response.json();
    assert.equal(response.status, 200, 'a failed counter write must not refuse the reader: ' + JSON.stringify(body));
    assert.ok(body.assessment, 'the reading came back anyway');
    assert.equal(calls.length, 1, 'the model was still called once');
    assert.equal(warned.length, 1, 'the failed write was logged once, not swallowed');
    assert.match(warned[0], /counter write failed/);
    assert.equal(writes.length, 1);
    assert.equal(writes[0].key, demoCounterKey());
  } finally {
    console.warn = originalWarn;
    restore();
  }
});

test('the counter is read once per ten seconds, not once per request', async () => {
  const { env } = envWith();
  const reads = [];
  const inner = env.HOMZ_KV.get;
  env.HOMZ_KV.get = async (key) => { reads.push(key); return inner(key); };
  const calls = [];
  const restore = stubFetch(calls);
  try {
    for (let i = 0; i < 5; i += 1) {
      const response = await onRequestPost({ request: request({ intake: { story: 'sore throat and fever for three days', age: '18-64', duration: 'd2', severity: 6 } }), env });
      assert.equal(response.status, 200);
    }
    assert.equal(reads.length, 1, 'the count was read ' + reads.length + ' times for 5 requests');
    assert.equal(calls.length, 5, 'every request still reached the model');
  } finally {
    restore();
  }
});

test('the reading notice is in the language of the page that asked', async () => {
  const { env } = envWith();
  const calls = [];
  const restore = stubFetch(calls);
  try {
    const ar = await (await onRequestPost({ request: request({ lang: 'ar', intake: { story: 'التهاب في الزور وسخونية من تلات أيام', age: '18-64', duration: 'd2', severity: 6 } }), env })).json();
    const en = await (await onRequestPost({ request: request({ lang: 'en', intake: { story: 'sore throat and fever for three days', age: '18-64', duration: 'd2', severity: 6 } }), env })).json();
    assert.match(ar.notice, /مفيش حاجة عنك اتخزنت/);
    assert.match(en.notice, /nothing about you was stored/);
    assert.ok(!/\d/.test(ar.notice), 'the Arabic notice carries no digits');
  } finally {
    restore();
  }
});
