// The route, driven end to end: a request in, a response out, through the real
// handler with the real body reader. This is the test that would have caught the
// wiring - a DOI refused by the keyword rule before any lookup could run, with the
// page left to blame the publication sources for not answering.

import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost, onRequest } from '../functions/api/innovator/papers.js';

const DOI = '10.1016/j.buildenv.2013.04.016';
const WORK = {
  status: 'ok',
  message: {
    DOI, title: ['Passive alternatives to mechanical air conditioning of building: A review'],
    type: 'journal-article', author: [{ given: 'A', family: 'Author' }],
    issued: { 'date-parts': [[2013]] }, 'container-title': ['Building and Environment'],
    'is-referenced-by-count': 12, URL: `https://doi.org/${DOI}`,
  },
};

function stubFetch(routes) {
  const real = globalThis.fetch;
  const seen = [];
  globalThis.fetch = async (url) => {
    seen.push(String(url));
    const hit = routes.find((r) => String(url).startsWith(r.match));
    if (!hit) return { ok: false, status: 404, headers: { get: () => 'application/json' }, json: async () => ({}) };
    return { ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => hit.body };
  };
  return { seen, restore: () => { globalThis.fetch = real; } };
}

const post = (body, type = 'application/json') => onRequestPost({
  request: new Request('https://atlas.example/api/innovator/papers', {
    method: 'POST', headers: { 'content-type': type }, body: JSON.stringify(body),
  }),
  env: {},
});

test('a DOI through the route comes back as its record, not as a refusal', async () => {
  const stub = stubFetch([{ match: `https://api.crossref.org/works/${DOI}`, body: WORK }]);
  try {
    const res = await post({ query: DOI });
    const body = await res.json();
    assert.equal(res.status, 200, 'not 400 public_keywords_required');
    assert.equal(body.error, undefined);
    assert.equal(body.doi, DOI);
    assert.equal(body.rows.length, 1);
    assert.equal(body.notFound, false);
    assert.ok(stub.seen.some((u) => u.includes('/works/')), 'asked Crossref for the work');
    assert.equal(stub.seen.some((u) => /patents|uspto/i.test(u)), false, 'a DOI lookup does not search patents');
  } finally { stub.restore(); }
});

test('a DOI with its slash escaped is the same DOI through the route', async () => {
  const stub = stubFetch([{ match: `https://api.crossref.org/works/${DOI}`, body: WORK }]);
  try {
    const res = await post({ query: '10.1016%2Fj.buildenv.2013.04.016' });
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.equal(body.rows.length, 1);
  } finally { stub.restore(); }
});

test('a DOI nobody holds answers notFound through the route', async () => {
  const stub = stubFetch([]);
  try {
    const res = await post({ query: '10.9999/nothing-here' });
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.equal(body.notFound, true);
    assert.equal(body.rows.length, 0);
  } finally { stub.restore(); }
});

test('the keyword rule is untouched: bare numbers are still refused', async () => {
  const stub = stubFetch([]);
  try {
    const res = await post({ query: '1234 5678' });
    const body = await res.json();
    assert.equal(res.status, 400);
    assert.equal(body.error, 'public_keywords_required');
  } finally { stub.restore(); }
});

test('a keyword search still goes to the registers as words', async () => {
  const stub = stubFetch([]);
  try {
    const res = await post({ query: 'passive cooling' });
    assert.equal(res.status, 200);
    assert.equal(stub.seen.some((u) => u.includes('/works/10.')), false, 'no DOI lookup for a phrase');
  } finally { stub.restore(); }
});

test('a body that is not JSON is refused before anything is looked up', async () => {
  const stub = stubFetch([]);
  try {
    const res = await post({ query: DOI }, 'text/plain');
    assert.equal(res.status, 415);
    assert.equal((await res.json()).error, 'json_required');
  } finally { stub.restore(); }
});

test('anything but POST is answered as a method error', async () => {
  const res = await onRequest({ request: new Request('https://atlas.example/api/innovator/papers', { method: 'GET' }), env: {} });
  assert.equal(res.status, 405);
});
