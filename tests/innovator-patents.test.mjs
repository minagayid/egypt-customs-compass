import test from 'node:test';
import assert from 'node:assert/strict';
import { lookupSources } from '../functions/_lib/innovator-sources.mjs';

test('the patent topic search never calls Google Patents or The Lens', async () => {
  /* Google's robots rules disallow its search paths and its terms forbid
     automated access that violates them, so the page links it for a person and
     the code does not call it. This is the assertion that keeps it that way. */
  const called = [];
  const fetcher = async (url) => {
    called.push(url.hostname);
    if (/^(?:patents\.google\.com|(?:.*\.)?lens\.org)$/.test(url.hostname)) throw new Error('Manual providers must not be called');
    return new Response(JSON.stringify({}), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  const out = await lookupSources('solar panel soiling', {}, fetcher, { publicPatentOnly: true });
  assert.deepEqual(called, []);
  assert.deepEqual(out.patents, []);
});

test('without a key the box says not configured and invents nothing', async () => {
  const out = await lookupSources('solar panel soiling', {}, async () => assert.fail('no provider may be called'), { publicPatentOnly: true });
  assert.deepEqual(out.patents, []);
  const ops = out.sources.find((s) => s.id === 'epo-ops');
  assert.equal(ops.status, 'not_configured');
  assert.equal(ops.reason, 'free_credentials_required');
  assert.equal(ops.count, 0);
});

test('with the free-only opt-in the register is asked, and only US and EP publications come back', async () => {
  const env = { EPO_OPS_KEY: 'id', EPO_OPS_SECRET: 'secret', EPO_OPS_FREE_ONLY: 'true' };
  const seen = [];
  const fetcher = async (url) => {
    seen.push(url.hostname);
    if (url.pathname.endsWith('/accesstoken')) {
      return new Response(JSON.stringify({ access_token: 'tok' }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    assert.match(String(url), /ops\.epo\.org\/3\.2\/rest-services\/published-data\/search\/biblio/);
    return new Response(JSON.stringify({ 'ops:world-patent-data': { 'ops:biblio-search': { '@total-result-count': '0' } } }),
      { status: 200, headers: { 'content-type': 'application/json' } });
  };
  const out = await lookupSources('solar panel soiling', env, fetcher, { publicPatentOnly: true });
  assert.deepEqual(seen, ['ops.epo.org', 'ops.epo.org']);
  assert.equal(out.sources.find((s) => s.id === 'epo-ops').status, 'ok');
  assert.deepEqual(out.patents, []);
});

test('the papers response tells the reader patents were not covered and where to go', async () => {
  const { searchPapers, validatePaperSearch } = await import('../functions/_lib/innovator-papers.mjs');
  const json = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  const data = await searchPapers(validatePaperSearch({ query: 'solar panel cleaning brush' }), async (url) => {
    if (url.hostname === 'api.crossref.org') return json({ status: 'ok', message: { 'total-results': 0, items: [] } });
    if (url.hostname === 'export.arxiv.org') return new Response('<feed></feed>', { status: 200, headers: { 'content-type': 'application/atom+xml' } });
    return json({ results: [], meta: { count: 0 } });
  });
  assert.equal(data.patents.status, 'not_searched');
  assert.match(data.patents.note, /Patents are not searched on this page/);
  assert.match(data.patents.note, /the panel above carries your query into the public registers/);
  assert.doesNotMatch(data.patents.note, /a free patent register API needs a registered key/,
    'a free register does not need a key; what it needs is a route that does not misrepresent us');
  assert.doesNotMatch(data.patents.note, /cannot get without a key/,
    'the page can read patents by number; the missing thing is a topic search');
  assert.doesNotMatch(data.patents.note, /the automated routes to the registers need a registered key/,
    'the reason is stated once, in the panel next to the links');
  assert.match(data.patents.note, /Crossref, OpenAlex, arXiv, DataCite, Semantic Scholar and Europe PMC/);
});
