// I06 and I07 from Mina's Round 3 audit, proved at the layer that decides them.
//
// I06: the Studio accepts eight records and a file read from disk carries its own text,
// but the concepts route refused anything over 6,144 bytes with 413 - before a model was
// asked, on selections the page had just accepted (10,549 and 13,355 bytes measured).
// I07: a DOI lookup said "not in the registers" when Crossref answered 404 and DataCite
// had not answered at all, and a 2024 record came back under a 2020 cutoff silently.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyTextBudget, TEXT_BUDGET } from '../functions/_lib/innovator-concepts.mjs';
import { doiLookupParams, validatePaperSearch, searchPapers } from '../functions/_lib/innovator-papers.mjs';

const route = readFileSync(new URL('../functions/api/innovator/concepts.js', import.meta.url), 'utf8');

const bytes = (s) => new TextEncoder().encode(s).length;

test('a selection the Studio accepts is not refused for being ten kilobytes', () => {
  const cap = Number((route.match(/const MAX_BODY = (\d+);/) || [])[1]);
  assert.ok(cap >= 32768, 'the concepts route still refuses a body the Studio can produce: ' + cap);
});

test('the text that reaches the model is bounded per record and in total', () => {
  const items = [
    { id: 'doi:a', title: 'A', text: 'x'.repeat(9000) },
    { id: 'doi:b', title: 'B', text: 'ي'.repeat(5000) },
    { id: 'doi:c', title: 'C', text: 'z'.repeat(12000) },
  ];
  const got = applyTextBudget(items);
  assert.equal(got.items.length, 3, 'no record is dropped for being long');
  for (const item of got.items) {
    assert.ok(bytes(item.text) <= TEXT_BUDGET.perDocument + 3, item.id + ' kept ' + bytes(item.text) + ' bytes');
  }
  assert.ok(got.sent <= TEXT_BUDGET.aggregate + 600, 'the selection as sent is ' + got.sent + ' bytes');
  assert.equal(got.trimmed.length, 3, 'every trimmed record is named');
  /* Arabic is cut on a character boundary, not in the middle of a code point. */
  const arabic = got.items[1].text;
  assert.ok(arabic.endsWith('\u2026'), 'the trimmed Arabic record ends with the cut marker');
  assert.equal(arabic, Buffer.from(arabic, 'utf8').toString('utf8'), 'the Arabic text is still valid UTF-8');
});

test('one record under the budget is sent whole, and the answer says nothing was trimmed', () => {
  const got = applyTextBudget([{ id: 'doi:a', title: 'A', text: 'short text' }]);
  assert.equal(got.trimmed.length, 0);
  assert.equal(got.items[0].text, 'short text');
});

const crossrefWork = (doi, year) => ({
  status: 'ok',
  message: {
    DOI: doi, title: ['A record'], type: 'journal-article',
    author: [{ family: 'Author' }], issued: { 'date-parts': [[year]] },
    'container-title': ['Journal'], 'is-referenced-by-count': 1, URL: `https://doi.org/${doi}`,
  },
});

function fetcherFor(map) {
  const fn = async (url) => {
    const hit = Object.keys(map).find((k) => String(url).startsWith(k));
    if (!hit) return { ok: false, status: 404, json: async () => ({}) };
    const value = map[hit];
    if (value && value.__fail) return { ok: false, status: value.__fail, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => value };
  };
  return fn;
}

const DOI = '10.1016/j.buildenv.2013.04.016';

test('a register that never answered is not a register with nothing in it', async () => {
  /* Crossref holds the number; DataCite is down. The page must not say the registers
     answered, because one of them did not. */
  const fetcher = fetcherFor({
    'https://api.crossref.org/works/': crossrefWork(DOI, 2013),
    'https://api.datacite.org/dois/': { __fail: 503 },
  });
  const got = await searchPapers(validatePaperSearch({ query: DOI }), fetcher, { patents: { status: 'skipped' } });
  assert.equal(got.rows.length, 1, 'the register that answered still shows its row');
  assert.equal(got.registersAsked, 2);
  assert.equal(got.registersAnswered, 1);
  assert.equal(got.registersIncomplete, true, 'a half-searched number is named as such');
  assert.deepEqual(got.registersIncompleteNames, ['DataCite']);
});

