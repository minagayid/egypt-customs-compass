import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequest } from '../functions/api/innovator/sources.js';
import { lookupSources, normalizeOps, validateSourceQuery } from '../functions/_lib/innovator-sources.mjs';

const query = 'photovoltaic solar panel dust cleaning rotating brush';
const cr = (items) => ({status: 'ok', message: {items}});
const json = (x, status = 200) => Response.json(x, {status});
const wrap = (count, docs) => ({'ops:world-patent-data': {'ops:biblio-search': {
  '@total-result-count': String(count), 'ops:search-result': {'exchange-documents': docs},
}}});
const doc = (country, serial, kind, date) => ({'@country':country, '@doc-number':serial, '@kind':kind,
  'bibliographic-data': { 'invention-title': [{'@lang':'de', '$':'Reinigung'}, {'@lang':'en', '$':'Cleaning machine'}],
    'publication-reference': {'document-id': {'@document-id-type':'docdb', kind: {'$':kind}, date: {'$':date}}} },
});

test('only bounded public keyword JSON is accepted; reject raw-brief fields, URLs, script and multiline prose', async () => {
  assert.equal(validateSourceQuery({query: '  ألواح   شمسية  '}), 'ألواح شمسية');
  for (const body of [{query, brief: 'do not disclose'}, {brief: query}, {query: ['panel']}, {query: 'https://example.com/x'},
    {query: 'panel\ncleaning'}, {query:'solar panel cleaning brush'}, {query:'<script>'}, {query: 'one two three four five six seven eight nine'}, {query:'a'.repeat(101)}]) {
    assert.equal(validateSourceQuery(body), null);
    const res = await onRequest({request: new Request('https://example.test/api/innovator/sources', {
      method:'POST', headers:{'content-type':'application/json'},body:JSON.stringify(body),
    })});
    assert.equal(res.status, body.query?.length > 700 ? 413 : 400);
  }
  assert.equal((await onRequest({request:new Request('https://example.test/api/innovator/sources')})).status, 405);
  const oversized = await onRequest({request: new Request('https://example.test/api/innovator/sources', {
    method:'POST', headers:{'content-type':'application/json'},body:JSON.stringify({query:'x'.repeat(1000)}),
  })});
  assert.equal(oversized.status, 413);
});

test('papers dedupe by canonical DOI; failures and not-configured remain separate from zero matches', async () => {
  const reqs = [];
  const data = await lookupSources(query, {}, async (url, init) => {
    reqs.push(url.hostname);
    assert.equal(init.redirect, 'manual', 'the Workers runtime throws on the error mode');
    assert.equal(url.searchParams.get('search') ?? url.searchParams.get('query.bibliographic'), query);
    assert.equal(init.headers.authorization, undefined);
    if (url.hostname === 'api.crossref.org') return json(cr([{DOI:'10.1000/ABC',title:['<i>PV research</i>'], type:'journal-article',published:{'date-parts':[[2025,4]]},URL:'javascript:invalid()'}]));
    return json({results:[{doi:'https://doi.org/10.1000/abc',display_name:'Same paper',type:'article',publication_date:'2025-04-17'},{doi:'https://doi.org/10.1000/pct',display_name:'Patent is not a paper',type:'patent',publication_date:'2025-04-17'}]});
  });
  assert.deepEqual(reqs.sort(), ['api.crossref.org', 'api.openalex.org']);
  assert.equal(data.papers.length, 1);
  assert.deepEqual(data.papers[0],{id:'doi:10.1000/abc', number:'10.1000/abc', title:'PV research', source:'Crossref',
    date:'2025-04',url:'https://doi.org/10.1000/abc',type:'journal-article'});
  /* No fixed pilot set is mixed in any more: seven rows with a number and a title
     are not coverage, and the answer says the patent register is not configured
     instead of dressing a placeholder as a result. */
  assert.deepEqual(data.patents, []);
  assert.equal(data.sources[0].status, 'not_configured');
  const unrelated = await lookupSources('quantum cryptography', {}, async url => url.hostname === 'api.crossref.org'
    ? json({},429) : json({results:[]}));
  assert.deepEqual(unrelated.patents, []);
  assert.deepEqual(unrelated.sources.map(x=>[x.id,x.status,x.count,x.reason]),[
    ['epo-ops','not_configured',0,'free_credentials_required'],
    ['crossref','failed',0,'rate_limited'], ['openalex','ok',0,undefined],
  ]);
});

