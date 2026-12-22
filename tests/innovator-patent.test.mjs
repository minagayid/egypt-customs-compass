import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {parsePublicationNumber, parseDocument, lookupPublication, documentUrl, KINDS} from '../functions/_lib/innovator-patent.mjs';

const XML = `<?xml version="1.0" encoding="UTF-8"?>
<ep-patent-document id="EP22837951A1" lang="en" country="EP" doc-number="4369598" kind="A1" date-publ="20240515" status="n">
<SDOBI><B100><B110>4369598</B110><B130>A1</B130><B140><date>20240515</date></B140></B100>
<B500><B540><B541>de</B541><B542>VORRICHTUNG</B542><B541>en</B541><B542>APPARATUS FOR AUTOMATICALLY CLEANING SOLAR CELL PANEL</B542></B540></B500>
<B700><B710><B711><snm>Green Woojeon Co., Ltd.</snm></B711></B710></B700></SDOBI></ep-patent-document>`;

test('a number a person types is read as the register takes it', () => {
  for (const raw of ['EP4369598A1', 'ep 4369598 a1', '4369598A1', 'EP-4369598-A1']) {
    const p = parsePublicationNumber(raw);
    assert.equal(p.number, '4369598', raw);
    assert.equal(p.kind, 'A1', raw);
  }
  assert.deepEqual(parsePublicationNumber('4369598'), {number: '4369598', kind: ''});
  for (const junk of ['', 'solar', 'EP123', '4369598A', 'US4369598A1', null, '10.1000/xyz']) {
    assert.equal(parsePublicationNumber(junk), null, String(junk));
  }
});

test('the document header is read for the fields the page shows', () => {
  const rec = parseDocument(XML);
  assert.equal(rec.number, '4369598');
  assert.equal(rec.kind, 'A1');
  assert.equal(rec.publication, 'EP4369598A1');
  assert.equal(rec.date, '2024-05-15');
  assert.equal(rec.title, 'APPARATUS FOR AUTOMATICALLY CLEANING SOLAR CELL PANEL', 'the English title, not the first one');
  assert.equal(rec.applicant, 'Green Woojeon Co., Ltd.', 'the name, not the address and codes beside it');
  assert.equal(parseDocument('<html>not a document</html>'), null);
  assert.equal(parseDocument(XML.replace(/<B542>[^<]*<\/B542>/g, '')), null, 'no title in any language is not a record');
});

test('a number without a kind is tried in the three usual kinds and stops at the first answer', async () => {
  const asked = [];
  const fetcher = async (url) => {
    asked.push(url);
    return url.includes('NWA2')
      ? {ok: true, status: 200, text: async () => XML.replace('kind="A1"', 'kind="A2"').replace('<B130>A1</B130>', '<B130>A2</B130>')}
      : {ok: false, status: 404, text: async () => ''};
  };
  const out = await lookupPublication('4369598', fetcher);
  assert.equal(out.ok, true);
  assert.equal(out.record.kind, 'A2');
  assert.equal(asked.length, 2, 'stops as soon as one answers');
  assert.match(out.url, /NWA2\/document\.html$/);
});

test('a number the register does not answer is a reason, never an empty record', async () => {
  const missing = await lookupPublication('9999999A1', async () => ({ok: false, status: 500, text: async () => ''}));
  assert.equal(missing.ok, false);
  assert.equal(missing.reason, 'no_document');
  assert.equal(missing.record, undefined);
  const throttled = await lookupPublication('4369598A1', async () => ({ok: false, status: 429, text: async () => ''}));
  assert.equal(throttled.reason, 'rate_limited');
  const down = await lookupPublication('4369598A1', async () => { throw new Error('offline'); });
  assert.equal(down.reason, 'unreachable');
  assert.equal((await lookupPublication('nonsense', async () => ({ok: true, status: 200, text: async () => XML}))).reason, 'not_a_number');
});

test('the page keeps the honest sentence and offers a number box, not a topic search', () => {
  const js = readFileSync(new URL('../atlas-pages/innovator.js', import.meta.url), 'utf8');
  assert.match(js, /Patents are not searched on this page/, 'the standing sentence stays');
  assert.match(js, /id = 'iv-patent-number'/, 'the box takes a number');
  assert.match(js, /\/api\/innovator\/patent/, 'it calls the lookup endpoint');
  assert.doesNotMatch(js, /iv-patent-number[\s\S]{0,200}topic/i, 'the box is not a topic search');
  assert.equal(KINDS.length, 3);
  assert.match(documentUrl('4369598', 'A1'), /EP4369598NWA1\/document\.xml$/);
});
