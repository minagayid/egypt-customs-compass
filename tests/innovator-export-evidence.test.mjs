import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { mergeRows } from '../functions/_lib/innovator-papers.mjs';

const page = fs.readFileSync(new URL('../atlas-pages/innovator.js', import.meta.url), 'utf8');

/* I-02, production audit 25 December 2026: an exported record must carry what a reader
   needs to check it - the DOI, the record id, which register said what, how precise the
   date is, whether it still stands, and the evidence behind each claim. */

function row(over = {}) {
  return {
    id: 'doi:10.1000/x', doi: '10.1000/x', title: 'A study', date: '2024-05-01', year: '2024',
    type: 'journal-article', source: 'Crossref', sources: ['Crossref'], journal: '', author: '',
    authorCount: 0, authorList: [], cited: 0, abstract: 'a'.repeat(120), url: '', oa: null, ...over,
  };
}

test('the CSV export carries identity, precision, state and the evidence behind the date', () => {
  for (const column of ['record_id', 'all_sources', 'date_precision', 'date_status', 'date_evidence', 'retracted', 'corrected']) {
    assert.match(page, new RegExp("'" + column + "'"), `CSV header names ${column}`);
  }
});

test('the text and RIS exports say precision, evidence and state, not only a year', () => {
  assert.match(page, /date evidence:/, 'the text export prints the evidence line');
  assert.match(page, /record id:/, 'the text export prints the record id');
  assert.match(page, /'DA  - ' \+ p\.iso/, 'RIS carries the full date it has, not just the year');
  assert.match(page, /date precision: /, 'RIS names the precision');
  assert.match(page, /state: /, 'RIS carries retracted or corrected state');
});

test('a year-only claim and a full date reconcile to the narrower one, not to an invention', () => {
  const { rows } = mergeRows([row({ date: '2024', year: '2024', source: 'Crossref', sources: ['Crossref'] })],
    [row({ date: '2024-05-01', source: 'OpenAlex', sources: ['OpenAlex'] })]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].date, '2024-05-01', 'the narrower observed date wins');
  assert.equal(rows[0].dateStatus, 'known');
  assert.ok(rows[0].dateEvidence.length >= 2, 'both registers are kept as evidence');
});

test('dates that disagree are flagged and no date is printed as if it were agreed', () => {
  const { rows } = mergeRows([row({ date: '2019-01-01', source: 'Crossref', sources: ['Crossref'] })],
    [row({ date: '2021-07-09', source: 'OpenAlex', sources: ['OpenAlex'] })]);
  assert.equal(rows[0].dateStatus, 'conflicting');
  assert.equal(rows[0].date, '', 'a conflict is not resolved by picking one');
});
