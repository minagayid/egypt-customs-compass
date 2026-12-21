import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost } from '../functions/api/innovator/concepts.js';

const post = (body) => new Request('https://example.test/api/innovator/concepts', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
});

const abstractOnly = async (url) => {
  if (String(url).includes('europepmc')) return Response.json({ resultList: { result: [] } });
  return Response.json({
    id: 'https://openalex.org/W1',
    abstract_inverted_index: {
      Panels: [0], were: [1], cleaned: [2], with: [3], a: [4], rotating: [5], brush: [6],
      on: [7], a: [8], rail: [9], at: [10], two: [11], litres: [12], a: [13], minute: [14],
      while: [15], the: [16], array: [17], stayed: [18], at: [19], full: [20], tilt: [21],
      and: [22], the: [23], brush: [24], pressure: [25], was: [26], kept: [27], below: [28],
      the: [29], limit: [30], set: [31], for: [32], the: [33], glass: [34], in: [35],
      the: [36], desert: [37], test: [38], site: [39], during: [40], the: [41], summer: [42],
      months: [43], of: [44], the: [45], trial: [46], period: [47], reported: [48], here: [49],
    },
    best_oa_location: null,
  });
};

const concept = {
  title: 'Brush head on a rail',
  abstract: 'A rail carries a brush across a panel.',
  description: ['Mount the rail.', 'Fit the brush.', 'Drive the rail.'],
  use: 'Cleaning panels on a desert site.',
  parts: ['rail', 'brush'],
  basedOn: ['doi:10.1000/a'],
  takenFrom: [{ id: 'doi:10.1000/a', element: 'a rail carrying a brush across a panel' }],
};

test('a bad body is refused before anything is fetched or modelled', async () => {
  const res = await onRequestPost({ request: post({ items: [] }), env: {} });
  assert.equal(res.status, 400);
  const wrongType = await onRequestPost({
    request: new Request('https://example.test/api/innovator/concepts', { method: 'POST', body: 'x' }), env: {},
  });
  assert.equal(wrongType.status, 415);
});

test('nothing readable in the selection is refused, not answered from titles', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async (url) => (String(url).includes('europepmc')
    ? Response.json({ resultList: { result: [] } })
    : Response.json({ id: 'https://openalex.org/W2', abstract_inverted_index: null, best_oa_location: null }));
  try {
    const res = await onRequestPost({ request: post({ items: [{ doi: '10.1000/a', title: 'A' }] }), env: { WORKERS_AI_ENABLED: 'true', AI: { run: async () => ({ response: '{}' }) } } });
    assert.equal(res.status, 422);
    const body = await res.json();
    assert.equal(body.reason, 'no_open_text');
    assert.equal(body.concepts.length, 0);
  } finally {
    globalThis.fetch = original;
  }
});

test('without a bound model the request says so instead of returning an empty concept list', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = abstractOnly;
  try {
    const res = await onRequestPost({ request: post({ items: [{ doi: '10.1000/a', title: 'A' }] }), env: {} });
    assert.equal(res.status, 503);
    const body = await res.json();
    assert.equal(body.error, 'ai_not_configured');
    assert.equal(body.concepts, undefined);
    assert.equal(body.sources[0].kind, 'abstract');
  } finally {
    globalThis.fetch = original;
  }
});

test('a sourced concept set comes back with its sources and its labels', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = abstractOnly;
  const env = {
    WORKERS_AI_ENABLED: 'true',
    AI: {
      run: async () => ({
        response: JSON.stringify({ concepts: [concept, { ...concept, basedOn: ['doi:10.1000/a'] }, { ...concept }] }),
      }),
    },
  };
  try {
    const res = await onRequestPost({ request: post({ items: [{ doi: '10.1000/a', title: 'A' }], field: 'a brush' }), env });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'ok');
    assert.equal(body.concepts.length, 3);
    assert.equal(body.labels.drawing, 'not_a_manufacturing_drawing');
    assert.equal(body.sources[0].doi, '10.1000/a');
  } finally {
    globalThis.fetch = original;
  }
});

