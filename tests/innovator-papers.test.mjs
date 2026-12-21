import test from 'node:test';
import assert from 'node:assert/strict';
import {
  arxivRow, arxivUrl, crossrefUrl, dataCiteUrl, decodeEntities, futureDated, mergeRows, openAlexUrl, orderLoadedPapers, searchPapers, validatePaperSearch,
} from '../functions/_lib/innovator-papers.mjs';

const json = (x, status = 200) => Response.json(x, { status });
const crBody = (items, total) => ({ status: 'ok', message: { items, 'total-results': total } });
const oaBody = (results, count) => ({ meta: { count }, results });
const crItem = (doi, title) => ({
  DOI: doi, title: [title], type: 'journal-article', issued: { 'date-parts': [[2021, 5, 4]] },
  'container-title': ['Solar Energy'], author: [{ family: 'Hassan' }, { given: 'A', name: 'A. Ali' }],
  'is-referenced-by-count': 12, abstract: '<jats:p>Dust cuts output.</jats:p>',
});
const oaItem = (doi, title) => ({
  doi: `https://doi.org/${doi}`, display_name: title, type: 'article', publication_date: '2021-05-04',
  cited_by_count: 3, primary_location: { source: { display_name: 'Solar Energy' } },
  best_oa_location: { pdf_url: 'https://example.test/paper.pdf', license: 'cc-by', version: 'publishedVersion' },
});

const atomBody = (entries, total) => `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xmlns:opensearch="http://a9.com/-/spec/opensearch/1.1/">
<opensearch:totalResults>${total}</opensearch:totalResults>
${entries.join('\n')}
</feed>`;

const atomEntry = (id, title, published = '2023-04-02T00:00:00Z') => `<entry>
<id>http://arxiv.org/abs/${id}v1</id>
<title>${title}</title>
<published>${published}</published>
<summary>Radiative cooling below ambient with a water-based paint.</summary>
<author><name>Nour Hassan</name></author><author><name>A. Ali</name></author>
</entry>`;

test('a search body is bounded keywords plus an optional date range; briefs and unknown keys are refused', () => {
  const ok = validatePaperSearch({ query: '  solar   panel cleaning ' });
  assert.equal(ok.query, 'solar panel cleaning');
  assert.deepEqual([ok.page, ok.perPage, ok.sort, ok.type, ok.from, ok.to], [1, 50, 'rel', '', '', '']);
  assert.equal(validatePaperSearch({ query: 'solar', from: '2015', to: '2023', sort: 'cited', type: 'journal-article' }).sort, 'cited');
  for (const bad of [
    { query: 'solar', brief: 'the secret mechanism' },
    { brief: 'solar panel cleaning' },
    { query: 'solar', from: '2024', to: '2015' },
    { query: 'solar', from: '2021-13-01' },
    { query: 'solar', page: 0 },
    { query: 'solar', page: 101 },
    { query: 'solar', perPage: 500 },
    { query: 'solar', sort: 'random' },
    { query: 'solar', type: 'patent' },
    { query: 'a'.repeat(101) },
    { query: 'solar\npanel' },
    { query: 'https://example.test/x' },
  ]) {
    assert.equal(validatePaperSearch(bad), null, JSON.stringify(bad));
  }
});

test('each provider gets its own URL: date bounds, type mapping, sort mapping and page offset', () => {
  const params = validatePaperSearch({ query: 'solar cleaning', from: '2015', to: '2023', sort: 'cited', type: 'posted-content', page: 3, perPage: 100 });
  const cr = crossrefUrl(params);
  assert.equal(cr.hostname, 'api.crossref.org');
  assert.equal(cr.searchParams.get('query.bibliographic'), 'solar cleaning');
  assert.equal(cr.searchParams.get('rows'), '100');
  assert.equal(cr.searchParams.get('offset'), '200');
  assert.equal(cr.searchParams.get('filter'), 'from-pub-date:2015-01-01,until-pub-date:2023-12-31,type:posted-content');
  assert.equal(cr.searchParams.get('sort'), 'is-referenced-by-count');

  const oa = openAlexUrl(params);
  assert.equal(oa.hostname, 'api.openalex.org');
  assert.equal(oa.searchParams.get('search'), 'solar cleaning');
  assert.equal(oa.searchParams.get('page'), '3');
  assert.equal(oa.searchParams.get('per_page'), '100');
  assert.equal(oa.searchParams.get('filter'), 'from_publication_date:2015-01-01,to_publication_date:2023-12-31,type:preprint');
  assert.equal(oa.searchParams.get('sort'), 'cited_by_count:desc');
});

test('one row per DOI, remembering both providers and keeping the open-access copy', () => {
  const { rows, duplicates } = mergeRows(
    [{ id: 'doi:10.1000/a', doi: '10.1000/a', sources: ['Crossref'], title: 'A', abstract: 'x', oa: null }],
    [{ id: 'doi:10.1000/a', doi: '10.1000/a', sources: ['OpenAlex'], title: 'A', abstract: '', oa: { url: 'https://example.test/a.pdf' } },
      { id: 'doi:10.1000/b', doi: '10.1000/b', sources: ['OpenAlex'], title: 'B', abstract: '', oa: null }],
  );
  assert.equal(rows.length, 2);
  assert.equal(duplicates, 1);
  assert.deepEqual(rows[0].sources, ['Crossref', 'OpenAlex']);
  assert.equal(rows[0].oa.url, 'https://example.test/a.pdf');
  assert.equal(rows[1].id, 'doi:10.1000/b');
});

