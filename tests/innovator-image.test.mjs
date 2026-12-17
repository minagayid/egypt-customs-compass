import test from 'node:test';
import assert from 'node:assert/strict';
import { generateImage, imagePrompt, pollinationsUrl, seedFor } from '../functions/_lib/innovator-image.mjs';
import { onRequestPost } from '../functions/api/innovator/image.js';

const concept = { title: 'Rail-mounted brush carriage', parts: ['rail', 'brush head', 'gear motor'], use: 'cleaning panels in a desert site' };

test('the prompt is built from the concept alone and asks for no lettering', () => {
  const prompt = imagePrompt(concept);
  assert.match(prompt, /Rail-mounted brush carriage/);
  assert.match(prompt, /rail, brush head, gear motor/);
  assert.match(prompt, /no lettering, no labels, no text/);
  assert.ok(prompt.length <= 900);
});

test('the seed is stable for the same concept', () => {
  assert.equal(seedFor('rail brush'), seedFor('rail brush'));
  assert.notEqual(seedFor('rail brush'), seedFor('rail pump'));
  assert.ok(Number.isInteger(seedFor('x')));
});

test('with the binding, the image comes back as a data URI from the model', async () => {
  const seen = [];
  const env = { AI: { run: async (model, input) => { seen.push([model, input]); return { image: 'A'.repeat(800) }; } } };
  const out = await generateImage({ prompt: 'a rail with a brush on it, plain background', seed: 5 }, env);
  assert.equal(out.kind, 'workers_ai');
  assert.match(out.dataUrl, /^data:image\/jpeg;base64,A+/);
  assert.equal(seen[0][0], '@cf/black-forest-labs/flux-1-schnell');
  assert.equal(seen[0][1].seed, 5);
  assert.equal(seen[0][1].steps, 4);
});

test('without the binding the browser is handed a no-key URL instead', async () => {
  const out = await generateImage({ prompt: 'a rail with a brush on it, plain background', seed: 7 }, {});
  assert.equal(out.kind, 'pollinations');
  assert.equal(out.reason, 'no_model_binding');
  assert.match(out.url, /^https:\/\/image\.pollinations\.ai\/prompt\//);
  assert.match(out.url, /seed=7/);
  assert.equal(pollinationsUrl('a b', 3).includes('a%20b'), true);
});

test('every failed model call falls through to the no-key URL, with its reason kept', async () => {
  const used = { AI: { run: async () => { throw new Error('daily allocation of 10000 neurons exceeded'); } } };
  const out = await generateImage({ prompt: 'a rail with a brush on it, plain background' }, used);
  assert.equal(out.kind, 'pollinations');
  assert.equal(out.reason, 'allowance_used');

  /* A broken model is not a missing picture: the no-key service still draws one
     from the visitor's own address, and the reason says which attempt failed. */
  const broken = { AI: { run: async () => { throw new Error('upstream 500'); } } };
  const bad = await generateImage({ prompt: 'a rail with a brush on it, plain background' }, broken);
  assert.equal(bad.kind, 'pollinations');
  assert.equal(bad.reason, 'model_failed');
  assert.match(bad.url, /^https:\/\/image\.pollinations\.ai\/prompt\//);

  const empty = { AI: { run: async () => ({}) } };
  const blank = await generateImage({ prompt: 'a rail with a brush on it, plain background' }, empty);
  assert.equal(blank.kind, 'pollinations');
  assert.equal(blank.reason, 'empty_image');
});

test('the route refuses anything but a concept and labels what it returns', async () => {
  const post = (body, type = 'application/json') => new Request('https://example.test/api/innovator/image', {
    method: 'POST', headers: { 'content-type': type }, body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  assert.equal((await onRequestPost({ request: post({ concept }, 'text/plain'), env: {} })).status, 415);
  assert.equal((await onRequestPost({ request: post({ brief: 'x' }), env: {} })).status, 400);
  assert.equal((await onRequestPost({ request: post({ concept: { title: 'x' } }), env: {} })).status, 400);

  const res = await onRequestPost({ request: post({ concept }), env: { AI: { run: async () => ({ image: 'B'.repeat(900) }) } } });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.kind, 'workers_ai');
  assert.match(body.note, /not an engineering drawing/);
  assert.match(body.prompt, /Rail-mounted brush carriage/);
});
