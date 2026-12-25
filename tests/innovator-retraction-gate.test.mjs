import assert from 'node:assert/strict';
import test from 'node:test';
import { mergeRows } from '../functions/_lib/innovator-papers.mjs';
import { validateConceptRequest } from '../functions/_lib/innovator-concepts.mjs';

/* I-01, production audit 25 December 2026. A retracted paper that reads as live evidence is
   the worst version of this page's failure, and a tick is a promise that the next step can
   use the record. These are the two gates that keep both from happening. */

test('a retraction stated by any register survives the merge', () => {
  const live = {
    id: 'doi:10.1016/j.solener.2024.112991', doi: '10.1016/j.solener.2024.112991',
    title: 'A solar soiling study', date: '2024-05-01', year: '2024', type: 'journal-article',
    source: 'Crossref', sources: ['Crossref'], journal: '', author: '', authorCount: 0,
    authorList: [], cited: 3, abstract: 'a'.repeat(120), url: '', oa: null, retracted: true,
  };
  const same = { ...live, source: 'OpenAlex', sources: ['OpenAlex'], retracted: false, abstract: '' };
  const { rows } = mergeRows([live], [same]);
  assert.equal(rows.length, 1, 'one record, not two');
  assert.equal(rows[0].retracted, true, 'one register saying retracted is enough');
});

test('a retracted record is refused by name before any model is asked', () => {
  const out = validateConceptRequest({
    items: [{ doi: '10.1000/retracted', title: 'Withdrawn finding', abstract: 'text', retracted: true }],
  });
  assert.equal(out.refused, 'retracted');
  assert.deepEqual(out.titles, ['Withdrawn finding']);
});

test('a live record beside a retracted one is not silently dropped in its favour', () => {
  const out = validateConceptRequest({
    items: [
      { doi: '10.1000/live', title: 'Live', abstract: 'text' },
      { doi: '10.1000/gone', title: 'Withdrawn', abstract: 'text', retracted: true },
    ],
  });
  assert.equal(out.refused, 'retracted', 'the request is refused, not answered from the rest');
});

test('a selection of metadata-only records carries no text and cannot reach a model', () => {
  /* The page sends only records it can read. This is the server's own view of a caller
     that sends metadata-only rows: they validate as identifiers with no text, and the
     route refuses before the provider chain when nothing resolves. Here the check is the
     shape that matters - no text travels for a row that had none. */
  const out = validateConceptRequest({ items: [{ doi: '10.1000/meta', title: 'Metadata only' }] });
  assert.equal(out.items.length, 1);
  assert.equal(out.items[0].abstract, '', 'no abstract is invented');
  assert.equal(out.items[0].text, undefined, 'no text is invented');
});
