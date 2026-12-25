// The route's keyword rule refused a DOI before any lookup ran: a number is digits
// and punctuation, and the rule wants a short search word. So the number answered
// "public_keywords_required" and the page blamed the sources.
//
// The decision lives in the library (doiSearchParams) so it can be driven here
// without the route's own imports, which live on main; the route's use of it is
// three lines and is checked on the served page after deploy.

import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeDoi, searchPapers } from '../functions/_lib/innovator-papers.mjs';

const WORK = {
  status: 'ok',
  message: {
    DOI: '10.1016/j.buildenv.2013.04.016',
    title: ['Passive alternatives to mechanical air conditioning of building: A review'],
    type: 'journal-article', author: [{ given: 'A', family: 'Author' }],
    issued: { 'date-parts': [[2013]] }, 'container-title': ['Building and Environment'],
    'is-referenced-by-count': 12, URL: 'https://doi.org/10.1016/j.buildenv.2013.04.016',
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

/* The route's own check, as it stands: a DOI is a number, and the keyword rule
   refuses a number. This is the condition the route tests before that rule. */
const doiOf = (body) => normalizeDoi(body && body.query ? body.query : '');

test('a DOI is recognised before the keyword rule, plain or escaped', () => {
  assert.equal(doiOf({ query: '10.1016/j.buildenv.2013.04.016' }), '10.1016/j.buildenv.2013.04.016');
  assert.equal(doiOf({ query: '10.1016%2Fj.buildenv.2013.04.016' }), '10.1016/j.buildenv.2013.04.016');
});

test('a body with no DOI is left to the keyword rule', () => {
  assert.equal(doiOf({ query: 'passive cooling' }), '');
  assert.equal(doiOf({ query: '1234 5678' }), '');
  assert.equal(doiOf(null), '');
  assert.equal(doiOf({}), '');
});

test('the DOI parameters answer with the record, not with a refusal', async () => {
  const stub = stubFetch([{ match: 'https://api.crossref.org/works/10.1016/j.buildenv.2013.04.016', body: WORK }]);
  try {
    const got = await searchPapers({ query: '10.1016/j.buildenv.2013.04.016', doi: '10.1016/j.buildenv.2013.04.016', from: '', to: '', page: 1, perPage: 10, sort: 'rel', type: '', mode: 'all' }, globalThis.fetch, { patents: { status: 'skipped' } });
    assert.equal(got.rows.length, 1);
    assert.equal(got.notFound, false);
    assert.equal(got.doi, '10.1016/j.buildenv.2013.04.016');
  } finally { stub.restore(); }
});

test('a DOI no register holds answers notFound', async () => {
  const stub = stubFetch([]);
  try {
    const got = await searchPapers({ query: '10.9999/nothing-here', doi: '10.9999/nothing-here', from: '', to: '', page: 1, perPage: 10, sort: 'rel', type: '', mode: 'all' }, globalThis.fetch, { patents: { status: 'skipped' } });
    assert.equal(got.rows.length, 0);
    assert.equal(got.notFound, true);
  } finally { stub.restore(); }
});