test('a redirect is refused by name instead of being followed or read as zero', async () => {
  const data = await lookupSources(query, {}, async (url) => {
    if (url.hostname === 'api.crossref.org') return new Response('', { status: 302, headers: { location: 'https://example.test/x' } });
    return json({ results: [] });
  });
  const crossref = data.sources.find((s) => s.id === 'crossref');
  assert.equal(crossref.status, 'failed');
  assert.equal(crossref.reason, 'redirect');
});

test('OPS normalizes single or repeated exchange records, keeps a publication pair and rejects broken envelopes', () => {
  const ep = doc('EP','3817222','B1','20231213');
  const us = doc('US','11738448','B2','20230829');
  assert.deepEqual(normalizeOps(wrap(5,[{'exchange-document':ep},{'exchange-document':[us,doc('EP','3822442','A1','20231112'),
    doc('WO','3456112','A2','20230601'),doc('CN','123456789','B','20230601')]}])).map(x=>x.number),['EP3817222B1','US11738448B2','EP3822442A1']);
  assert.equal(normalizeOps(wrap(1, {'exchange-document':ep}))[0].title,'Cleaning machine');
  assert.deepEqual(normalizeOps(wrap(0)), []);
  assert.throws(()=>normalizeOps(wrap(3)),/invalid_response/);
  assert.throws(()=>normalizeOps({}),/invalid_response/);
});

test('configured free OPS sends key only to OPS token host, uses Bearer; a refused key is not zero', async () => {
  const env = {EPO_OPS_KEY:'mock-id',EPO_OPS_SECRET:'mock-secret',EPO_OPS_FREE_ONLY:'true'};
  const first = await lookupSources('photovoltaic panel cleaning', env, async (url, init) => {
    if (url.hostname === 'api.crossref.org') return json(cr([]));
    if (url.hostname === 'api.openalex.org') return json({results:[]});
    assert.equal(url.hostname,'ops.epo.org');
    if (url.pathname.endsWith('/accesstoken')) {
      assert.equal(init.headers.authorization, `Basic ${btoa('mock-id:mock-secret')}`);
      assert.equal(init.body,'grant_type=client_credentials');
      assert.equal(url.search,'');
      return json({ access_token:'fake-token',expires_in:'1200' });
    }
    assert.equal(init.headers.authorization,'Bearer fake-token');
    assert.equal(url.pathname,'/3.2/rest-services/published-data/search/biblio');
    assert.equal(url.searchParams.get('Range'),'1-30');
    assert.equal(url.searchParams.get('q'), 'ta="photovoltaic" AND ta="panel" AND ta="cleaning"');
    return json(wrap(1,{'exchange-document':doc('EP','3817222','B1','20231213')}));
  });
  assert.equal(first.sources[0].status,'ok');
  /* One record: the one the register returned. Nothing local is added to it. */
  assert.equal(first.patents.length,1);
  assert.equal(first.patents[0].source,'EPO OPS');
  /* A refused key is refused at the token call. Different credentials so the
     token cache above cannot answer for it. */
  const denied = await lookupSources('metal coating', { ...env, EPO_OPS_SECRET: 'revoked-secret' },
    async (url) => url.hostname === 'ops.epo.org' ? json({},401) :
      url.hostname === 'api.crossref.org' ? json(cr([])) : json({results:[]}));
  assert.equal(denied.sources[0].status,'failed');
  assert.equal(denied.sources[0].reason,'key_refused');
  assert.equal(denied.patents.length,0);
  /* A key the register accepts, but a search it then refuses, is a different
     fault and keeps its own reason. */
  const refusedSearch = await lookupSources('metal coating', { ...env, EPO_OPS_SECRET: 'second-secret' },
    async (url) => url.hostname !== 'ops.epo.org' ? json({results:[]})
      : url.pathname.endsWith('/accesstoken') ? json({access_token:'other-token',expires_in:'1200'}) : json({},401));
  assert.equal(refusedSearch.sources[0].status,'failed');
  assert.equal(refusedSearch.sources[0].reason,'access_denied');
});

