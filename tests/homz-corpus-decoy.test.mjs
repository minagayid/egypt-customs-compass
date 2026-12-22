// Proof that the sentence extractor ignores source code that happens to be quoted.
//
// The first version of the corpus test took every literal in every test file, so it recorded
// fragments of JavaScript and an XSS fixture as clinical sentences. This file exists to keep that
// from coming back: the literals below are obviously not sentences, they live in a HomzDoctor test
// file where the extractor does look, and the corpus must not contain any of them.
import test from 'node:test';
import assert from 'node:assert/strict';

import { corpus, isSentence } from './homz-sentences.mjs';

const NOT_SENTENCES = [
  '<img src=x onerror=alert(1)>',
  'const draw = () => { return 1; };',
  'await page.click("#hd-one-go");',
  'assert.deepEqual(a, b);',
  'function draw() {}',
  '/api/homz/cases?id=abc',
];

test('the decoys are not sentences by the rule', () => {
  for (const text of NOT_SENTENCES) assert.equal(isSentence(text), false, text + ' was read as a sentence');
});

test('the corpus never contains them', () => {
  const sentences = new Set(corpus());
  for (const text of NOT_SENTENCES) assert.ok(!sentences.has(text), 'the corpus recorded ' + text);
});

test('and it still finds real sentences, so the filter is not just refusing everything', () => {
  const sentences = corpus();
  assert.ok(sentences.length > 500, 'the corpus collapsed to ' + sentences.length + ' sentences');
  assert.ok(sentences.some((s) => s.includes('لثتي وارمة')), 'the Arabic sentences are missing');
  assert.ok(sentences.some((s) => s.includes('my tooth was pulled')), 'the English sentences are missing');
});
