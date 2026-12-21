// The trained classifier names a heading from the words alone, so it can place
// an article of footwear in a machine chapter. A heading that cannot hold the
// article is dropped before it can speak, and the confidence is not restated
// over the survivors.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { allows, articleFamily, chapterOf, implausible } from '../lib/customs/chapter-guard.mjs';
import { createTrained } from '../lib/customs/trained.mjs';

const asset = JSON.parse(readFileSync(new URL('../data/customs/heading-model.json', import.meta.url), 'utf8'));
const model = createTrained(asset);
const headings = (text) => (model.rank(text, 3) || []).map((r) => r.heading);

test('the chapter is the first two digits of the heading', () => {
  assert.equal(chapterOf('6403'), '64');
  assert.equal(chapterOf('8481100010'), '84');
  assert.equal(chapterOf(null), '');
});

test('footwear is recognised from the article noun, and a machine chapter does not hold it', () => {
  const family = articleFamily("ladies sandals with leather straps");
  assert.equal(family && family.id, 'footwear');
  assert.equal(allows(family, '6403'), true);
  assert.equal(allows(family, '8481'), false);
  assert.equal(allows(family, '8516'), false);
  assert.deepEqual(implausible('8481', 'ladies sandals with leather straps'),
    { family: 'footwear', chapter: '84', chapters: ['64'] });
});

test('a noun inside another product name is not the article', () => {
  for (const text of ['shoe polish', 'shoe lasts of wood', 'shoe brush', 'boot laces', 'shoe trees']) {
    assert.equal(articleFamily(text), null, `${text} is not footwear`);
  }
});

test('a description naming no known article leaves every heading eligible', () => {
  assert.equal(articleFamily('hydraulic control valve for heating'), null);
  assert.equal(allows(null, '8516'), true);
  assert.equal(implausible('8516', 'hydraulic control valve for heating'), null);
});

test('the real model never answers footwear with a heading outside chapter 64', () => {
  for (const text of [
    'ladies sandals with leather straps',
    'canvas sneakers low top',
    'safety boots steel toe',
    'orthopedic shoes',
    'men\'s leather sneakers size 42',
  ]) {
    for (const heading of headings(text)) {
      assert.equal(chapterOf(heading), '64', `${text} answered with ${heading}`);
    }
  }
});

test('the guard leaves an ordinary machine description exactly where it was', () => {
  const ranked = model.rank('hydraulic control valve for heating', 3);
  assert.equal(ranked[0].heading, '8516');
});

test('narrowing the field does not raise the confidence of what survives', () => {
  /* The total is taken over every class, so a footwear answer is worth less
     after the machine chapters are dropped than the top of a short list would
     suggest. This is the property that keeps the 0.8 gate honest. */
  const ranked = model.rank('ladies sandals with leather straps', 3);
  assert.ok(ranked.length > 0);
  for (const row of ranked) assert.ok(row.confidence < 0.8, `${row.heading} at ${row.confidence} would speak`);
});
