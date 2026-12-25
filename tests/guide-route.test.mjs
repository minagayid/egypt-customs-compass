/**
 * The route, end to end, with a fake Workers AI binding. No key, no network, no model.
 *
 *   node --test tests/guide-route.test.mjs
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { onRequestGet, onRequestPost } from '../functions/api/innovator/guide.js';
import { runChain, workersGateway } from '../functions/_lib/innovator-provider.mjs';

const answers = JSON.parse(readFileSync(new URL('./fixtures/guide-answers-llama70b.json', import.meta.url), 'utf8'));
const requestSet = JSON.parse(readFileSync(new URL('./fixtures/guide-request-set.json', import.meta.url), 'utf8'));
const questionOf = (id) => requestSet.items.find((i) => i.id === id).question;

/* The binding answers in the shape the provider module reads: { response: "text" }. */
const envWith = (text) => ({
  AI: { run: async () => ({ response: text }) },
});

const post = async (body, env) => {
  const request = new Request('https://atlasworkbench.pages.dev/api/innovator/guide', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const response = await onRequestPost({ request, env });
  return { status: response.status, body: await response.json() };
};

test('a cited and supported answer keeps its citation, and names the model', async () => {
  const { status, body } = await post({ question: questionOf('q17') }, envWith(answers.q17));
  assert.equal(status, 200);
  assert.equal(body.status, 'attributed');
  assert.deepEqual(body.cites, [4]);
  assert.ok(body.overlap >= 0.4);
  assert.equal(body.model, '@cf/meta/llama-3.3-70b-instruct-fp8-fast');
  assert.equal(body.paragraphs.length, 6);
});

test('an answer that names a paragraph it did not use loses the citation', async () => {
  const { status, body } = await post({ question: questionOf('q08') }, envWith(answers.q08));
  assert.equal(status, 200);
  assert.equal(body.status, 'unattributed');
  assert.deepEqual(body.cites, []);
  assert.equal(body.answer, answers.q08);
  assert.equal(body.paragraphs.length, 6);
});

test('an answer with no citation is shown and marked unsourced', async () => {
  const { body } = await post({ question: questionOf('q02') }, envWith(answers.q02));
  assert.equal(body.status, 'unsourced');
  assert.deepEqual(body.cites, []);
});

test('a refusal comes back as a refusal with the paragraphs', async () => {
  const { body } = await post({ question: questionOf('q14') }, envWith(answers.q14));
  assert.equal(body.status, 'refused');
  assert.deepEqual(body.cites, []);
  assert.equal(body.paragraphs.length, 6);
});

test('no binding means no answer, and it says so', async () => {
  const { status, body } = await post({ question: questionOf('q17') }, {});
  assert.equal(status, 503);
  assert.equal(body.status, 'unavailable');
  assert.equal(body.reason, 'no_model');
  assert.equal(body.paragraphs.length, 6);
});

test('a spent free allowance is reported as quota, not as a broken page', async () => {
  const env = { AI: { run: async () => { throw new Error('4006: you have used up your daily free allocation of 10,000 neurons'); } } };
  const { status, body } = await post({ question: questionOf('q17') }, env);
  assert.equal(status, 429);
  assert.equal(body.reason, 'quota');
});

test('an empty question is refused before any model is asked', async () => {
  let asked = 0;
  const env = { AI: { run: async () => { asked += 1; return { response: 'x' }; } } };
  const { status } = await post({ question: '  ' }, env);
  assert.equal(status, 400);
  assert.equal(asked, 0);
});

test('GET says how to use the route', async () => {
  const response = await onRequestGet();
  assert.equal(response.status, 405);
  const body = await response.json();
  assert.equal(body.error, 'method_not_allowed');
});

test('the guide call opens the gateway log and cache, per call', async () => {
  const calls = [];
  const env = {
    AI_GATEWAY_ID: 'atlas-prod',
    AI: { run: async (model, inputs, options) => { calls.push({ model, options }); return { response: answers.q17 }; } },
  };
  const { body } = await post({ question: questionOf('q17') }, env);
  assert.equal(body.status, 'attributed');
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].options.gateway, {
    id: 'atlas-prod',
    skipCache: false,
    collectLog: true,
    cacheTtl: 86400,
    metadata: { route: 'innovator-guide' },
  });
});

test('the shared default stays shut: no log, no cache', async () => {
  assert.deepEqual(workersGateway({}, undefined), { id: 'default', skipCache: true, collectLog: false });

  const calls = [];
  const env = { AI: { run: async (model, inputs, options) => { calls.push(options); return { response: 'text' }; } } };
  await runChain(env, [{ role: 'user', content: 'invention text that must not be logged' }], {
    order: ['workers-ai'],
    model: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    maxTokens: 100,
  });
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].gateway, { id: 'default', skipCache: true, collectLog: false });
});

test('an override can open the log but cannot corrupt the gateway id', async () => {
  const gw = workersGateway({ AI_GATEWAY_ID: 'atlas-prod' }, { collectLog: true, skipCache: false, cacheTtl: 60, id: 'someone-else' });
  assert.equal(gw.id, 'atlas-prod');
  assert.equal(gw.collectLog, true);
  assert.equal(gw.skipCache, false);
  assert.equal(gw.cacheTtl, 60);
});
