// The Canadian trade-name card, and the file behind it.
//
// What is being held here: the card shows product names Health Canada's register
// lists for an active ingredient, says whose list it is and when it was taken,
// and never turns a listed product into a recommendation, an availability claim
// or a dose. The names are the register's own strings, so the tests check that a
// name coming back is one that is in the file, not one the page made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

globalThis.document = { documentElement: { lang: 'en' }, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
globalThis.window = { addEventListener() {}, location: { pathname: '/homzdoctor/', search: '' } };
globalThis.localStorage = { getItem: () => null, setItem() {} };

const { PATHS, findTradeNames, forget } = await import('../atlas-homz/homzdoctor/data-lookup.mjs');
const { tradeNamesHtml, labelsHtml } = await import('../atlas-homz/homzdoctor/topic-cards.mjs');

const file = JSON.parse(readFileSync(new URL('../data/homzdoctor/ca-trade-names.json', import.meta.url), 'utf8'));
const fakeFetch = (path) => {
  if (path !== PATHS.tradeNames) return Promise.resolve({ ok: false, status: 404 });
  return Promise.resolve({ ok: true, json: async () => file });
};

test('the file says whose list it is and when it was taken', () => {
  assert.match(file.source, /Health Canada Drug Product Database/);
  assert.match(file.licence, /Open Government Licence/);
  assert.match(String(file.retrieved), /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(file.count > 50000, 'the register product count is carried');
  assert.ok(file.ingredients.length > 4000, 'the ingredient rows are there');
});

test('a person typing an ingredient finds its Canadian product names', () => {
  const hits = findTradeNames(file, 'metformin', 2);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].ingredient, 'metformin');
  assert.ok(hits[0].names.length > 0);
});

test('a salt form lands on the base ingredient', () => {
  const hits = findTradeNames(file, 'metformin hydrochloride 500mg', 2);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].ingredient, 'metformin');
});

test('two medicines on two lines give two ingredients', () => {
  const hits = findTradeNames(file, 'metformin\natorvastatin', 2);
  assert.equal(hits.length, 2);
  assert.deepEqual(hits.map((h) => h.ingredient), ['metformin', 'atorvastatin']);
});

test('a name the file does not carry returns nothing rather than a guess', () => {
  assert.deepEqual(findTradeNames(file, 'zorblaxamab', 2), []);
  assert.deepEqual(findTradeNames(file, 'ab', 2), []);
});

test('every name shown comes out of the file itself', () => {
  const hits = findTradeNames(file, 'amoxicillin', 2);
  const row = file.ingredients.find((r) => r.i === hits[0].ingredient);
  for (const name of hits[0].names) assert.ok(row.n.includes(name), name + ' is in the file');
});

test('the card names the register, its licence and the date, and claims no dose', async () => {
  forget();
  const { html } = await tradeNamesHtml('metformin', { lang: 'en', fetchImpl: fakeFetch });
  assert.match(html, /Canadian product names/);
  assert.match(html, /Health Canada Drug Product Database/);
  assert.match(html, /Open Government Licence/);
  assert.match(html, /retrieved \d{4}-\d{2}-\d{2}/);
  assert.match(html, /Not a recommendation/);
  assert.match(html, /no dose is shown/);
});

test('the Arabic card says the same thing in Arabic', async () => {
  forget();
  const { html } = await tradeNamesHtml('metformin', { lang: 'ar', fetchImpl: fakeFetch });
  assert.match(html, /أسماء المنتجات في كندا/);
  assert.match(html, /هيلث كندا/);
  assert.match(html, /ما فيش جرعة/);
});

test('the medicine card still shows the Canadian names when no label matched', async () => {
  forget();
  const { html } = await labelsHtml('metformin', { lang: 'en', fetchImpl: fakeFetch });
  assert.match(html, /Canadian product names/);
  assert.match(html, /metformin/);
});
