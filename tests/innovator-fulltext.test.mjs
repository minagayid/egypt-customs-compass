import test from 'node:test';
import assert from 'node:assert/strict';
import {
  abstractFromInvertedIndex, jatsFigures, jatsToText, resolveAll, resolveFullText,
} from '../functions/_lib/innovator-fulltext.mjs';

const json = (x, status = 200) => Response.json(x, { status });
const xmlResponse = (x) => new Response(x, { status: 200, headers: { 'content-type': 'application/xml' } });

const XML = `<?xml version="1.0"?><article><front><article-meta><title-group><article-title>Dust</article-title></title-group></article-meta></front>
<body>
<sec><title>Method</title><p>Panels were cleaned with a rotating brush mounted on a rail that followed the array tilt.</p>
<p>Flow was set to 2 L/min and the brush pressure was kept below the limit set for the glass.</p>
<p>The rig was run for six weeks on a desert test site during the summer months, and the output was logged every ten minutes against a reference string that was cleaned by hand each morning before sunrise.</p></sec>
<fig id="pone.001.g001"><label>Figure 1</label><caption><p>Brush head on a panel.</p></caption>
<graphic xmlns:xlink="http://www.w3.org/1999/xlink" xlink:href="pone.001.g001.jpg"/></fig>
<fig id="pone.001.g002"><label>Figure 2</label><caption><p>Test rig.</p></caption>
<graphic xlink:href="pone.001.g002.gif"/></fig>
<fig id="pone.001.g003"><label>Figure 3</label><caption><p>No image.</p></caption></fig>
</body>
<back><ref-list><ref><mixed-citation>Smith 2019</mixed-citation></ref></ref-list></back></article>`;

test('JATS body becomes readable text without references, tables or figure blocks', () => {
  const text = jatsToText(XML);
  assert.match(text, /Panels were cleaned with a rotating brush/);
  assert.match(text, /Flow was set to 2 L\/min and the brush pressure/);
  assert.doesNotMatch(text, /Smith 2019/, 'references are not body text');
  assert.doesNotMatch(text, /Brush head on a panel/, 'figure captions are listed separately, not in the body');
  assert.doesNotMatch(text, /<[a-z]/i, 'no markup survives');
});

test('every figure keeps its label, caption and the archive file name, with a link to the source article', () => {
  const figures = jatsFigures(XML, 'PMC123456');
  assert.equal(figures.length, 2, 'a figure without a graphic is not a figure');
  assert.deepEqual(figures[0], {
    label: 'Figure 1',
    caption: 'Brush head on a panel.',
    file: 'pone.001.g001.jpg',
    id: 'pone.001.g001',
    articleUrl: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC123456/',
    figureUrl: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC123456/figure/pone.001.g001/',
  });
  assert.equal(figures[1].file, 'pone.001.g002.gif');
});

test('an OpenAlex inverted index is rebuilt in the order the words were written', () => {
  const abstract = abstractFromInvertedIndex({ dust: [1], Solar: [0], 'output.': [3], cuts: [2] });
  assert.equal(abstract, 'Solar dust cuts output.');
  assert.equal(abstractFromInvertedIndex(null), '');
});

test('open-access full text is read from Europe PMC and labelled as full text', async () => {
  const urls = [];
  const out = await resolveFullText({ doi: '10.1371/JOURNAL.PONE.001' }, async (url) => {
    urls.push(String(url));
    if (String(url).includes('/search?')) {
      return json({ resultList: { result: [{ pmcid: 'PMC123456', inEPMC: 'Y', license: 'cc-by' }] } });
    }
    return xmlResponse(XML);
  });
  assert.equal(out.kind, 'pmc_fulltext');
  assert.equal(out.doi, '10.1371/journal.pone.001');
  assert.ok(out.chars > 50);
  assert.equal(out.license, 'cc-by');
  assert.equal(out.via.name, 'Europe PMC');
  assert.equal(out.figures.length, 2);
  assert.ok(urls.some((u) => u.includes('/PMC123456/fullTextXML')));
});

test('without a PMC copy the abstract is read and labelled abstract, not full text', async () => {
  const out = await resolveFullText('10.1000/closed', async (url) => {
    if (String(url).includes('europepmc')) return json({ resultList: { result: [] } });
    return json({ id: 'https://openalex.org/W1', abstract_inverted_index: { A: [0], brush: [1], works: [2], on: [3], the: [4], rail: [5], at: [6], two: [7], litres: [8], per: [9], minute: [10] }, best_oa_location: { pdf_url: 'https://example.test/a.pdf', license: 'cc-by' } });
  });
  assert.equal(out.kind, 'abstract');
  assert.equal(out.text, 'A brush works on the rail at two litres per minute');
  assert.equal(out.oa.url, 'https://example.test/a.pdf');
  assert.equal(out.via.name, 'OpenAlex');
});

test('nothing readable is reported as nothing readable, never as an empty abstract', async () => {
  const out = await resolveFullText('10.1000/none', async (url) => {
    if (String(url).includes('europepmc')) return json({ resultList: { result: [] } });
    return json({ id: 'https://openalex.org/W2', abstract_inverted_index: null, best_oa_location: null });
  });
  assert.equal(out.kind, 'none');
  assert.equal(out.reason, 'no_open_text');
  assert.equal(out.chars, 0);

  const failed = await resolveFullText('10.1000/err', async () => json({}, 429));
  assert.equal(failed.kind, 'none');
  assert.equal(failed.reason, 'rate_limited');

  assert.equal((await resolveFullText('not-a-doi', async () => json({}))).reason, 'invalid_doi');
});

test('one budget for reading the ticked records, and the ones that arrived are kept', async () => {
  const started = Date.now();
  const out = await resolveAll(['10.1371/journal.pone.001', '10.1000/slow'], async (url) => {
    const u = decodeURIComponent(String(url));
    if (u.includes('DOI:"10.1000/slow"')) {
      return new Promise((resolve) => setTimeout(() => resolve(json({ resultList: { result: [] } })), 300));
    }
    if (u.includes('europepmc') && u.includes('search')) {
      return json({ resultList: { result: [{ pmcid: 'PMC123456', inEPMC: 'Y', license: 'cc-by' }] } });
    }
    if (u.includes('fullTextXML')) return xmlResponse(XML);
    return json({ id: 'https://openalex.org/W9', abstract_inverted_index: null, best_oa_location: null });
  }, { budgetMs: 60 });
  assert.ok(Date.now() - started < 2000, 'the round answered at the budget, not after the slow record');
  assert.equal(out.length, 2, 'every ticked record still gets a line');
  assert.equal(out[0].kind, 'pmc_fulltext', 'the record that was read is kept');
  assert.ok(out[0].chars > 50);
  assert.equal(out[1].reason, 'timeout', 'the record that was still being read says it was too slow');
  assert.equal(out[1].doi, '10.1000/slow');
});
