import test from 'node:test';
import assert from 'node:assert/strict';
import { generateImage, imagePrompt, seedFor } from '../functions/_lib/innovator-image.mjs';
import { onRequestPost } from '../functions/api/innovator/image.js';

const concept = { title: 'Rail-mounted brush carriage', parts: ['rail', 'brush head', 'gear motor'], use: 'cleaning panels in a desert site' };

test('the prompt describes a photograph of the concept and leaves the title out', () => {
  const prompt = imagePrompt(concept);
  /* Positive description only. Flux ignores "no lettering, no labels, no text",
     and the negatives plus an isometric framing produced leader lines and
     nonsense words on the figure; a photograph needs no callouts drawn. */
  assert.match(prompt, /clean product photograph/);
  assert.match(prompt, /built from rail, brush head, gear motor/);
  assert.match(prompt, /used for cleaning panels in a desert site/);
  assert.doesNotMatch(prompt, /no lettering|no labels|no text|technical illustration|isometric/i);
  assert.equal(prompt.includes('Rail-mounted brush carriage'), false, 'the title invites a nameplate and a readout');
  assert.ok(prompt.length <= 900);
});

test('the seed is stable for the same concept', () => {
  assert.equal(seedFor('rail brush'), seedFor('rail brush'));
  assert.notEqual(seedFor('rail brush'), seedFor('rail pump'));
  assert.ok(Number.isInteger(seedFor('x')));
});

test('with the binding, the image comes back as a data URI from the model', async () => {
  const seen = [];
  const env = { WORKERS_AI_ENABLED: 'true', AI: { run: async (model, input) => { seen.push([model, input]); return { image: 'A'.repeat(800) }; } } };
  const out = await generateImage({ prompt: 'a rail with a brush on it, plain background', seed: 5 }, env);
  assert.equal(out.kind, 'workers_ai');
  assert.match(out.dataUrl, /^data:image\/jpeg;base64,A+/);
  assert.equal(seen[0][0], '@cf/black-forest-labs/flux-1-schnell');
  /* The seed is not sent: the model's schema rejects it and the call fails. */
  assert.equal('seed' in seen[0][1], false);
  assert.equal(out.seed, 5);
  assert.equal(seen[0][1].steps, 4);
});

test('without the binding no URL containing the prompt is returned', async () => {
  /* Every route is stubbed shut: this test is about the reason, not about whether
     the free doors happen to be open at the moment it runs. */
  const shut = async () => new Response('{"error":"closed"}', { status: 503, headers: { 'content-type': 'application/json' } });
  const out = await generateImage({ prompt: 'a rail with a brush on it, plain background', seed: 7, fetcher: shut }, {});
  assert.equal(out.kind, 'none');
  assert.equal(out.reason, 'no_model_binding');
  assert.equal('url' in out, false);
  assert.equal(out.seed, 7);
});

test('failed image calls keep the schematic with the reason and no external URL', async () => {
  /* Every free route stubbed shut. This test is about the reason the page is told,
     and a live fallback answering it would make the suite depend on the network. */
  const shut = async () => new Response('{"error":"closed"}', { status: 503, headers: { 'content-type': 'application/json' } });
  const used = { WORKERS_AI_ENABLED: 'true', AI: { run: async () => { throw new Error('daily allocation of 10000 neurons exceeded'); } } };
  const out = await generateImage({ prompt: 'a rail with a brush on it, plain background', fetcher: shut }, used);
  assert.equal(out.kind, 'none');
  assert.equal(out.reason, 'allowance_used');

  const broken = { WORKERS_AI_ENABLED: 'true', AI: { run: async () => { throw new Error('upstream 500'); } } };
  const bad = await generateImage({ prompt: 'a rail with a brush on it, plain background', fetcher: shut }, broken);
  assert.equal(bad.kind, 'none');
  assert.equal(bad.reason, 'model_failed');
  assert.equal('url' in bad, false);

  const empty = { WORKERS_AI_ENABLED: 'true', AI: { run: async () => ({}) } };
  const blank = await generateImage({ prompt: 'a rail with a brush on it, plain background', fetcher: shut }, empty);
  assert.equal(blank.kind, 'none');
  assert.equal(blank.reason, 'empty_image');
  assert.equal('url' in blank, false);
});