test('notFound is only said when both registers answered and neither holds it', async () => {
  const both404 = fetcherFor({});
  const miss = await searchPapers(validatePaperSearch({ query: DOI }), both404, { patents: { status: 'skipped' } });
  assert.equal(miss.notFound, true);
  assert.equal(miss.lookupStatus, 'not_found');
  assert.equal(miss.registers, true, 'two 404s are two answers');
  assert.equal(miss.registersAnswered, 2);
  assert.equal(miss.registersIncomplete, false);

  const halfDown = fetcherFor({ 'https://api.datacite.org/dois/': { __fail: 503 } });
  const partial = await searchPapers(validatePaperSearch({ query: DOI }), halfDown, { patents: { status: 'skipped' } });
  assert.equal(partial.rows.length, 0);
  assert.equal(partial.notFound, false, 'a partial search cannot prove absence');
  assert.equal(partial.lookupStatus, 'incomplete');
  assert.equal(partial.registers, false, 'one register never spoke, so the number was not fully searched');
  assert.equal(partial.registersAnswered, 1);
  assert.equal(partial.registersIncomplete, true);
  assert.deepEqual(partial.registersIncompleteNames, ['DataCite']);
  assert.deepEqual(partial.sources.map((s) => s.reason), ['not_found', 'upstream_error']);
});

test('a record outside the date range is shown, and says that it is outside', async () => {
  const fetcher = fetcherFor({ 'https://api.crossref.org/works/': crossrefWork(DOI, 2024) });
  const params = validatePaperSearch({ query: DOI, to: '2020-12-31' });
  const got = await searchPapers(params, fetcher, { patents: { status: 'skipped' } });
  assert.equal(got.rows.length, 1, 'a number asked for by hand is still answered');
  assert.equal(got.rows[0].outsideRange, true, 'the row carries that it is outside the range');
  assert.equal(got.outsideRange, true);
  assert.deepEqual(got.outsideRangeRows, [{ id: got.rows[0].id, date: '2024', precision: 'year' }], 'the year is compared as a year, not stretched into a day');
});

test('a record inside the range is not marked', async () => {
  const fetcher = fetcherFor({ 'https://api.crossref.org/works/': crossrefWork(DOI, 2013) });
  const got = await searchPapers(validatePaperSearch({ query: DOI, to: '2020-12-31' }), fetcher, { patents: { status: 'skipped' } });
  assert.equal(got.outsideRange, false);
  assert.equal(got.rows[0].outsideRange, undefined);
});

test('the route carries the reader\'s date range into a DOI lookup', () => {
  /* The route built its DOI params with from:'' and to:'', so the range never reached
     searchPapers and a 2024 record came back under a 2020 cutoff unmarked - the audit's
     second I07 defect, one layer above the lib fix. */
  const params = doiLookupParams({ query: DOI, to: '2020-12-31' });
  assert.equal(params.doi, DOI);
  assert.equal(params.to, '2020-12-31', 'the cutoff reaches the lookup');
  assert.equal(doiLookupParams({ query: 'passive cooling' }), null, 'a phrase is not a DOI lookup');
  const route = readFileSync(new URL('../functions/api/innovator/papers.js', import.meta.url), 'utf8');
  assert.ok(route.includes('doiLookupParams('), 'the route no longer carries the range');
  assert.ok(!/from: '', to: ''/.test(route), 'the route still blanks the date range on a DOI lookup');
});

test('#88: the line above Combine says what is sent, what it costs, and what is unknown', () => {
  /* The QA lane walked b80a8287 and found the panel holding only "What the model read" and
     the button: the press spends model capacity and nothing said so before it happened.
     The line must be on the page before the press, it must name the cost, and because the
     page cannot read the provider's counters it must say that rather than invent a number. */
  const page = readFileSync(new URL('../atlas-pages/innovator.js', import.meta.url), 'utf8');
  assert.match(page, /id = 'cc-cost'/, 'there is no cost line');
  assert.match(page, /insertBefore\(ccCostNote, ccRun\)/, 'the cost line is not above the Combine button');
  assert.match(page, /cannot read how much of it is left/, 'the line does not say what it cannot know');
  assert.match(page, /L\('cc_cost'/, 'the line is not translated');
  const dicts = ['../scripts/build-atlas-pages.py', '../scripts/atlas_de.py', '../scripts/atlas_es.py',
    '../scripts/atlas_fr.py', '../scripts/atlas_hi.py', '../scripts/atlas_ru.py', '../scripts/atlas_zh.py'];
  for (const rel of dicts) {
    assert.ok(readFileSync(new URL(rel, import.meta.url), 'utf8').includes('cc_cost='), rel + ' has no cost line');
  }
});
