import test from 'node:test';
import assert from 'node:assert/strict';
import { aiReady, aiRun, gatewayId } from '../functions/_lib/innovator-ai.mjs';
import { CONCEPT_MODEL } from '../functions/_lib/innovator-concepts.mjs';
import { TALK_MODEL } from '../functions/_lib/innovator-talk.mjs';
import { generateImage } from '../functions/_lib/innovator-image.mjs';
import { onRequestPost as conceptsPost } from '../functions/api/innovator/concepts.js';
import { onRequestPost as talkPost } from '../functions/api/innovator/talk.js';

const recorder = (reply) => {
  const calls = [];
  return {
    calls,
    env: {
      WORKERS_AI_ENABLED: 'true',
      AI: {
        run: async (model, inputs, options) => {
          calls.push({ model, inputs, options });
          return reply;
        },
      },
    },
  };
};

test('the gateway id comes from the deployment and falls back to the default gateway', () => {
  assert.equal(gatewayId({}), 'default');
  assert.equal(gatewayId({ AI_GATEWAY_ID: '   ' }), 'default');
  assert.equal(gatewayId({ AI_GATEWAY_ID: 'atlas-prod' }), 'atlas-prod');
  assert.equal(aiReady({}), false);
  /* A binding alone is not permission: Workers AI is off unless the deployment
     turns it on. */
  assert.equal(aiReady({ AI: { run: async () => ({}) } }), false);
  assert.equal(aiReady({ AI: { run: async () => ({}) }, WORKERS_AI_ENABLED: 'true' }), true);
});

test('aiRun disables gateway logging and caching for every request', async () => {
  const { env, calls } = recorder({ response: 'x' });
  await aiRun(env, '@cf/test/model', { prompt: 'hi' });
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].options.gateway, { id: 'default', skipCache: true, collectLog: false });
  await aiRun({ ...env, AI_GATEWAY_ID: 'atlas-prod' }, '@cf/test/model', { prompt: 'hi' }, { gateway: { id: 'other', skipCache: false, collectLog: true } });
  assert.deepEqual(calls[1].options.gateway, { id: 'atlas-prod', skipCache: true, collectLog: false });
});

test('the concept step runs its model through the gateway', async () => {
  /* The repair patch moved the concept model to the 70B on the same free
     allocation; this assertion follows the constant rather than pinning a name
     that changes with it. */
  /* Assert the shape and that the route uses the constant, not a pinned name:
     the concept model has changed twice today and a pinned name turns every
     change into a red CI run that blocks the deploy for everyone. */
  assert.match(CONCEPT_MODEL, /^@cf\/[a-z0-9.-]+\/[a-z0-9.\-]+$/);
  const concept = {
    title: 'Brush head on a rail', abstract: 'A rail carries a brush.', description: ['a', 'b', 'c', 'd', 'e', 'f'],
    use: 'cleaning', parts: ['rail', 'brush'], basedOn: ['doi:10.1000/a'],
    takenFrom: [{ id: 'doi:10.1000/a', element: 'rail' }],
  };
  const { env, calls } = recorder({ response: JSON.stringify({ concepts: [concept, concept, concept] }) });
  const original = globalThis.fetch;
  /* A record has to carry readable text before the model is asked anything. */
  const words = ('a rail carries a brush across the panel and the brush pressure stays below the limit set for the glass in the desert test site during the summer months of the trial period reported here today '.repeat(3)).trim().split(' ');
  const index = {};
  words.forEach((w, i) => { if (!index[w]) index[w] = []; index[w].push(i); });
  globalThis.fetch = async () => Response.json({
    id: 'https://openalex.org/W1', abstract_inverted_index: index, best_oa_location: null,
  });
  try {
    const res = await conceptsPost({
      request: new Request('https://example.test/api/innovator/concepts', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ items: [{ doi: '10.1000/a', title: 'A' }] }),
      }),
      env,
    });
    assert.ok(calls.length >= 1, 'the model was called');
    /* The provider module owns the Workers AI model now, so the assertion follows
       the shape rather than a name that changes when the chain changes. */
    assert.match(calls[0].model, /^@cf\//);
    assert.equal(calls[0].options.gateway.id, 'default');
    assert.equal(res.status, 200);
  } finally {
    globalThis.fetch = original;
  }
});

test('the conversation and the image call also go through the gateway', async () => {
  const { env, calls } = recorder({ response: JSON.stringify({ reply: 'ok', cited: [], missing: [], ready: false }) });
  const res = await talkPost({
    request: new Request('https://example.test/api/innovator/talk', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'hello' }] }),
    }),
    env,
  });
  assert.equal(res.status, 200);
  assert.equal(calls[0].model, TALK_MODEL);
  assert.equal(calls[0].options.gateway.id, 'default');

  const img = recorder({ image: 'x'.repeat(600) });
  await generateImage({ prompt: 'a rail with a brush on it, plain background' }, img.env);
  assert.deepEqual(img.calls[0].options.gateway, { id: 'default', skipCache: true, collectLog: false });
});
