// End to end through the handler, with the real classifier and the real tariff data: a line
// whose words and whose printed code point at different headings carries both readings, and a
// line where they agree carries nothing.

import test from 'node:test';
import assert from 'node:assert/strict';

import { depsFor } from '../scripts/customs-benchmark.mjs';
import { handleEstimate } from '../lib/customs/handler.mjs';
import { marketsRoot } from './helpers/tariff-archive.mjs';

/* depsFor reads the tree unless it is told otherwise, and on a fresh checkout the GB chapters are
   still inside gb.tar.xz. Unpack them and point depsFor at the copy, so this measures the market
   rather than failing on a directory that only exists where someone extracted it. */
process.env.CUSTOMS_CHAPTERS_ROOT = marketsRoot(['eg', 'gb']);

const ask = (input, jurisdiction = 'EG') => handleEstimate({ input, kind: 'text', jurisdiction }, depsFor(jurisdiction));

test('a line whose code contradicts its title comes back with both headings', async () => {
  const a = await ask('stainless steel kitchen sink 392410');
  assert.equal(a.ok, true);
  const d = a.read && a.read.code_disagreement;
  assert.ok(d, 'no disagreement attached');
  assert.equal(d.ambiguous, false);
  assert.equal(d.code, '392410');
  assert.ok(d.word_heading && d.word_heading.hs4, 'the words heading is missing');
  assert.ok(d.code_heading && d.code_heading.hs4, 'the code heading is missing');
  assert.notEqual(d.word_heading.hs4, d.code_heading.hs4);
  assert.match(d.message, /disagrees with itself/);
  assert.match(d.message, /Neither reading is being treated as correct/);
  assert.equal(d.confidence, undefined, 'a confidence number must not travel in the warning');
});

test('each heading carries an Arabic wording as well as an English one', async () => {
  const a = await ask('stainless steel kitchen sink 392410');
  const d = a.read && a.read.code_disagreement;
  assert.ok(d, 'no disagreement attached');
  /* The page is in eight languages. The Arabic page printed the English heading inside an
     Arabic sentence, so each heading now carries both wordings and the page picks. */
  assert.match(String(d.word_heading.wording_ar), /[\u0600-\u06FF]/, 'no Arabic wording on the words heading');
  assert.match(String(d.code_heading.wording_ar), /[\u0600-\u06FF]/, 'no Arabic wording on the code heading');
  assert.doesNotMatch(String(d.word_heading.wording), /[\u0600-\u06FF]/, 'the English wording is not English');
  assert.match(d.message, /Sanitary ware/, 'the message itself stays English');
});

test('the words are what get classified, not the digits', async () => {
  const a = await ask('stainless steel kitchen sink 392410');
  assert.match(String(a.read.text_used), /stainless steel kitchen sink/);
  assert.doesNotMatch(String(a.read.text_used), /392410/);
});

test('a line where the two readings agree carries no warning', async () => {
  const a = await ask('led panel light 940540');
  assert.equal(a.ok, true);
  assert.equal(a.read.code_disagreement, undefined);
});

test('a measurement is not a code and carries no warning', async () => {
  const a = await ask('stainless steel screws 4mm');
  assert.equal(a.read.code_in_line, undefined);
  assert.equal(a.read.code_disagreement, undefined);
});

test('a model number is named as ambiguous rather than chosen', async () => {
  const a = await ask('hydraulic pump model 6000 for excavator');
  const d = a.read && a.read.code_disagreement;
  assert.ok(d, 'no warning attached');
  assert.equal(d.ambiguous, true);
  assert.match(d.message, /not clear which/);
});

test('the same rule holds in another market', async () => {
  const a = await ask('glass jars with metal lids 732410', 'GB');
  assert.equal(a.ok, true);
  const d = a.read && a.read.code_disagreement;
  assert.ok(d, 'no disagreement attached for GB');
  assert.equal(d.word_heading.hs4, '7010');
  assert.equal(d.code_heading.hs4, '7324');
  assert.match(d.message, /disagrees with itself/);
});

test('a line whose words cannot be placed carries no warning, because there is nothing to compare', async () => {
  const a = await ask('glazed porcelain floor tiles 690722');
  assert.equal(a.ok, false);
  assert.equal(a.error.code, 'no_match');
  assert.equal(a.read.code_in_line, '690722');
  assert.equal(a.read.code_disagreement, undefined);
});
