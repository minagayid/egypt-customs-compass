import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { lookupSources } from '../functions/_lib/innovator-sources.mjs';

const js = readFileSync(new URL('../atlas-pages/innovator.js', import.meta.url), 'utf8');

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
  assert.equal(data.patents.status, 'needs_key');
  assert.equal(data.patents.reason, 'no_keyless_patent_topic_source');
  assert.deepEqual(data.patents.rows, [], 'no rows are invented when the key is missing');
  assert.match(data.patents.note, /Patents are not searched on this page yet/);
  assert.match(data.patents.note, /needs an API key this deployment does not have/,
    'the reason names the key, not a vague refusal');
  assert.match(data.patents.note, /The three links above open a public register/,
    'the manual route is named in the same breath');
  assert.doesNotMatch(data.patents.note, /cannot get without a key/,
    'the page can read patents by number; the missing thing is a topic search');
  assert.doesNotMatch(data.patents.note, /the automated routes to the registers need a registered key/,
    'the reason is stated once, in the panel next to the links');
  assert.match(data.patents.note, /Crossref, OpenAlex, arXiv, DataCite, Semantic Scholar and Europe PMC/);
});

test('the panel says in one line that patents are not searched, and that the three links are the route', () => {
  const lead = js.slice(js.indexOf('var EP_LEAD = {'), js.indexOf('var epLead'));
  for (const lang of ['en', 'ar', 'es', 'de', 'fr', 'ru']) {
    assert.ok(new RegExp('\\b' + lang + ':').test(lead), 'the lead is written in ' + lang);
  }
  /* Hindi and Chinese are assigned after the literal, because the panel is built
     from three tables and adding a language should be one line in each. */
  assert.match(lead, /EP_LEAD\.hi = /, 'the lead is written in Hindi');
  assert.match(lead, /EP_LEAD\['zh-hans'\] = /, 'the lead is written in Chinese');
  /* The paragraph and the number box are the rest of the panel, and they fall
     back to English in a translated page if they are left out. */
  assert.match(js, /EP\.hi = \[/);
  assert.match(js, /EP\['zh-hans'\] = \[/);
  assert.match(js, /EPX\.hi = \{/);
  assert.match(js, /EPX\['zh-hans'\] = \{/);
  assert.match(js, /epPanel\.append\(epTitle, epLead, epIntro, epSources, epLinks, epForm\)/,
    'the line sits above the sources line, the paragraph and the links, not after them');
  assert.doesNotMatch(js, /patentFilter/,
    'the patents list is one merged list: no source filter, no control to press');
  assert.match(lead, /Not searched here/);
});

test('two registers, one row per publication, and a register waiting on a key says so', async () => {
  const { search } = await import('../functions/_lib/innovator-lib.mjs');
  const req = (q) => new Request('https://x.test/api/patent?q=' + encodeURIComponent(q));
  /* The EPO register answers with one publication; the USPTO adapter is asked too
     and, with no key in env, must come back as its own state rather than a zero. */
  const lod = {
    results: { bindings: [
      { s: { value: 'http://data.epo.org/linked-data/data/publication/EP/0501609/A1/-' }, title: { value: 'SOLID STATE BATTERY CELL' } },
    ] },
  };
  const dates = {
    results: { bindings: [
      { s: { value: 'http://data.epo.org/linked-data/data/publication/EP/0501609/A1/-' }, date: { value: '1992-09-02' } },
    ] },
  };
  const fetcher = async (url) => {
    const u = String(url);
    if (u.includes('data.epo.org')) return Response.json(u.includes('VALUES') ? dates : lod);
    throw new Error('unexpected ' + u);
  };
  const res = await search(req('solid state battery'), 'patent', fetcher, 5000, {});
  const body = await res.json();
  assert.equal(body.patents.length, 1, 'one publication, once');
  assert.ok(Array.isArray(body.patents[0].sources), 'the row carries the registers that returned it');
  const uspto = (body.sourceStatus || []).find((s) => s.source === 'USPTO Open Data Portal');
  assert.ok(uspto, 'the second register keeps its own line');
  assert.equal(uspto.state, 'needs_key', 'waiting on a key is a state, not a zero');
  assert.equal(uspto.count, 0);
  const epo = (body.sourceStatus || []).find((s) => s.source === 'EPO Linked Open Data');
  assert.equal(epo.ok, true);
  assert.equal(epo.count, 1);
});

test('a family is one row, keeping the granted number and carrying the others', async () => {
  const { search } = await import('../functions/_lib/innovator-lib.mjs');
  const req = (q) => new Request('https://x.test/api/patent?q=' + encodeURIComponent(q));
  const subject = (n) => 'http://data.epo.org/linked-data/data/publication/EP/' + n + '/A1/-';
  const lod = { results: { bindings: [
    { s: { value: subject('1111111') }, title: { value: 'Solar panel cleaning brush' } },
    { s: { value: subject('2222222') }, title: { value: 'Solar panel cleaning brush' } },
    { s: { value: subject('3333333') }, title: { value: 'Something else entirely' } },
  ] } };
  const dates = { results: { bindings: [
    { s: { value: subject('1111111') }, date: { value: '2019-05-01' } },
    { s: { value: subject('2222222') }, date: { value: '2021-02-03' } },
    { s: { value: subject('3333333') }, date: { value: '2018-01-09' } },
  ] } };
  const fetcher = async (url) => Response.json(String(url).includes('VALUES') ? dates : lod);
  const res = await search(req('solar panel cleaning brush'), 'patent', fetcher, 5000, {});
  const body = await res.json();
  assert.equal(body.patents.length, 2, 'two inventions, not three publications');
  const brush = body.patents.find((p) => /cleaning brush/i.test(p.title));
  assert.equal(brush.publicationNumber, 'EP1111111A1', 'the earliest publication stands for the family');
  assert.deepEqual(brush.alsoPublishedAs.map((x) => x.number), ['EP2222222A1'], 'the other number travels on the row');
  assert.equal(brush.familySize, 2);
});

test('the register query means the topic: a title must carry at least two of the words', async () => {
  const { lodQuery, lodTerms } = await import('../functions/_lib/innovator-lib.mjs');
  const words = lodTerms('solar panel cleaning brush'.split(' '));
  assert.deepEqual(words, ['solar', 'panel', 'cleaning', 'brush'], 'stop words dropped, four kept');
  const sparql = lodQuery('solar panel cleaning'.split(' '));
  /* One CONTAINS alone matched "CLEANING" and "Cleaning devices" of any kind; two ANDed
     together ran past sixty seconds. The pairs are what is both fast and relevant. */
  assert.match(sparql, /solar/);
  assert.match(sparql, /panel/);
  assert.match(sparql, /cleaning/);
  assert.equal((sparql.match(/&&/g) || []).length, 3, 'three pairs for three words');
  assert.match(sparql, /LIMIT 40/);
  assert.equal(lodQuery(['a', 'b']), '', 'nothing to search without a real word');
});

test('a topic is read from the register once and kept in the index, with the date it was read', async () => {
  const { search } = await import('../functions/_lib/innovator-lib.mjs');
  const req = (q) => new Request('https://x.test/api/patent?q=' + encodeURIComponent(q));
  const kept = new Map();
  const env = { ATLAS_ACCOUNTS_KV: {
    get: async (k) => (kept.has(k) ? JSON.parse(kept.get(k)) : null),
    put: async (k, v) => { kept.set(k, v); },
  } };
  let calls = 0;
  const subject = (n) => 'http://data.epo.org/linked-data/data/publication/EP/' + n + '/A1/-';
  const lod = { results: { bindings: [
    { s: { value: subject('5555555') }, title: { value: 'Solar panel cleaning apparatus' } },
  ] } };
  const dates = { results: { bindings: [
    { s: { value: subject('5555555') }, date: { value: '2020-03-04' } },
  ] } };
  /* Two registers are asked now. This test is about the EPO one: it counts only its calls, and
     the Eurasian register answers empty here so nothing of its own is kept. */
  const fetcher = async (url) => {
    if (String(url).includes('eapo.org')) return Response.json({ content: [] });
    calls += 1;
    return Response.json(String(url).includes('VALUES') ? dates : lod);
  };

  const first = await (await search(req('solar panel cleaning'), 'patent', fetcher, 5000, env)).json();
  assert.equal(first.patents.length, 1);
  assert.match(first.indexFetchedAt || '', /^\d{4}-\d{2}-\d{2}T/, 'the answer says when the rows were read, to the minute, because the page prints the time');
  assert.equal(kept.size, 1, 'the rows were kept');

  const before = calls;
  const second = await (await search(req('solar panel cleaning'), 'patent', fetcher, 5000, env)).json();
  assert.equal(second.patents.length, 1);
  assert.equal(calls, before, 'the second search does not touch the register');
});
