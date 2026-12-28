// The trade-name card answers for one country and must say so.
//
// The ask was five countries. One has a sourced list in this repo. The rule is that a country is not
// shipped when it is not and no brand name is invented to fill the gap, so these tests hold the gap
// open: four countries marked not-shipped, each with a reason, none of them carrying a name, and a
// line on the card that says which is which instead of leaving blank space that reads as "nothing is
// registered here".
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

import { COUNTRIES, NAMED, coverageFor, coverageLine, coverageProblems, namesAllowed, notShipped, shipped } from '../lib/homz/trade-coverage.mjs';

const root = new URL('../', import.meta.url);
const file = JSON.parse(readFileSync(new URL('data/homzdoctor/ca-trade-names.json', root), 'utf8'));

test('the five countries the product names are all accounted for', () => {
  assert.deepEqual([...NAMED].sort(), ['AU', 'CA', 'EG', 'UK', 'US']);
  assert.equal(COUNTRIES.length, 5);
});

test('exactly one country is shipped, and its file exists and says whose list it is', () => {
  assert.deepEqual(shipped().map((row) => row.code), ['CA']);
  const row = coverageFor('CA');
  assert.equal(row.authority, 'Health Canada Drug Product Database');
  assert.equal(row.licence, 'Open Government Licence - Canada');
  assert.equal(row.retrieved, file.retrieved);
  assert.equal(existsSync(new URL(row.file, root)), true);
  assert.ok(file.count > 50000);
});

test('the four countries without a sourced list are marked not shipped, with a reason', () => {
  const rest = notShipped().map((row) => row.code).sort();
  assert.deepEqual(rest, ['AU', 'EG', 'UK', 'US']);
  for (const row of notShipped()) {
    assert.ok(row.why && row.why.length > 40, `${row.code} has no real reason`);
    assert.equal(namesAllowed(row.code), false);
    assert.equal('file' in row, false, `${row.code} points at a file it does not have`);
  }
});

test('the card is not allowed to show names for a country with no list', () => {
  for (const code of ['EG', 'US', 'UK', 'AU', 'ZZ', '', null]) {
    assert.equal(namesAllowed(code), false, String(code));
    assert.equal(coverageFor(code) === null || coverageFor(code).status !== 'shipped', true, String(code));
  }
  assert.equal(namesAllowed('ca'), true, 'a lower-case code still finds Canada');
  assert.equal(coverageFor('ZZ'), null, 'an unknown country is not defaulted to Canada');
});

test('the coverage line names what is covered and what is not, in both languages, with no product name', () => {
  const en = coverageLine('en');
  assert.match(en, /Canada/);
  for (const name of ['Egypt', 'United States', 'United Kingdom', 'Australia']) assert.match(en, new RegExp(name));
  assert.match(en, /An empty card does not mean no product is registered/);
  const ar = coverageLine('ar');
  assert.match(ar, /كندا/);
  for (const name of ['مصر', 'الولايات المتحدة', 'المملكة المتحدة', 'أستراليا']) assert.match(ar, new RegExp(name));
  for (const product of file.ingredients.slice(0, 200)) {
    for (const name of product.n) {
      assert.equal(en.includes(name), false, name);
      assert.equal(ar.includes(name), false, name);
    }
  }
});

test('the rows pass their own structural checks, and a broken row is caught rather than rendered', () => {
  assert.deepEqual(coverageProblems(), []);
  const broken = [
    { code: 'FR', name_en: 'France', name_ar: 'فرنسا', authority: 'ANSM', status: 'shipped' },
    { code: 'DE', name_en: 'Germany', name_ar: 'ألمانيا', authority: 'BfArM', status: 'not-shipped' },
    { code: 'CA', name_en: 'Canada', name_ar: 'كندا', authority: 'x', status: 'not-shipped', why: 'x', brands: ['Tylenol'] },
    { code: 'CA', name_en: 'Canada', name_ar: 'كندا', authority: 'x', status: 'not-shipped', why: 'x' },
  ];
  const problems = coverageProblems(broken);
  assert.match(problems.join('|'), /FR: shipped without a file/);
  assert.match(problems.join('|'), /FR: shipped without a licence/);
  assert.match(problems.join('|'), /DE: not shipped and no reason given/);
  assert.match(problems.join('|'), /CA: a coverage row may not carry product names/);
  assert.match(problems.join('|'), /a country appears twice/);
});