test('the route refuses anything but a concept and labels what it returns', async () => {
  const post = (body, type = 'application/json') => new Request('https://example.test/api/innovator/image', {
    method: 'POST', headers: { 'content-type': type }, body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  assert.equal((await onRequestPost({ request: post({ concept }, 'text/plain'), env: {} })).status, 415);
  assert.equal((await onRequestPost({ request: post({ brief: 'x' }), env: {} })).status, 400);
  assert.equal((await onRequestPost({ request: post({ concept: { title: 'x' } }), env: {} })).status, 400);

  const res = await onRequestPost({ request: post({ concept }), env: { WORKERS_AI_ENABLED: 'true', AI: { run: async () => ({ image: 'B'.repeat(900) }) } } });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.kind, 'workers_ai');
  assert.match(body.note, /not an engineering drawing/);
  assert.match(body.prompt, /clean product photograph/);
  assert.match(body.prompt, /rail, brush head, gear motor/);
});

test('a spent Workers AI allowance falls through to the second free route before saying no', async () => {
  const { generateImage } = await import('../functions/_lib/innovator-image.mjs');
  const calls = [];
  const fetcher = async (url) => {
    calls.push(String(url));
    return new Response(new Uint8Array(9000).fill(7), { status: 200, headers: { 'content-type': 'image/jpeg' } });
  };
  const env = { AI: { run: async () => { throw new Error('4006: you have used up your daily free allocation of 10,000 neurons'); } } };
  const out = await generateImage({ prompt: 'A pressure-assisted solid-state battery cell stack, technical illustration', seed: 3, fetcher }, env);
  assert.equal(out.kind, 'pollinations', 'the second route drew the picture');
  assert.equal(out.model, 'pollinations/flux');
  assert.match(out.dataUrl, /^data:image\/jpeg;base64,/);
  assert.ok(calls.some((u) => u.includes('image.pollinations.ai')), 'the second route was actually asked');
});

test('when both routes refuse, the answer names both rather than one vague no', async () => {
  const { generateImage } = await import('../functions/_lib/innovator-image.mjs');
  const fetcher = async () => new Response('{"error":{"message":"Free limit reached: 1 image every 45 seconds per network"}}', { status: 402, headers: { 'content-type': 'application/json' } });
  const env = { AI: { run: async () => { throw new Error('4006: you have used up your daily free allocation'); } } };
  const out = await generateImage({ prompt: 'A pressure-assisted solid-state battery cell stack, technical illustration', seed: 3, fetcher }, env);
  assert.equal(out.kind, 'none');
  assert.equal(out.reason, 'allowance_used', 'the first route reason is kept');
  assert.equal(out.second, 'model_failed', 'the Space refused too, and says so');
  assert.equal(out.third, 'queue', 'and the third route names its own limit');
  assert.ok(out.waitSeconds >= 40, 'with the wait its own limit names');
});


test('the public Space draws when Workers AI is spent, with no key and no account', async () => {
  const { generateImage } = await import('../functions/_lib/innovator-image.mjs');
  const calls = [];
  const fetcher = async (url, init) => {
    const u = String(url);
    calls.push(u);
    if (u.endsWith('/gradio_api/call/infer')) {
      assert.equal(init.method, 'POST');
      const body = JSON.parse(init.body);
      assert.equal(body.data.length, 6);
      assert.equal(body.data[3], 768);
      return new Response(JSON.stringify({ event_id: 'evt-1' }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (u.includes('/gradio_api/call/infer/evt-1')) {
      return new Response('event: complete\ndata: [{"path": "/tmp/x/image.webp", "url": "https://black-forest-labs-flux-1-schnell.hf.space/gradio_api/file=/tmp/x/image.webp", "orig_name": "image.webp"}]\n\n', { status: 200, headers: { 'content-type': 'text/event-stream' } });
    }
    return new Response(new Uint8Array(9000).fill(9), { status: 200, headers: { 'content-type': 'image/webp' } });
  };
  const env = { AI: { run: async () => { throw new Error('4006: you have used up your daily free allocation of 10,000 neurons'); } } };
  const out = await generateImage({ prompt: 'A pressure-assisted solid-state battery cell stack, technical illustration', seed: 3, fetcher }, env);
  assert.equal(out.kind, 'hf_space', 'the Space drew the picture');
  assert.equal(out.model, 'hf-space/flux-1-schnell');
  assert.match(out.dataUrl, /^data:image\/webp;base64,/);
  assert.ok(calls.some((u) => u.includes('black-forest-labs-flux-1-schnell.hf.space')), 'the Space was actually asked');
  assert.equal(calls.some((u) => u.includes('image.pollinations.ai')), false, 'the queue-limited route is not asked when the Space answers');
});


test('the Space is called with the deployment token when there is one, and without when there is not', async () => {
  const { generateImage } = await import('../functions/_lib/innovator-image.mjs');
  const auth = [];
  const fetcher = async (url, init) => {
    const u = String(url);
    if (u.endsWith('/gradio_api/call/infer')) {
      auth.push((init.headers && init.headers.authorization) || '');
      return new Response(JSON.stringify({ event_id: 'evt-2' }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (u.includes('/gradio_api/call/infer/evt-2')) {
      return new Response('event: complete\ndata: [{"url": "https://black-forest-labs-flux-1-schnell.hf.space/gradio_api/file=/tmp/x/image.webp"}]\n\n', { status: 200, headers: { 'content-type': 'text/event-stream' } });
    }
    return new Response(new Uint8Array(9000).fill(4), { status: 200, headers: { 'content-type': 'image/webp' } });
  };
  const env = { HF_TOKEN: 'hf_test', AI: { run: async () => { throw new Error('4006: you have used up your daily free allocation'); } } };
  const out = await generateImage({ prompt: 'A pressure-assisted solid-state battery cell stack, technical illustration', seed: 3, fetcher }, env);
  assert.equal(out.kind, 'hf_space');
  assert.equal(auth[0], 'Bearer hf_test', 'the token travels with the call');

  const anon = { AI: { run: async () => { throw new Error('4006: you have used up your daily free allocation'); } } };
  const again = await generateImage({ prompt: 'A pressure-assisted solid-state battery cell stack, technical illustration', seed: 3, fetcher }, anon);
  assert.equal(again.kind, 'hf_space');
  assert.equal(auth[1], '', 'with no token in the deployment, the call is anonymous rather than broken');
});