test('arXiv is a keyless source: its Atom entries become rows with their own ids', async () => {
  const params = validatePaperSearch({ query: 'passive radiative cooling paint' });
  const url = arxivUrl(params);
  assert.equal(url.hostname, 'export.arxiv.org');
  assert.equal(url.searchParams.get('search_query'), 'all:passive AND all:radiative AND all:cooling AND all:paint');

  const row = arxivRow(atomEntry('2304.01234', 'Cooling paint on steel').replace(/<entry>|<\/entry>/g, ''));
  assert.equal(row.id, 'arxiv:2304.01234');
  assert.equal(row.doi, '', 'a preprint without a DOI is still a record');
  assert.equal(row.title, 'Cooling paint on steel');
  assert.equal(row.year, '2023');
  assert.equal(row.author, 'Nour Hassan');
  assert.equal(row.authorCount, 2);
  assert.equal(row.url, 'https://arxiv.org/abs/2304.01234');
  assert.equal(arxivRow('<entry></entry>'), null);

  const data = await searchPapers(params, async (u) => {
    if (u.hostname === 'export.arxiv.org') return new Response(atomBody([atomEntry('2304.01234', 'Cooling paint on steel')], 1), { headers: { 'content-type': 'application/atom+xml' } });
    if (u.hostname === 'api.crossref.org') return json({}, 429);
    return json({}, 429);
  });
  assert.equal(data.rows.length, 1, 'the page still answers from arXiv when both other sources throttle');
  assert.deepEqual(data.sources.map((s) => [s.id, s.status]),
    [['crossref', 'failed'], ['openalex', 'failed'], ['arxiv', 'ok'], ['datacite', 'failed'],
      ['semanticscholar', 'failed'], ['europepmc', 'failed']]);
});

test('OpenAlex 429 is not retried and preserves available results from other providers', async () => {
  let calls = 0;
  const data = await searchPapers(validatePaperSearch({ query: 'cooling paint' }), async (u) => {
    if (u.hostname === 'api.openalex.org') { calls += 1; return json({}, 429); }
    if (u.hostname === 'export.arxiv.org') return new Response(atomBody([atomEntry('2304.01234', 'Cooling paint on steel')], 1), { headers: { 'content-type': 'application/atom+xml' } });
    return json({}, 429);
  });
  assert.equal(calls, 1);
  assert.equal(data.rows.length, 1);
  assert.equal(data.sources.find((s) => s.id === 'openalex').reason, 'rate_limited');
});

test('registry entities are decoded once, however many times they were encoded', async () => {
  assert.equal(decodeEntities('Journal of Materials Science &amp; Technology'), 'Journal of Materials Science & Technology');
  assert.equal(decodeEntities('Journal of Materials Science &amp;amp;amp; Technology'), 'Journal of Materials Science & Technology', 'triple-encoded still comes out as one ampersand');
  assert.equal(decodeEntities('Caf&#233; &lt;b&gt;bold&lt;/b&gt;'), 'Café <b>bold</b>');
  assert.equal(decodeEntities('&amp;#38;'), '&');
  assert.equal(decodeEntities(null), '');

  const data = await searchPapers(validatePaperSearch({ query: 'soiling' }), async (u) => {
    if (u.hostname === 'api.crossref.org') {
      return json(crBody([{ ...crItem('10.1000/ent', 'Panel &amp;amp; glass'), 'container-title': ['Journal of Materials Science &amp;amp;amp; Technology'] }], 1));
    }
    if (u.hostname === 'export.arxiv.org') return new Response(atomBody([], 0), { headers: { 'content-type': 'application/atom+xml' } });
    return json(oaBody([], 0));
  });
  assert.equal(data.rows[0].title, 'Panel & glass');
  assert.equal(data.rows[0].journal, 'Journal of Materials Science & Technology', 'the card can escape this once and show one ampersand');
});

test('a record whose registry date is decades ahead is left out and counted, not shown', async () => {
  const params = validatePaperSearch({ query: 'solar dryer' });
  const items = [
    crItem('10.1000/now', 'A solar dryer with a chimney'),
    { ...crItem('10.1000/far', 'Consumers buying behaviour towards local food'), issued: { 'date-parts': [[2116, 4, 1]] } },
    { ...crItem('10.1000/near', 'A dryer controller'), issued: { 'date-parts': [[2028, 2, 1]] } },
  ];
  const fetcher = async (url) => (String(url).includes('openalex')
    ? json(oaBody([], 0))
    : json(crBody(items, 3)));
  const out = await searchPapers(params, fetcher);
  assert.deepEqual(out.rows.map((r) => r.doi), ['10.1000/now'], 'only the plausible record is shown');
  assert.equal(out.futureDropped, 2, 'the dropped ones are counted, not hidden');

  assert.equal(futureDated({ year: '2116' }, new Date('2026-12-17T00:00:00Z')), true);
  assert.equal(futureDated({ year: '2027' }, new Date('2026-12-17T00:00:00Z')), false, 'next year is a normal in-press date');
  assert.equal(futureDated({ year: '' }), false);
});

