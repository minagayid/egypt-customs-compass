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
    const res = await onRequestPost({ request: post({ items: [{ doi: '10.1000/a', title: 'A' }] }), env: { AI: { run: async () => ({ response: '{}' }) } } });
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
      env: { AI: { run: async () => ({ response: JSON.stringify({ concepts: [{ ...concept, basedOn: [] }, concept, concept] }) }) } },
    });
    assert.equal(refused.status, 422);
    assert.equal((await refused.json()).reason, 'too_few_sourced_concepts');

    const broken = await onRequestPost({
      request: post({ items: [{ doi: '10.1000/a', title: 'A' }] }),
      env: { AI: { run: async () => { throw new Error('model down'); } } },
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
