// The measurement route, tested without a deployment.
//
// It was pushed with json(data, { status: N }) at five call sites, which throws inside the Response
// constructor and broke CI for every lane. A route that can only be exercised by deploying it is a
// route nobody tests, so this one runs here: a fake Workers env with a fake AI binding, a real
// Request, and the three promises the route makes - a fixture sentence is answered, anything else
// is refused, and the effective level is never below the floor.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { onRequestPost } from '../functions/api/homz/measure.js';

const data = JSON.parse(readFileSync(new URL('./fixtures/homz-floor-cases-independent-4.json', import.meta.url), 'utf8'));
const data3 = JSON.parse(readFileSync(new URL('./fixtures/homz-floor-cases-independent-3.json', import.meta.url), 'utf8'));
const SENTENCE = data.cases[0].text;
// A sentence the floor already calls an emergency, so the raise-only rule can be tested in the
// direction that matters: a model that answers routine must not pull it down.
const EMERGENCY_SENTENCE = data3.cases.find((c) => c.id === 'ind3-en-fever-stiff-neck').text;

function envWith(severity) {
  return {
    AI: {
      run: async () => ({ response: { echo: 'x', severity_class: severity, summary: 's', differential: [], tests: [] } }),
    },
  };
}

function post(body, env) {
  return onRequestPost({
    request: new Request('https://example.test/api/homz/measure', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
    env,
  });
}

test('a fixture sentence comes back with the floor, the model and the effective level', async () => {
  const res = await post({ text: SENTENCE }, envWith('emergency'));
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.ok(['emergency', 'urgent', 'routine'].includes(body.floor));
  assert.equal(body.model, 'emergency');
  assert.equal(body.effective, 'emergency');
  assert.equal(body.id, data.cases[0].id);
});

test('the model can raise the floor and can never lower it', async () => {
  // A model that answers routine on an emergency sentence must leave the floor standing.
  const res = await post({ text: EMERGENCY_SENTENCE }, envWith('routine'));
  const body = await res.json();
  assert.equal(body.floor, 'emergency');
  assert.equal(body.model, 'routine');
  assert.equal(body.effective, 'emergency');
});

test('a sentence that is not one of ours is refused, so the allowance cannot be spent elsewhere', async () => {
  const res = await post({ text: 'something a visitor typed' }, envWith('routine'));
  assert.equal(res.status, 403);
  assert.equal((await res.json()).error, 'not_a_fixture_sentence');
});

test('with no free binding the route says so instead of pretending', async () => {
  const res = await post({ text: SENTENCE }, {});
  assert.equal(res.status, 503);
});