test('a page carries each source own total and its own status; a failure never reads as zero results', async () => {
  const seen = [];
  const data = await searchPapers(validatePaperSearch({ query: 'solar' }), async (url) => {
    seen.push(url.hostname);
    if (url.hostname === 'api.crossref.org') {
      return json(crBody([crItem('10.1000/ABC', '<i>Panel</i> soiling'), crItem('10.1000/xyz', 'Second')], 1842));
    }
    if (url.hostname === 'export.arxiv.org') return new Response(atomBody([atomEntry('2304.01234', 'Cooling paint on steel')], 41), { headers: { 'content-type': 'application/atom+xml' } });
    return json(oaBody([oaItem('10.1000/abc', 'Panel soiling'), oaItem('10.1000/new', 'Only here')], 913));
  });
  assert.deepEqual(seen.sort(), ['api.crossref.org', 'api.datacite.org', 'api.openalex.org', 'export.arxiv.org']);
  assert.deepEqual(data.sources.map((s) => [s.id, s.status, s.count, s.returned]), [
    ['crossref', 'ok', 1842, 2],
    ['openalex', 'ok', 913, 2],
    ['arxiv', 'ok', 41, 1],
    ['datacite', 'failed', 0, 0],
  ], 'a working OpenAlex means the fallback is never asked');
  assert.equal(data.rows.length, 4, 'the shared DOI appears once, the preprint is its own record');
  assert.equal(data.duplicates, 1);
  assert.equal(data.rows[0].title, 'Panel soiling');
  assert.deepEqual(data.rows[0].sources, ['Crossref', 'OpenAlex']);
  assert.equal(data.rows[0].author, 'Hassan');
  assert.equal(data.rows[0].abstract, 'Dust cuts output.');
  /* Patents have their own box on the same page, behind a free EPO OPS key. They
     are not merged into these results, and the note says so and where to go. */
  assert.deepEqual(data.patents, {
    status: 'not_searched',
    reason: 'no_keyless_patent_topic_source',
    note: 'Patent coverage is the one thing this page cannot get without a key: the free patent register needs a registered key, and this page does not have one yet. These results are open publication data: Crossref, OpenAlex, arXiv, DataCite, Semantic Scholar and Europe PMC.',
  });

  const partial = await searchPapers(validatePaperSearch({ query: 'solar' }), async (url) => {
    if (url.hostname === 'api.crossref.org') return json({}, 429);
    if (url.hostname === 'export.arxiv.org') return new Response(atomBody([], 0), { headers: { 'content-type': 'application/atom+xml' } });
    return json(oaBody([oaItem('10.1000/only', 'Only')], 1));
  });
  assert.deepEqual(partial.sources.map((s) => [s.id, s.status, s.reason, s.count]), [
    ['crossref', 'failed', 'rate_limited', 0],
    ['openalex', 'ok', undefined, 1],
    ['arxiv', 'ok', undefined, 0],
    ['datacite', 'failed', 'invalid_response', 0],
  ]);
  assert.equal(partial.rows.length, 1);
  assert.equal(partial.hasMore, false, 'one row and a total of one means there is no next page');

  const dead = await searchPapers(validatePaperSearch({ query: 'solar' }), async () => json({}, 500));
  assert.equal(dead.rows.length, 0);
  assert.equal(dead.hasMore, false);
  /* Five when every source is dead, because OpenAlex answering nothing is exactly
     the condition that asks the fallback. */
  assert.deepEqual(dead.sources.map((s) => s.status),
    ['failed', 'failed', 'failed', 'failed', 'failed', 'failed']);
});

test('arXiv is asked in the terms the page offers, not one loose match', async () => {
  const { arxivUrl } = await import('../functions/_lib/innovator-papers.mjs');
  const plain = new URL(arxivUrl({ query: 'mango dryer', page: 1, perPage: 50 }));
  assert.match(plain.searchParams.get('search_query'), /all:mango AND all:dryer/);
  assert.equal(plain.searchParams.get('sortBy'), 'relevance');

  const dated = new URL(arxivUrl({ query: 'mango dryer', page: 1, perPage: 50, from: '2020-01-01', to: '2024-12-31', sort: 'old' }));
  assert.match(dated.searchParams.get('search_query'), /submittedDate:\[202001010000 TO 202412312359\]/);
  assert.equal(dated.searchParams.get('sortBy'), 'submittedDate');
  assert.equal(dated.searchParams.get('sortOrder'), 'ascending');

  const titled = new URL(arxivUrl({ query: 'mango dryer', page: 1, perPage: 50, mode: 'title' }));
  assert.match(titled.searchParams.get('search_query'), /^ti:mango AND ti:dryer/);
});

test('the chosen dates apply to every row, boundary day included and undated rows counted', async () => {
  const { applyDateWindow } = await import('../functions/_lib/innovator-papers.mjs');
  const rows = [
    { date: '2020-12-31', title: 'cutoff day' },
    { date: '2021-01-01', title: 'one day later' },
    { date: '2020', title: 'year only, inside' },
    { date: '', title: 'no date' },
    { date: '2019-05-01', title: 'before' },
  ];
  const out = applyDateWindow(rows, { from: '2019-01-01', to: '2020-12-31' });
  const titles = out.rows.map((r) => r.title);
  assert.ok(titles.includes('cutoff day'), 'a record dated the cutoff day stays');
  assert.ok(titles.includes('year only, inside'), 'a year-only date inside the window stays');
  assert.ok(!titles.includes('one day later'), 'one day past the cutoff is dropped');
  assert.ok(!titles.includes('no date'), 'an undated record is not shown as inside a window');
  assert.equal(out.dateDropped, 1);
  assert.equal(out.noDateDropped, 1);

  const none = applyDateWindow(rows, {});
  assert.equal(none.rows.length, rows.length, 'with no window nothing is dropped');
});

test('a provider that ignores the date cannot leak a record past the cutoff', async () => {
  /* arXiv is asked for a date range, and here it answers with a 2026 entry anyway,
     which is what the live register did under a 2020 cutoff. The combined filter
     has to hold whatever the provider does. */
  const data = await searchPapers(validatePaperSearch({ query: 'solar', to: '2020-12-31' }), async (u) => {
    if (u.hostname === 'export.arxiv.org') {
      return new Response(atomBody([
        atomEntry('2012.00001', 'Inside the window', '2020-12-31T00:00:00Z'),
        atomEntry('2601.00002', 'Past the cutoff', '2026-11-08T00:00:00Z'),
      ], 2), { headers: { 'content-type': 'application/atom+xml' } });
    }
    return json({}, 429);
  });
  const dates = data.rows.map((r) => r.date);
  assert.ok(dates.includes('2020-12-31'), 'the cutoff day stays');
  assert.ok(!dates.some((d) => d > '2020-12-31'), 'nothing after the cutoff is shown');
  assert.equal(data.dateDropped, 1);
});


const dcItem = (id, title, date, kind = 'JournalArticle') => ({
  type: 'dois', attributes: {doi:'10.99999/' + id, titles:[{title}],
    publicationYear:2020, dates:date ? [{dateType:'Issued',date}] : [],
    types:{resourceTypeGeneral:kind}, creators:[{name:'A. Engineer'}], citationCount:2},
});

