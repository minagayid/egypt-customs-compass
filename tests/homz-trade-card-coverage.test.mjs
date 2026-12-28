// The coverage line, on the card itself rather than only in the coverage module.
//
// lib/homz/trade-coverage.mjs can produce the sentence, and a test can call it directly; neither of
// those puts it in front of a person. This checks the card the page renders: the Canada card carries
// the line in both languages, and a card with nothing to show stays empty rather than being used as a
// place to hang a notice.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

globalThis.document = { documentElement: { lang: 'en' }, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
globalThis.window = { addEventListener() {}, location: { pathname: '/homzdoctor/', search: '' } };
globalThis.localStorage = { getItem: () => null, setItem() {} };

const { PATHS } = await import('../atlas-homz/homzdoctor/data-lookup.mjs');
const { tradeNamesHtml } = await import('../atlas-homz/homzdoctor/topic-cards.mjs');

const file = JSON.parse(readFileSync(new URL('../data/homzdoctor/ca-trade-names.json', import.meta.url), 'utf8'));
const fakeFetch = (path) => (path === PATHS.tradeNames
  ? Promise.resolve({ ok: true, json: async () => file })
  : Promise.resolve({ ok: false, status: 404 }));

test('the Canada card carries the coverage line in English', async () => {
  const out = await tradeNamesHtml('metformin', { lang: 'en', fetchImpl: fakeFetch });
  assert.match(out.html, /Health Canada/);
  assert.match(out.html, /class="sub coverage"/);
  assert.match(out.html, /Canada register only/);
  assert.match(out.html, /Egypt/);
  assert.match(out.html, /not covered/);
});

test('the Canada card carries the coverage line in Arabic', async () => {
  const out = await tradeNamesHtml('metformin', { lang: 'ar', fetchImpl: fakeFetch });
  assert.match(out.html, /class="sub coverage"/);
  assert.match(out.html, /كندا/);
  assert.match(out.html, /مش مغطّاة/);
});

test('a card with nothing to show is still empty, with no notice attached', async () => {
  const out = await tradeNamesHtml('zzzznotaningredient', { lang: 'en', fetchImpl: fakeFetch });
  assert.equal(out.html, '');
});
