// The model layer: what a prompt is built from, what shape a reply must have,
// and which provider a route reaches for. Every case here is a failure that was
// measured on the live site on 20 December 2026.
import test from 'node:test';
import assert from 'node:assert/strict';

import { imagePrompt } from '../functions/_lib/innovator-image.mjs';
import { TALK_SCHEMA, COMPOSE_SCHEMA, parseTalk, parseCompose } from '../functions/_lib/innovator-talk.mjs';
import { ask, modelReady } from '../functions/api/homz/model.mjs';
import { describeImage } from '../lib/customs/vision.mjs';

const TINY_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

test('image prompt reads a part object by its name', () => {
  const prompt = imagePrompt({
    title: 'Self-watering plant pot',
    parts: [{ name: 'pot' }, { name: 'cotton wick' }, { name: 'reservoir' }],
    use: 'indoor plants',
  });
  assert.ok(!prompt.includes('[object Object]'), prompt);
  assert.match(prompt, /pot/);
  assert.match(prompt, /cotton wick/);
  assert.match(prompt, /reservoir/);
});

test('image prompt still accepts plain strings', () => {
  const prompt = imagePrompt({ title: 'Pump alarm', parts: ['flow sensor', 'buzzer'], use: 'irrigation' });
  assert.ok(!prompt.includes('[object Object]'));
  assert.match(prompt, /flow sensor/);
});

test('the talk schema declares every field parseTalk reads', () => {
  assert.deepEqual(TALK_SCHEMA.required.sort(), ['brief', 'cited', 'missing', 'ready', 'reply']);
  assert.ok(TALK_SCHEMA.properties.brief.required.includes('problem'));
  assert.ok(COMPOSE_SCHEMA.required.includes('assembly'));
  assert.ok(COMPOSE_SCHEMA.properties.parts.items.required.includes('material'));
});

test('a talk reply still parses when it arrives as text', () => {
  const raw = '```json\n{"reply":"Which mechanism?","cited":[],"missing":["mechanism"],"ready":false,"brief":{"problem":"tipping","field":"","parts":[],"constraints":[],"users":""}}\n```';
  const parsed = parseTalk(raw);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.turn.reply, 'Which mechanism?');
  assert.deepEqual(parsed.turn.missing, ['mechanism']);
});

test('a compose reply with two parts is refused, with the counts', () => {
  const parsed = parseCompose(JSON.stringify({ title: 'x', summary: 'y', parts: [{ name: 'a' }, { name: 'b' }], assembly: ['1'], use: 'z' }));
  assert.equal(parsed.ok, false);
  assert.equal(parsed.reason, 'incomplete_invention');
  assert.equal(parsed.detail.parts, 2);
});

test('HomzDoctor reads a case with the binding and no key at all', async () => {
  const env = {
    AI: { run: async (model, inputs) => ({ response: '{"severity":"routine"}' }) },
  };
  assert.equal(modelReady(env), true);
  const out = await ask(env, [{ role: 'user', content: 'case' }]);
  assert.equal(out.provider, 'workers-ai');
  assert.match(out.content, /routine/);
});

test('a key still comes before the binding', async () => {
  const calls = [];
  const env = {
    GROQ_API_KEY: 'gsk_test_key_long_enough',
    AI: { run: async () => { calls.push('binding'); return { response: '{}' }; } },
    fetch: undefined,
  };
  // Groq is unreachable in this test, so the chain must fall through to the binding
  // rather than fail: that is the behaviour a deployment with a bad key needs.
  const out = await ask(env, [{ role: 'user', content: 'case' }]);
  assert.equal(out.provider, 'workers-ai');
  assert.deepEqual(calls, ['binding']);
});

test('no key and no binding says so', async () => {
  await assert.rejects(() => ask({}, [{ role: 'user', content: 'case' }]), (error) => error.kind === 'unconfigured');
});

test('a licence refusal is reported as terms_required, not as a bare failure', async () => {
  const env = { AI: { run: async () => ({ success: false, errors: [{ code: 5016, message: 'Model requires you to agree to the terms' }] }) } };
  const out = await describeImage(TINY_PNG, env);
  assert.equal(out.ok, false);
  assert.equal(out.cause, 'terms_required');
  assert.match(out.reason, /terms/);
});

test('a vision model that answers is used', async () => {
  const env = { AI: { run: async () => ({ description: 'an electric kettle' }) } };
  const out = await describeImage(TINY_PNG, env);
  assert.equal(out.ok, true);
  assert.equal(out.description, 'an electric kettle');
});

test('a photo the vision model calls not a product is not sent to the classifier', async () => {
  const env = { AI: { run: async () => ({ description: 'Not a product.' }) } };
  const out = await describeImage(TINY_PNG, env);
  assert.equal(out.ok, false);
  assert.equal(out.cause, 'not_a_product');
});