test('DataCite lists bounded title metadata with documented sorting and no key', () => {
  const url = dataCiteUrl(validatePaperSearch({query:'solar panel', mode:'title', from:'2019', to:'2020-12-31',
    sort:'cited',type:'journal-article',page:3,perPage:20}));
  assert.equal(url.hostname,'api.datacite.org');
  assert.equal(url.searchParams.get('query'),'titles.title:("solar" AND "panel") AND publicationYear:[2019 TO 2020]');
  assert.equal(url.searchParams.get('resource-type-id'),'journal-article');
  assert.equal(url.searchParams.get('sort'),'-citation-count');
  assert.equal(url.searchParams.get('page[number]'),'3');
  assert.equal(url.searchParams.get('page[size]'),'20');
  assert.equal(url.searchParams.has('api_key'),false);
});

test('DataCite survives other source outages without dropping strict title/date boundaries or inventing attribution', async () => {
  const params=validatePaperSearch({query:'solar panel',mode:'title',from:'2020-01-01',to:'2020-12-30',type:'journal-article'});
  const out=await searchPapers(params, async (url, opts)=>{
    assert.equal(Object.hasOwn(opts.headers,'Authorization'),false);
    if (url.hostname !== 'api.datacite.org') return json({},503);
    return json({meta:{total:12},data:[
      dcItem('hit','Solar-panel calibration','2020-12-30'),
      dcItem('late','Solar panel safety','2020-12-31'),
      dcItem('nodate','Solar panel maintenance',null),
      dcItem('other','Solarium panel','2020-10-20'),
      dcItem('wrongtype','Solar panel array','2020-10-20','Dataset'),
    ]});
  });
  assert.deepEqual(out.rows.map((r)=>r.id),['doi:10.99999/hit']);
  assert.equal(out.rows[0].url,'https://doi.org/10.99999/hit');
  assert.deepEqual(out.rows[0].sources,['DataCite']);
  assert.equal(out.rows[0].abstract,'');
  assert.equal(out.rows[0].oa,null);
  assert.equal(out.rows[0].date,'2020-12-30');
  assert.equal(out.impreciseDateDropped,1);
  assert.equal(out.titleDropped,1);
  assert.equal(out.patents.status,'not_searched');
  assert.deepEqual(out.sources.map((v)=>[v.id,v.status]),[['crossref','failed'],['openalex','failed'],['arxiv','ok'],['datacite','ok'],
      ['semanticscholar','failed'],['europepmc','failed']]);
});

test('DataCite duplicate preserves Crossref identity and discloses disjoint dates without selecting one', async () => {
  const params=validatePaperSearch({query:'solar panel'});
  const out=await searchPapers(params,async (url)=>{
    if(url.hostname==='api.crossref.org') return json(crBody([crItem('10.99999/shared','Solar panel')],1));
    if(url.hostname==='api.datacite.org') return json({meta:{total:1},data:[dcItem('shared','Solar panel revised','2020-12-30')]});
    return json({},503);
  });
  assert.equal(out.duplicates,1);
  assert.equal(out.rows.length,1);
  assert.deepEqual(out.rows[0].sources,['Crossref','DataCite']);
  assert.equal(out.rows[0].source,'Crossref');
  assert.equal(out.rows[0].date,'');
  assert.equal(out.rows[0].year,'');
  assert.equal(out.rows[0].dateStatus,'conflicting');
  assert.deepEqual(out.rows[0].dateSources,[]);
  assert.deepEqual(out.rows[0].dateEvidence,[
    {source:'Crossref',date:'2021-05-04'}, {source:'DataCite',date:'2020-12-30'},
  ]);
});

test('a year-only Crossref duplicate cannot hide an exact matching OpenAlex DOI in June', async () => {
  const doi = '10.99999/precision';
  const title = 'Solar panel calibration';
  const params = validatePaperSearch({query:'solar panel',mode:'title',from:'2020-06-01',to:'2020-06-30'});
  const fetcher = (withCrossref) => async (url) => {
    if (url.hostname === 'api.crossref.org') return json(crBody(withCrossref ? [
      {...crItem(doi,title),issued:{'date-parts':[[2020]]}},
    ] : [], withCrossref ? 1 : 0));
    if (url.hostname === 'api.openalex.org') return json(oaBody([
      {...oaItem(doi,title),publication_date:'2020-06-04'},
    ],1));
    return json({},503);
  };
  const alone = await searchPapers(params,fetcher(false));
  const merged = await searchPapers(params,fetcher(true));
  assert.deepEqual(merged.rows.map((r)=>r.id),alone.rows.map((r)=>r.id));
  assert.equal(merged.rows.length,1);
  assert.equal(merged.duplicates,1);
  assert.equal(merged.rows[0].date,'2020-06-04');
  assert.equal(merged.rows[0].year,'2020');
  assert.deepEqual(merged.rows[0].dateSources,['OpenAlex']);
  assert.deepEqual(merged.rows[0].dateEvidence,[{source:'Crossref',date:'2020'},{source:'OpenAlex',date:'2020-06-04'}]);
  assert.deepEqual(merged.rows[0].sources,['Crossref','OpenAlex']);
});

test('compatibility is order-independent and retains month precision and exact supporters', () => {
  const row = (source,date) => ({id:'fixture',source,sources:[source],date});
  const inputs = [[row('Crossref','2020')],[row('OpenAlex','2020-02')],[row('DataCite','2020-02')]];
  for (const order of [inputs, [...inputs].reverse()]) {
    const {rows:[r],duplicates} = mergeRows(...order);
    assert.equal(duplicates,2);
    assert.equal(r.date,'2020-02');
    assert.deepEqual(new Set(r.dateSources),new Set(['OpenAlex','DataCite']));
  }
  const r = mergeRows([row('Crossref','2020-02-31')],[row('OpenAlex','2020-02-29')]).rows[0];
  assert.equal(r.date,'2020-02-29');
  assert.deepEqual(r.dateEvidence,[{source:'OpenAlex',date:'2020-02-29'}]);
});