test('Public topic endpoint stays offline without free-only opt-in, even with credentials', async () => {
  const out = await lookupSources('passive cooling', {EPO_OPS_KEY:'fixture',EPO_OPS_SECRET:'fixture'},
    async () => assert.fail('no provider may be called'), {publicPatentOnly:true});
  assert.deepEqual(out.patents, []);
  assert.deepEqual(out.sources.map(s=>[s.id,s.status]), [['epo-ops','not_configured']]);
});

test('three public terms normalize without dropping a term and a fourth is refused before provider access', async () => {
  assert.equal(validateSourceQuery({query:' Photovoltaic   dust cleaning '}), 'Photovoltaic dust cleaning');
  const env = {EPO_OPS_KEY:'a', EPO_OPS_SECRET:'b', EPO_OPS_FREE_ONLY:'true'};
  const tooLong = 'solar panel cleaning brush';
  const direct = await lookupSources(tooLong, env, async () => assert.fail('no provider'), {publicPatentOnly:true});
  assert.equal(direct.sources[0].reason, 'public_keywords_required');
  const reply=await onRequest({request:new Request('https://example.test/api/innovator/sources', {
    method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({query:tooLong})
  }),env});
  assert.equal(reply.status, 400);
  assert.match((await reply.json()).message, /up to 3 short public/);
});

test('public patent display cap and metadata-only provenance are truthful; a provider limit stays a distinct outcome', async () => {
  const env = {EPO_OPS_KEY:'public-fixture-id', EPO_OPS_SECRET:'fixture-secret', EPO_OPS_FREE_ONLY:'true'};
  const inspect = [];
  const data = await lookupSources('solar panel cleaning', env, async (url, init) => {
    inspect.push(url.hostname);
    if (url.pathname.endsWith('/accesstoken')) return json({access_token:'fixture-token'});
    assert.equal(init.headers.authorization,'Bearer fixture-token');
    assert.equal(url.searchParams.get('q'),'ta="solar" AND ta="panel" AND ta="cleaning"');
    return json(wrap(9, {'exchange-document': Array.from({length:9},(_,i)=>doc('EP',String(4000000+i),'A1','20251219'))}));
  }, {publicPatentOnly:true});
  assert.deepEqual(inspect,['ops.epo.org','ops.epo.org']);
  assert.equal(data.patents.length, 8);
  const ops = data.sources.find(s=>s.id==='epo-ops');
  assert.equal(ops.count,9);
  assert.equal(ops.returned,8);
  assert.equal(data.patents[0].availability.state,'metadata_only');
  assert.equal(data.patents[0].availability.readable,null);
  assert.match(data.patents[0].availability.retrieved,/^\d{4}-\d{2}-\d{2}$/);
  assert.match(ops.scope,/legal status are not checked/);
  const limited = await lookupSources('solar panel cleaning',env,async url=>url.pathname.endsWith('/accesstoken')
    ?json({access_token:'fixture-token'}):json({},429), {publicPatentOnly:true});
  const limitedOps = limited.sources.find(s=>s.id==='epo-ops');
  assert.equal(limitedOps.reason,'rate_limited');
  assert.equal(limitedOps.status,'failed');

});
