// Being asked to clarify is not a try.
//
// Measured on cbe22a60: the two vague fixtures returned needs_symptom with provider null and no
// model call, and calls_today still went to 1 and 2. The allowance was taken before the floor
// checks, so a person who wrote a vague sentence and was asked what was wrong spent one of the
// fifteen for the asking. The counter now moves after the floor refusals and before the provider
// call, so a refusal that never reaches the model costs nothing, and a failed call still counts.
import test from 'node:test';
import assert from 'node:assert/strict';

import { DEMO_MODEL_CALLS_PER_DAY, demoCounterKey, onRequestPost } from '../functions/api/homz/demo-assess.js';

function envWith() {
  const store = {};
  return {
    env: {
      HOMZ_MODE: 'demo',
      HOMZ_KV: { get: async (k) => (k in store ? store[k] : null), put: async (k, v) => { store[k] = v; }, delete: async (k) => { delete store[k]; } },
      GROQ_API_KEY: 'gsk_test_key_long_enough',
    },
    store,
  };
}
const request = (body) => new Request('https://atlasworkbench.pages.dev/api/homz/demo-assess', {
  method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://atlasworkbench.pages.dev' }, body: JSON.stringify(body),
});
const reading = JSON.stringify({
  echo: 'sore throat and fever for two days', severity_class: 'routine', summary: 'sore throat with fever',
  differential: [{ condition: 'viral pharyngitis', why: 'sore throat', dangerous: false }], tests: [],
});
async function ask(env, fixtureId, lang) {
  const original = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => ({ choices: [{ message: { content: reading } }] }) });
  try {
    return await (await onRequestPost({ request: request({ fixtureId, lang }), env })).json();
  } finally { globalThis.fetch = original; }
}

test('a floor refusal does not spend one of the fifteen', async () => {
  const { env, store } = envWith();
  const key = demoCounterKey();
  const first = await ask(env, 'vague-en', 'en');
  assert.equal(first.refused, 'needs_symptom');
  assert.equal(Number(store[key] || 0), 0, 'the refusal spent a try');
  assert.equal(first.calls_today, 0, 'the page was told a try had been spent');
  const second = await ask(env, 'vague-ar', 'ar');
  assert.equal(second.refused, 'needs_symptom');
  assert.equal(Number(store[key] || 0), 0);
});

test('a real case still spends exactly one', async () => {
  const { env, store } = envWith();
  const key = demoCounterKey();
  const body = await ask(env, 'throat', 'en');
  assert.equal(body.refused, undefined, JSON.stringify(body).slice(0, 200));
  assert.equal(Number(store[key] || 0), 1);
  assert.equal(body.calls_today, 1);
  assert.ok(DEMO_MODEL_CALLS_PER_DAY > 1);
});