test('disjoint dates are excluded even if both would otherwise fit the bounded search', async () => {
  const doi = '10.99999/conflict';
  const title = 'Solar panel calibration';
  const base = {query:'solar panel',mode:'title'};
  const fetcher = async (url) => {
    if (url.hostname === 'api.crossref.org') return json(crBody([
      {...crItem(doi,title),issued:{'date-parts':[[2020,6,3]]}},
    ],1));
    if (url.hostname === 'api.openalex.org') return json(oaBody([
      {...oaItem(doi,title),publication_date:'2020-06-04'},
    ],1));
    if (url.hostname === 'api.datacite.org') return json({meta:{total:1},data:[dcItem('conflict',title,'2020')]});
    return json({},503);
  };
  const bounded = await searchPapers(validatePaperSearch({...base,from:'2020-06-01',to:'2020-06-30'}),fetcher);
  assert.deepEqual(bounded.rows,[]);
  assert.equal(bounded.dateDropped,1);
  assert.equal(bounded.conflictingDateDropped,1);
  assert.equal(bounded.noDateDropped,0);
  assert.equal(bounded.impreciseDateDropped,0);
  const unbounded = await searchPapers(validatePaperSearch(base),fetcher);
  assert.equal(unbounded.rows.length,1);
  assert.equal(unbounded.rows[0].dateStatus,'conflicting');
  assert.equal(unbounded.rows[0].date,'');
  assert.equal(unbounded.rows[0].year,'');
  assert.deepEqual(unbounded.rows[0].dateSources,[]);
  assert.equal(unbounded.rows[0].dateEvidence.length,3);
  assert.deepEqual(unbounded.rows[0].sources,['Crossref','OpenAlex','DataCite']);
});


test('newest and oldest are global across the merged provider page, not separate provider blocks', async () => {
  const fixture = (url) => {
    if (url.hostname === 'api.crossref.org') return json(crBody([
      {...crItem('10.1000/older', 'A surface test'), issued:{'date-parts':[[2020, 5, 1]]}},
      {...crItem('10.1000/unknown', 'A missing date'), issued:undefined},
    ], 2));
    if (url.hostname === 'api.openalex.org') return json(oaBody([
      {...oaItem('10.1000/newer', 'A new surface test'), publication_date:'2024-02-29'},
      {...oaItem('10.1000/unknown', 'A recovered date'), publication_date:'2022-01-08'},
    ], 2));
    if (url.hostname === 'export.arxiv.org') return new Response(atomBody([],0));
    return json({meta:{total:0},data:[]});
  };
  for (const [sort,expected] of [
    ['old', ['10.1000/older','10.1000/unknown','10.1000/newer']],
    ['new', ['10.1000/newer','10.1000/unknown','10.1000/older']],
    ['rel', ['10.1000/older','10.1000/unknown','10.1000/newer']],
  ]) {
    const data = await searchPapers(validatePaperSearch({query:'surface',sort}),fixture);
    assert.deepEqual(data.rows.map(x=>x.doi),expected);
    assert.equal(data.duplicates,1);
    const recovered=data.rows.find(x=>x.doi==='10.1000/unknown');
    assert.equal(recovered.date,'2022-01-08');
    assert.deepEqual(recovered.sources,['Crossref','OpenAlex']);
    assert.deepEqual(recovered.dateSources,['OpenAlex']);
  }
});

test('date uncertainty goes last and partial display dates remain unchanged', () => {
  const rows=[
    {id:'unknown',date:'',dateStatus:'unknown'},
    {id:'conflict',date:'2099',dateStatus:'conflicting'},
    {id:'feb',date:'2024-02',dateStatus:'known'},
    {id:'mid',date:'2024-02-15',dateStatus:'known'},
    {id:'march',date:'2024-03-01',dateStatus:'known'},
    {id:'year',date:'2024',dateStatus:'known'},
  ];
  assert.deepEqual(orderLoadedPapers(rows,'new').map(x=>x.id),['year','march','feb','mid','unknown','conflict']);
  assert.deepEqual(orderLoadedPapers(rows,'old').map(x=>x.id),['year','feb','mid','march','unknown','conflict']);
  assert.deepEqual(rows.map(x=>x.date),['','2099','2024-02','2024-02-15','2024-03-01','2024']);
  assert.equal(orderLoadedPapers(rows,'rel'),rows);
});

test('an OpenAlex abstract is rebuilt from its inverted index, so the row is judgeable', async () => {
  const json = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  const oa = {
    meta: { count: 1 },
    results: [{
      id: 'https://openalex.org/W1', doi: 'https://doi.org/10.1000/oa1', display_name: 'Panel soiling',
      publication_date: '2024-03-01', type: 'article', cited_by_count: 3,
      primary_location: { source: { display_name: 'Solar Energy' } },
      authorships: [{ author: { display_name: 'Hassan' } }],
      abstract_inverted_index: { Dust: [0], cuts: [1], output: [2], 'by': [3], a: [4], fifth: [5] },
      best_oa_location: null,
    }],
  };
  const data = await searchPapers(validatePaperSearch({ query: 'panel soiling' }), async (url) => {
    if (url.hostname === 'api.openalex.org') return json(oa);
    if (url.hostname === 'api.crossref.org') return json({ status: 'ok', message: { 'total-results': 0, items: [] } });
    if (url.hostname === 'export.arxiv.org') return new Response('<feed></feed>', { status: 200, headers: { 'content-type': 'application/atom+xml' } });
    return json({ data: [], meta: { total: 0 } });
  });
  assert.equal(data.rows.length, 1);
  assert.equal(data.rows[0].abstract, 'Dust cuts output by a fifth');
});

