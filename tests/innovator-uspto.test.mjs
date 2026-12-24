import assert from 'node:assert/strict';
import test from 'node:test';
import {normalizeUspto, usptoQuery, abstractFromPage, searchUspto, usptoConfigured, USPTO_ROWS} from '../functions/_lib/innovator-uspto.mjs';
import {patentsBlock} from '../functions/_lib/innovator-papers.mjs';

const payload = {
  patentFileWrapperDataBag: [
    {applicationNumberText: '17123456', applicationMetaData: {
      inventionTitle: 'Soiling sensor for photovoltaic modules',
      patentNumber: '11234567', grantDate: '2022-02-01',
      firstApplicantName: 'Arizona Board of Regents', firstInventorName: 'Govindasamy Tamizhmani'}},
    {applicationNumberText: '18123456', applicationMetaData: {
      inventionTitle: 'Dust detection on a solar panel', earliestPublicationDate: '2023-05-04',
      firstApplicantName: 'Some Company'}},
    {applicationNumberText: '19000000', applicationMetaData: {}}
  ]
};

test('the register maps to what the page shows, and says whether it is a grant or an application', () => {
  const rows = normalizeUspto(payload);
  assert.equal(rows.length, 2, 'a record with no title is not invented');
  assert.equal(rows[0].number, 'US11234567');
  assert.equal(rows[0].date, '2022-02-01');
  assert.equal(rows[0].applicant, 'Arizona Board of Regents');
  assert.equal(rows[0].type, 'grant');
  assert.equal(rows[1].number, 'US18123456', 'an application is cited by its application number');
  assert.equal(rows[1].type, 'application');
  assert.equal(rows[1].date, '2023-05-04', 'the publication date when there is no grant date');
});

test('the query asks the register for the words, scoped to the title', () => {
  assert.equal(usptoQuery('solar soiling'), 'applicationMetaData.inventionTitle:solar AND applicationMetaData.inventionTitle:soiling');
  assert.equal(usptoQuery('  '), '');
});

test('the abstract comes off the document page, and a page without one says nothing', () => {
  const html = '<section itemprop="abstract"><p>Abstract</p><p>' + 'A system for evaluation of soiling on solar modules. '.repeat(3) + '</p></section>';
  const text = abstractFromPage(html);
  assert.ok(text.startsWith('A system for evaluation'), 'the "Abstract" heading is not part of the text');
  assert.ok(text.length >= 80);
  assert.equal(abstractFromPage('<section itemprop="abstract">short</section>'), '', 'too short to be an abstract');
  assert.equal(abstractFromPage('<html></html>'), '');
});

test('with no key nothing is called and the page is told why', async () => {
  let called = 0;
  const fetcher = async () => { called++; throw new Error('must not be called'); };
  assert.equal(usptoConfigured({}), false);
  const result = await searchUspto('solar soiling', {fetcher, env: {}});
  assert.equal(result.status, 'needs_key');
  assert.equal(called, 0, 'a missing key never becomes a request');
  const block = patentsBlock(result);
  assert.equal(block.status, 'needs_key');
  assert.match(block.note, /needs an API key/);
  assert.deepEqual(block.rows, []);
});

test('with a key the register is asked once and the abstracts are read from the document pages', async () => {
  const seen = [];
  const fetcher = async (url, init) => {
    seen.push({url: String(url), key: init && init.headers && init.headers['x-api-key']});
    if (String(url).startsWith('https://api.uspto.gov')) return {ok: true, status: 200, json: async () => payload};
    return {ok: true, status: 200, text: async () => '<section itemprop="abstract">' + 'A measured soiling chamber and its calibration procedure for photovoltaic modules. '.repeat(2) + '</section>'};
  };
  const result = await searchUspto('solar soiling', {fetcher, env: {USPTO_ODP_KEY: 'k'}});
  assert.equal(result.status, 'ok');
  assert.equal(result.rows.length, 2);
  assert.match(seen[0].url, /api\.uspto\.gov\/api\/v1\/patent\/applications\/search\?/);
  assert.match(seen[0].url, /limit=8/);
  assert.equal(seen[0].key, 'k', 'the key travels in the x-api-key header');
  assert.ok(seen.length > 1 && seen.length <= 1 + 2, 'only the first rows cost a document fetch');
  assert.match(result.rows[0].abstract, /soiling chamber/);
  assert.equal(result.rows[0].availability.state, 'text');
  assert.equal(patentsBlock(result).status, 'searched');
  assert.ok(USPTO_ROWS >= 5, 'enough records to take into the studio');
});

test('a register that does not answer is not a register with nothing in it', async () => {
  const fetcher = async () => ({ok: false, status: 503});
  const result = await searchUspto('solar soiling', {fetcher, env: {USPTO_ODP_KEY: 'k'}});
  assert.equal(result.status, 'failed');
  const block = patentsBlock(result);
  assert.equal(block.status, 'failed');
  assert.match(block.note, /did not answer/);
  assert.doesNotMatch(block.note, /^(?:No patents|Nothing matched)/, 'a failure is never phrased as an empty result');
});

test('an answered search with no match says which register answered', () => {
  const block = patentsBlock({status: 'ok', rows: []});
  assert.equal(block.status, 'searched');
  assert.match(block.note, /United States/);
});

test('the missing-key reason is the same name whether the route passed a result or not', () => {
  assert.equal(patentsBlock(null).reason, 'no_keyless_patent_topic_source');
  assert.equal(patentsBlock({status: 'needs_key', reason: 'no_key', rows: []}).reason, 'no_keyless_patent_topic_source',
    'one state has one name on the wire');
});
