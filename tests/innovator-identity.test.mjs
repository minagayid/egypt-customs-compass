import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { normalizeOps } from '../functions/_lib/innovator-sources.mjs';
import { searchPapers, validatePaperSearch } from '../functions/_lib/innovator-papers.mjs';
import {
  AVAILABILITY, availability, availabilityNote, snapshotMiss, stateForStatus,
} from '../functions/_lib/innovator-availability.mjs';

const fixture = (name) => JSON.parse(fs.readFileSync(new URL(`./fixtures/epo/${name}`, import.meta.url), 'utf8'));
const json = (x, status = 200) => Response.json(x, { status });

test('the publication number is built from the separate fields, not the XML root', () => {
  /* The EPO REST guide's own example: the root identifier reads EP95901961B2, and the
     publication is EP0729353B2 on 2012-09-12. The leading zero is part of the number. */
  const [row] = normalizeOps(fixture('guide-page8.json'));
  assert.equal(row.number, 'EP0729353B2');
  assert.notEqual(row.number, 'EP95901961B2');
  assert.equal(row.id, 'patent:EP0729353B2');
  assert.equal(row.date, '2012-09-12');
  assert.equal(row.kind, 'B2');
  assert.equal(row.source, 'EPO OPS');
  assert.equal(row.type, 'grant');
});

test('a publication pair keeps both kinds and both dates', () => {
  const rows = normalizeOps(fixture('pair-a1-b1.json'));
  assert.deepEqual(rows.map((r) => [r.number, r.date, r.type]), [
    ['EP1000000A1', '2000-05-17', 'application'],
    ['EP1000000B1', '2003-02-12', 'grant'],
  ]);
});

test('the authority-file statuses are three different answers', () => {
  assert.equal(stateForStatus('W').state, 'withdrawn');
  assert.equal(stateForStatus('N').state, 'number_unused');
  assert.equal(stateForStatus('M').state, 'document_missing');
  assert.equal(stateForStatus('Z'), null);

  // Only N says there is nothing there. W and M are records that exist.
  assert.equal(AVAILABILITY.number_unused.exists, false);
  assert.equal(AVAILABILITY.withdrawn.exists, true);
  assert.equal(AVAILABILITY.document_missing.exists, true);
});

test('a snapshot miss and a timeout are not the same as an absence', () => {
  const miss = snapshotMiss('2026-06-30');
  const timeout = availability({ answered: false });
  assert.equal(miss.state, 'snapshot_miss');
  assert.equal(miss.exists, null);
  assert.equal(timeout.state, 'timeout');
  assert.equal(timeout.exists, null);
  assert.notEqual(miss.state, AVAILABILITY.number_unused.state);
  assert.equal(miss.snapshot, '2026-06-30');
});

test('a record that exists but cannot be read keeps that fact', () => {
  const unreadable = availability({ readable: false });
  assert.equal(unreadable.state, 'unreadable');
  assert.equal(unreadable.exists, true);
  assert.equal(unreadable.readable, false);
  // The status and the snapshot travel with it.
  const withdrawn = availability({ status: 'W', snapshot: '2026-06-30' });
  assert.equal(withdrawn.status, 'W');
  assert.equal(withdrawn.snapshot, '2026-06-30');
});

test('no state is ever described as no prior art', () => {
  for (const state of Object.keys(AVAILABILITY)) {
    const note = availabilityNote(state).toLowerCase();
    assert.ok(!note.includes('no prior art'), state + ' note claims an absence of prior art');
    assert.ok(!note.includes('nothing exists'), state);
  }
});

test('title mode drops a record whose title does not carry the term', async () => {
  /* The provider matches the term in the abstract and returns the record anyway. In
     title mode that record must not reach the page, and the drop is counted. */
  const crBody = (items) => ({ status: 'ok', message: { items, 'total-results': items.length } });
  const item = (doi, title) => ({
    DOI: doi, title: [title], type: 'journal-article', issued: { 'date-parts': [[2021, 5, 4]] },
    'container-title': ['Solar Energy'], author: [{ family: 'Hassan' }],
  });
  const fetcher = async (u) => {
    if (u.hostname === 'api.crossref.org') {
      return json(crBody([
        item('10.1000/title-hit', 'Passive cooling of a photovoltaic panel'),
        item('10.1000/abstract-only', 'A study of desert dust soiling'),
      ]));
    }
    return json({}, 429);
  };
  const all = await searchPapers(validatePaperSearch({ query: 'cooling', mode: 'all' }), fetcher);
  assert.equal(all.rows.length, 2, 'in all mode both records are returned');
  const title = await searchPapers(validatePaperSearch({ query: 'cooling', mode: 'title' }), fetcher);
  assert.deepEqual(title.rows.map((r) => r.doi), ['10.1000/title-hit']);
  assert.equal(title.titleDropped, 1);
});