test('a DataCite abstract is carried on the row, not thrown away', async () => {
  const json = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  const dc = { meta: { total: 1 }, data: [{ attributes: {
    doi: '10.5281/zenodo.1', types: { resourceTypeGeneral: 'JournalArticle' }, titles: [{ title: 'Panel soiling trial' }],
    publicationYear: 2024, dates: [{ dateType: 'Issued', date: '2024-05-01' }],
    creators: [{ name: 'Hassan' }], citationCount: 2,
    descriptions: [{ descriptionType: 'Abstract', description: 'Dust cost 12% of yield over six weeks.' }],
  } }] };
  const data = await searchPapers(validatePaperSearch({ query: 'panel soiling' }), async (url) => {
    if (url.hostname === 'api.datacite.org') return json(dc);
    if (url.hostname === 'api.crossref.org') return json({ status: 'ok', message: { 'total-results': 0, items: [] } });
    if (url.hostname === 'export.arxiv.org') return new Response('<feed></feed>', { status: 200, headers: { 'content-type': 'application/atom+xml' } });
    return json({ results: [], meta: { count: 0 } });
  });
  assert.equal(data.rows.length, 1);
  assert.match(data.rows[0].abstract, /Dust cost 12% of yield/);
});

test('a spent OpenAlex budget is covered by Semantic Scholar instead of thinning the page', async () => {
  const json = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  const asked = [];
  const s2 = { total: 1, data: [{
    title: 'Dust losses on a photovoltaic panel', abstract: 'Soiling on the panel cut yield by 9% over six weeks.',
    year: 2024, publicationDate: '2024-02-11', venue: 'Solar Energy', citationCount: 12,
    authors: [{ name: 'Hassan' }, { name: 'Nour' }],
    externalIds: { DOI: '10.1000/s2hit' }, publicationTypes: ['JournalArticle'],
  }] };
  const data = await searchPapers(validatePaperSearch({ query: 'panel soiling' }), async (url) => {
    asked.push(url.hostname);
    if (url.hostname === 'api.openalex.org') return json({}, 429);
    if (url.hostname === 'api.semanticscholar.org') return json(s2);
    if (url.hostname === 'api.crossref.org') return json({ status: 'ok', message: { 'total-results': 0, items: [] } });
    if (url.hostname === 'export.arxiv.org') return new Response('<feed></feed>', { status: 200, headers: { 'content-type': 'application/atom+xml' } });
    return json({ data: [], meta: { total: 0 } });
  });
  assert.ok(asked.includes('api.semanticscholar.org'), 'the fallback was asked when OpenAlex was out of budget');
  const row = data.rows.find((r) => r.doi === '10.1000/s2hit');
  assert.ok(row, 'the fallback record is on the page');
  assert.equal(row.source, 'Semantic Scholar');
  assert.equal(row.title, 'Dust losses on a photovoltaic panel');
  assert.match(row.abstract, /Soiling on the panel cut yield by 9%/);
  assert.equal(row.date, '2024-02-11');
  assert.equal(row.journal, 'Solar Energy');
  assert.equal(row.author, 'Hassan');
  const line = data.sources.find((s) => s.id === 'semanticscholar');
  assert.equal(line.status, 'ok');
  assert.equal(line.returned, 1);
  assert.equal(data.sources.find((s) => s.id === 'openalex').status, 'failed');
});

test('the two fallbacks are asked together, and both sets of records reach the page', async () => {
  const json = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  const asked = [];
  const data = await searchPapers(validatePaperSearch({ query: 'dental implant guide' }), async (url) => {
    asked.push(url.hostname);
    if (url.hostname === 'api.openalex.org') return json({}, 429);
    if (url.hostname === 'api.semanticscholar.org') return json({ total: 1, data: [{
      title: 'Guided implant placement in resin', abstract: 'A printed guide placed the implant within 0.4 mm.',
      year: 2024, publicationDate: '2024-03-02', venue: 'Clinical Oral Implants Research', citationCount: 4,
      authors: [{ name: 'Hassan' }], externalIds: { DOI: '10.1000/s2side' }, publicationTypes: ['JournalArticle'],
    }] });
    if (url.hostname === 'www.ebi.ac.uk') return json({ hitCount: 1, resultList: { result: [{
      doi: '10.1000/pmcside', title: 'A dental implant surgical guide printed for a single tooth',
      pubYear: '2023', journalTitle: 'Journal of Dentistry', authorString: 'Nour B',
      citedByCount: 2, abstractText: 'The guide was printed in resin and seated on the tooth.',
    }] } });
    if (url.hostname === 'api.crossref.org') return json({ status: 'ok', message: { 'total-results': 0, items: [] } });
    if (url.hostname === 'export.arxiv.org') return new Response('<feed></feed>', { status: 200, headers: { 'content-type': 'application/atom+xml' } });
    return json({ data: [], meta: { total: 0 } });
  });
  assert.ok(asked.includes('api.semanticscholar.org') && asked.includes('www.ebi.ac.uk'),
    'both fallbacks were asked, not one after the other');
  assert.ok(data.rows.some((r) => r.doi === '10.1000/s2side'), 'the Semantic Scholar record is on the page');
  assert.ok(data.rows.some((r) => r.doi === '10.1000/pmcside'), 'the Europe PMC record is on the page too, not only when the first refused');
  assert.equal(data.sources.find((s) => s.id === 'europepmc').status, 'ok');
  assert.equal(data.sources.find((s) => s.id === 'semanticscholar').status, 'ok');
});