test('an unsourced model answer is a refusal, and a model error is reported as one', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = abstractOnly;
  try {
    const refused = await onRequestPost({
      request: post({ items: [{ doi: '10.1000/a', title: 'A' }] }),
      env: { WORKERS_AI_ENABLED: 'true', AI: { run: async () => ({ response: JSON.stringify({ concepts: [{ ...concept, basedOn: [] }, concept, concept] }) }) } },
    });
    /* One concept passed every guard and the two repeats were dropped as
       near-duplicates. What survived is shown with a plain count instead of being
       refused: a 422 here threw away a concept that had passed every check. */
    assert.equal(refused.status, 200);
    const partial = await refused.json();
    assert.equal(partial.status, 'partial');
    assert.equal(partial.partial, true);
    assert.equal(partial.concepts.length, 2);
    assert.equal(partial.needed, 3);
    assert.match(partial.message, /2 of 3 concepts came back/);

    const broken = await onRequestPost({
      request: post({ items: [{ doi: '10.1000/a', title: 'A' }] }),
      env: { WORKERS_AI_ENABLED: 'true', AI: { run: async () => { throw new Error('model down'); } } },
    });
    assert.equal(broken.status, 502);
    assert.equal((await broken.json()).error, 'model_failed');
  } finally {
    globalThis.fetch = original;
  }
});

test('a ticked record with no readable text is named as unused, not left out silently', async () => {
  const original = globalThis.fetch;
  /* One record has an abstract, the other has nothing anywhere. */
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes('europepmc')) return Response.json({ resultList: { result: [] } });
    if (u.includes('10.1000/b')) return Response.json({ id: 'https://openalex.org/W9', abstract_inverted_index: null, best_oa_location: null });
    return abstractOnly(url);
  };
  const env = {
    WORKERS_AI_ENABLED: 'true',
    AI: { run: async () => ({ response: JSON.stringify({ concepts: [concept, concept, concept] }) }) },
  };
  try {
    const res = await onRequestPost({
      request: post({ items: [{ doi: '10.1000/a', title: 'A' }, { doi: '10.1000/b', title: 'B' }], query: 'a cooling panel' }),
      env,
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ticked, 2);
    assert.equal(body.used, 1);
    assert.equal(body.unused.length, 1);
    assert.equal(body.unused[0].doi, '10.1000/b');
  } finally {
    globalThis.fetch = original;
  }
});

test('nothing that survives every guard is still a refusal, not an empty 200', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = abstractOnly;
  const unsourced = { ...concept, basedOn: [], takenFrom: [] };
  try {
    const res = await onRequestPost({
      request: post({ items: [{ doi: '10.1000/a', title: 'A' }] }),
      env: { WORKERS_AI_ENABLED: 'true', AI: { run: async () => ({ response: JSON.stringify({ concepts: [unsourced, unsourced, unsourced] }) }) } },
    });
    assert.equal(res.status, 422);
    const body = await res.json();
    assert.equal(body.reason, 'too_few_sourced_concepts');
    assert.equal(body.concepts.length, 0);
    assert.equal(body.partial, undefined);
  } finally {
    globalThis.fetch = original;
  }
});

test('a rejected element is named in the retry, not just the rule that rejected it', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = abstractOnly;
  const good = [
    { ...concept, title: 'Rail brush', parts: ['rail', 'brush'],
      description: ['Mount the rail.', 'Fit the brush.', 'Drive the brush.'],
      use: 'Cleaning panels on a desert site.',
      takenFrom: [{ id: 'doi:10.1000/a', element: 'rotating brush on a rail' }] },
    { ...concept, title: 'Flow limiter', parts: ['nozzle', 'flow meter'],
      description: ['Measure the flow.', 'Cap it at two litres.', 'Log the pressure.'],
      use: 'Keeping the glass below its pressure limit.',
      takenFrom: [{ id: 'doi:10.1000/a', element: 'two litres a minute' }] },
    { ...concept, title: 'Tilt keeper', parts: ['tilt frame', 'sensor'],
      description: ['Sense the array angle.', 'Hold full tilt.', 'Report the angle.'],
      use: 'Keeping the array at full tilt.',
      takenFrom: [{ id: 'doi:10.1000/a', element: 'stayed at full tilt' }] },
  ];
  const invented = { ...concept, title: 'Robot arm', takenFrom: [{ id: 'doi:10.1000/a', element: 'cleaning robot' }] };
  const seen = [];
  const env = { WORKERS_AI_ENABLED: 'true', AI: { run: async (model, opts) => {
    seen.push(opts);
    return { response: JSON.stringify({ concepts: seen.length === 1 ? [invented] : good }) };
  } } };
  try {
    const res = await onRequestPost({ request: post({ items: [{ doi: '10.1000/a', title: 'A' }] }), env });
    assert.equal(res.status, 200);
    assert.equal(seen.length, 2);
    const asked = JSON.stringify(seen[1].messages);
    assert.match(asked, /cleaning robot/);
    assert.match(asked, /doi:10\.1000\/a/);
    assert.match(asked, /does not appear in the text/);
    assert.equal((await res.json()).concepts.length, 3);
  } finally {
    globalThis.fetch = original;
  }
});
