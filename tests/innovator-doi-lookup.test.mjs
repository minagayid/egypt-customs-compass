// A DOI is an identifier, not a phrase, and a number nobody holds is not a
// register that failed to answer.
//
// What the served page did: a link resolved to a DOI, the search ran on the
// number as if it were words, and the answer blamed the sources. The DOI here is
// one Crossref serves, so the only wrong thing was the way it was asked for.

import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeDoi, validatePaperSearch, searchPapers } from '../functions/_lib/innovator-papers.mjs';
import { readCitation } from '../lib/innovator/resolve-link.mjs';

const ENCODED = '10.1016%2Fj.buildenv.2013.04.016';
const PLAIN = '10.1016/j.buildenv.2013.04.016';

const crossrefWork = (doi) => ({
  status: 'ok',
  message: {
    DOI: doi, title: ['Passive alternatives to mechanical air conditioning of building: A review'],
    type: 'journal-article', author: [{ given: 'A', family: 'Author' }],
    issued: { 'date-parts': [[2013]] }, 'container-title': ['Building and Environment'],
    'is-referenced-by-count': 12, URL: `https://doi.org/${doi}`,
  },
});

function fetcherFor(map) {
  const seen = [];
  const fn = async (url) => {
    seen.push(String(url));
    const hit = Object.keys(map).find((k) => String(url).startsWith(k));
    if (!hit) return { ok: false, status: 404, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => map[hit] };
  };
  fn.seen = seen;
  return fn;
}

test('an escaped DOI is the same DOI', () => {
  assert.equal(normalizeDoi(ENCODED), PLAIN);
  assert.equal(normalizeDoi(PLAIN), PLAIN);
  assert.equal(normalizeDoi('https://doi.org/10.1016/j.buildenv.2013.04.016'), PLAIN);
});

test('a DOI is kept as an identifier, not cut into keywords', () => {
  const params = validatePaperSearch({ query: ENCODED });
  assert.equal(params.doi, PLAIN);
  assert.equal(params.query, PLAIN);
  assert.equal(validatePaperSearch({ query: 'passive cooling' }).doi, '');
});

test('the DOI is fetched by its name, not searched for', async () => {
  const fetcher = fetcherFor({ 'https://api.crossref.org/works/10.1016/j.buildenv.2013.04.016': crossrefWork(PLAIN) });
  const params = validatePaperSearch({ query: ENCODED });
  const got = await searchPapers(params, fetcher, { patents: { status: 'skipped' } });
  assert.ok(fetcher.seen.some((u) => u.startsWith('https://api.crossref.org/works/')), 'asked Crossref for the work');
  assert.equal(got.rows.length, 1);
  assert.equal(got.rows[0].doi, PLAIN);
  assert.equal(got.notFound, false);
  assert.equal(got.sources.find((s) => s.id === 'crossref').status, 'ok');
});

test('a DOI nobody holds says so, instead of blaming the registers', async () => {
  const fetcher = fetcherFor({});
  const params = validatePaperSearch({ query: '10.9999/does-not-exist' });
  const got = await searchPapers(params, fetcher, { patents: { status: 'skipped' } });
  assert.equal(got.rows.length, 0);
  assert.equal(got.notFound, true);
  /* Both registers answered. A 404 from /works/{doi} is "I do not hold this number",
     which is an answer: the page prints "no register holds this DOI" on registers true
     and "the sources did not answer" on registers false, and the two sentences are not
     interchangeable. */
  assert.equal(got.registers, true);
  assert.equal(got.lookupStatus, 'not_found');
  assert.equal(got.registersIncomplete, false);
  assert.equal(got.registersAnswered, 2);
  assert.deepEqual(got.sources.map((s) => s.reason), ['not_found', 'not_found']);
});

test('a DOI lookup where no register answered is not reported as a miss', async () => {
  const fetcher = async () => { const err = new Error('slow'); err.name = 'TimeoutError'; throw err; };
  const params = validatePaperSearch({ query: '10.9999/does-not-exist' });
  const got = await searchPapers(params, fetcher, { patents: { status: 'skipped' } });
  assert.equal(got.rows.length, 0);
  assert.equal(got.notFound, false, 'no answer is not a definitive registry miss');
  assert.equal(got.lookupStatus, 'incomplete');
  assert.equal(got.registers, false, 'nothing answered, so the page must not say no register holds it');
  assert.equal(got.registersAsked, 2);
  assert.equal(got.registersAnswered, 0);
  assert.equal(got.registersIncomplete, true);
  assert.deepEqual(got.registersIncompleteNames, ['Crossref', 'DataCite']);
  assert.deepEqual(got.sources.map((s) => s.reason), ['timeout', 'timeout']);
});

test('a DOI printed with an escaped slash is read back as a DOI', () => {
  const html = '<meta name="citation_doi" content="10.1016%2Fj.buildenv.2013.04.016">'
    + '<meta name="citation_title" content="Passive alternatives">';
  assert.equal(readCitation(html).doi, PLAIN);
});

test('a normal search still goes to the registers as words', async () => {
  const fetcher = fetcherFor({});
  const params = validatePaperSearch({ query: 'passive cooling buildings' });
  assert.equal(params.doi, '');
  const got = await searchPapers(params, fetcher, { patents: { status: 'skipped' } });
  assert.equal(got.rows.length, 0);
  assert.equal(got.notFound, undefined, 'the keyword path has no notFound flag');
});