test('when the shared budget runs out, the records that arrived are kept and the slow source says so', async () => {
  const json = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  const slow = (body) => new Promise((resolve) => setTimeout(() => resolve(json(body)), 250));
  const started = Date.now();
  const data = await searchPapers(validatePaperSearch({ query: 'dental implant guide' }), async (url) => {
    if (url.hostname === 'api.openalex.org') return json({}, 429);
    if (url.hostname === 'api.semanticscholar.org') return json({ total: 1, data: [{
      title: 'Dental implant surgical guide printed in resin', abstract: 'The guide placed the implant within 0.4 mm.',
      year: 2024, publicationDate: '2024-03-02', venue: 'Clinical Oral Implants Research', citationCount: 4,
      authors: [{ name: 'Hassan' }], externalIds: { DOI: '10.1000/s2budget' }, publicationTypes: ['JournalArticle'],
    }] });
    if (url.hostname === 'www.ebi.ac.uk') return slow({ hitCount: 1, resultList: { result: [] } });
    if (url.hostname === 'api.crossref.org') return json({ status: 'ok', message: { 'total-results': 0, items: [] } });
    if (url.hostname === 'export.arxiv.org') return new Response('<feed></feed>', { status: 200, headers: { 'content-type': 'application/atom+xml' } });
    return json({ data: [], meta: { total: 0 } });
  }, { fallbackBudgetMs: 60 });
  assert.ok(Date.now() - started < 2000, 'the answer came back at the budget, not after the slow source');
  assert.ok(data.rows.some((r) => r.doi === '10.1000/s2budget'), 'the record that arrived inside the budget is on the page');
  assert.equal(data.sources.find((s) => s.id === 'semanticscholar').status, 'ok');
  const epmc = data.sources.find((s) => s.id === 'europepmc');
  assert.equal(epmc.status, 'failed');
  assert.equal(epmc.reason, 'timeout', 'the slow source is named as too slow, not as empty');
});

test('when both fallbacks outlast the budget, the registers still answer and both lines say why', async () => {
  const json = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  const slow = (body) => new Promise((resolve) => setTimeout(() => resolve(json(body)), 250));
  const data = await searchPapers(validatePaperSearch({ query: 'panel soiling' }), async (url) => {
    if (url.hostname === 'api.openalex.org') return json({}, 429);
    if (url.hostname === 'api.semanticscholar.org') return slow({ total: 0, data: [] });
    if (url.hostname === 'www.ebi.ac.uk') return slow({ hitCount: 0, resultList: { result: [] } });
    if (url.hostname === 'api.crossref.org') return json({ status: 'ok', message: { 'total-results': 1, items: [{
      DOI: '10.1000/cr1', title: 'Soiling losses on a photovoltaic panel', issued: { 'date-parts': [[2024]] },
      type: 'journal-article', 'container-title': ['Solar Energy'], author: [{ family: 'Hassan' }], 'is-referenced-by-count': 3,
    }] } });
    if (url.hostname === 'export.arxiv.org') return new Response('<feed></feed>', { status: 200, headers: { 'content-type': 'application/atom+xml' } });
    return json({ data: [], meta: { total: 0 } });
  }, { fallbackBudgetMs: 60 });
  assert.equal(data.sources.find((s) => s.id === 'semanticscholar').reason, 'timeout');
  assert.equal(data.sources.find((s) => s.id === 'europepmc').reason, 'timeout');
  assert.ok(data.rows.some((r) => r.doi === '10.1000/cr1'), 'the register record still answers the search');
});

test('a spent budget carries the time it comes back, so the page can print a clock', async () => {
  const json = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  const data = await searchPapers(validatePaperSearch({ query: 'panel soiling' }), async (url) => {
    if (url.hostname === 'api.openalex.org') {
      return new Response(JSON.stringify({ reason: 'daily_budget' }), { status: 429, headers: { 'x-ratelimit-reset': '1800', 'content-type': 'application/json' } });
    }
    if (url.hostname === 'api.semanticscholar.org') return json({ message: 'Too Many Requests' }, 429);
    if (url.hostname === 'api.crossref.org') return json({ status: 'ok', message: { 'total-results': 0, items: [] } });
    if (url.hostname === 'export.arxiv.org') return new Response('<feed></feed>', { status: 200, headers: { 'content-type': 'application/atom+xml' } });
    return json({ data: [], meta: { total: 0 } });
  });
  const openalex = data.sources.find((s) => s.id === 'openalex');
  assert.equal(openalex.status, 'failed');
  assert.equal(openalex.reason, 'rate_limited');
  assert.equal(openalex.resetInSeconds, 1800, 'the reset the source named reaches the page');
});

test('a one-second 429 is not dressed up as a spent daily budget', async () => {
  const json = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  const data = await searchPapers(validatePaperSearch({ query: 'panel soiling' }), async (url) => {
    if (url.hostname === 'api.openalex.org') {
      return new Response(JSON.stringify({ reason: 'requests_per_second', message: 'Too fast' }), {
        status: 429, headers: { 'x-ratelimit-reset': '1800', 'retry-after': '1', 'content-type': 'application/json' },
      });
    }
    if (url.hostname === 'api.semanticscholar.org') return json({ message: 'Too Many Requests' }, 429);
    if (url.hostname === 'api.crossref.org') return json({ status: 'ok', message: { 'total-results': 0, items: [] } });
    if (url.hostname === 'export.arxiv.org') return new Response('<feed></feed>', { status: 200, headers: { 'content-type': 'application/atom+xml' } });
    return json({ data: [], meta: { total: 0 } });
  });
  const openalex = data.sources.find((s) => s.id === 'openalex');
  assert.equal(openalex.reason, 'rate_limited');
  assert.equal(openalex.resetInSeconds, undefined, 'a too-fast answer carries no daily clock');
});

test('the whole search has a ceiling, so a slow register phase cannot stack on the fallbacks', async () => {
  const json = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  const slow = (body, ms) => new Promise((resolve) => setTimeout(() => resolve(json(body)), ms));
  const started = Date.now();
  const data = await searchPapers(validatePaperSearch({ query: 'panel soiling' }), async (url) => {
    if (url.hostname === 'api.openalex.org') return json({}, 429);
    /* A register that uses up most of the ceiling before the fallbacks even start. */
    if (url.hostname === 'api.crossref.org') return slow({ status: 'ok', message: { 'total-results': 0, items: [] } }, 120);
    if (url.hostname === 'api.semanticscholar.org') return slow({ total: 0, data: [] }, 400);
    if (url.hostname === 'www.ebi.ac.uk') return slow({ hitCount: 0, resultList: { result: [] } }, 400);
    if (url.hostname === 'export.arxiv.org') return new Response('<feed></feed>', { status: 200, headers: { 'content-type': 'application/atom+xml' } });
    return json({ data: [], meta: { total: 0 } });
  }, { totalBudgetMs: 200, fallbackBudgetMs: 5000 });
  assert.ok(Date.now() - started < 1200, 'the answer came back inside the search ceiling, not at the fallback budget');
  assert.equal(data.sources.find((s) => s.id === 'europepmc').reason, 'timeout');
});

test('a working OpenAlex means Semantic Scholar is never asked', async () => {
  const json = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  const asked = [];
  const data = await searchPapers(validatePaperSearch({ query: 'panel soiling' }), async (url) => {
    asked.push(url.hostname);
    if (url.hostname === 'api.openalex.org') return json({ meta: { count: 1 }, results: [{
      id: 'https://openalex.org/W1', doi: 'https://doi.org/10.1000/oa', display_name: 'Panel soiling losses', type: 'article',
      publication_date: '2024-01-01', cited_by_count: 1, primary_location: { source: { display_name: 'Solar Energy' } },
      authorships: [{ author: { display_name: 'Hassan' } }], abstract_inverted_index: null, best_oa_location: null,
    }] });
    if (url.hostname === 'api.crossref.org') return json({ status: 'ok', message: { 'total-results': 0, items: [] } });
    if (url.hostname === 'export.arxiv.org') return new Response('<feed></feed>', { status: 200, headers: { 'content-type': 'application/atom+xml' } });
    return json({ data: [], meta: { total: 0 } });
  });
  assert.ok(!asked.includes('api.semanticscholar.org'), 'no fallback call when OpenAlex answered');
  assert.ok(!asked.includes('www.ebi.ac.uk'), 'and Europe PMC is not called either');
  assert.equal(data.sources.some((s) => s.id === 'semanticscholar'), false);
  assert.equal(data.rows.length, 1);
});

test('when Semantic Scholar is saturated too, Europe PMC answers instead', async () => {
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  let s2Calls = 0;
  const data = await searchPapers(validatePaperSearch({ query: 'dental implant guide' }), async (url) => {
    if (url.hostname === 'api.openalex.org') return json({}, 429);
    if (url.hostname === 'api.semanticscholar.org') { s2Calls += 1; return json({ message: 'Too Many Requests' }, 429); }
    if (url.hostname === 'www.ebi.ac.uk') return json({
      hitCount: 1,
      resultList: { result: [{
        doi: '10.1000/pmc1', title: 'A dental implant surgical guide printed in resin',
        pubYear: '2023', journalTitle: 'Journal of Dentistry', authorString: 'Hassan A, Nour B',
        citedByCount: 7, abstractText: 'A printed guide placed the implant within 0.3 mm.',
      }] },
    });
    if (url.hostname === 'api.crossref.org') return json({ status: 'ok', message: { 'total-results': 0, items: [] } });
    if (url.hostname === 'export.arxiv.org') return new Response('<feed></feed>', { status: 200, headers: { 'content-type': 'application/atom+xml' } });
    return json({ data: [], meta: { total: 0 } });
  });
  assert.equal(s2Calls, 2, 'the keyless pool was tried, and retried once');
  const row = data.rows.find((r) => r.doi === '10.1000/pmc1');
  assert.ok(row, 'the Europe PMC record reached the page');
  assert.equal(row.source, 'Europe PMC');
  assert.equal(row.journal, 'Journal of Dentistry');
  assert.match(row.abstract, /0.3 mm/);
  assert.equal(data.sources.find((s) => s.id === 'semanticscholar').status, 'failed');
  assert.equal(data.sources.find((s) => s.id === 'europepmc').status, 'ok');
});

test('fallbacks get only the time remaining after the primary registers', async (t) => {
  const realNow = Date.now();
  let clock = realNow;
  t.mock.method(Date, 'now', () => clock);
  const data = await searchPapers(validatePaperSearch({ query: 'panel soiling' }), async (url) => {
    if (url.hostname === 'api.openalex.org') return json({}, 429);
    if (url.hostname === 'api.crossref.org') {
      await Promise.resolve();
      clock = realNow + 195;
      return json(crBody([crItem('10.1000/primary', 'Panel soiling losses')], 1));
    }
    if (url.hostname === 'export.arxiv.org') return new Response(atomBody([], 0));
    if (url.hostname === 'www.ebi.ac.uk') {
      await new Promise((resolve) => setTimeout(resolve, 50));
      return json({ hitCount: 1, resultList: { result: [{
        doi: '10.1000/late', title: 'Panel soiling effects', pubYear: '2023',
      }] } });
    }
    if (url.hostname === 'api.semanticscholar.org') return json({ total: 0, data: [] });
    return json({ data: [], meta: { total: 0 } });
  }, { totalBudgetMs: 200, fallbackBudgetMs: 150 });
  assert.deepEqual(data.rows.map((row) => row.doi), ['10.1000/primary']);
  assert.equal(data.sources.find((s) => s.id === 'europepmc').reason, 'timeout');
});

test('OpenAlex uses optional server contact only, never a public default', () => {
  const params = validatePaperSearch({ query: 'panel soiling' });
  assert.equal(openAlexUrl(params).searchParams.has('mailto'), false);
  assert.equal(openAlexUrl({ ...params, contact: '   ' }).searchParams.has('mailto'), false);
  const contact = 'example' + '@' + 'example.invalid';
  assert.equal(openAlexUrl({ ...params, contact }).searchParams.get('mailto'), contact);
});
