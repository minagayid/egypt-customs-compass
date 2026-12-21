import test from 'node:test';
import assert from 'node:assert/strict';
import { applyRelevance, searchPapers, validatePaperSearch } from '../functions/_lib/innovator-papers.mjs';

/* The defect QA found: an Arabic query for passive cooling in buildings returned
   a basketball coaching paper as the top hit, because it matched the one word
   "passive". The register ranks by its own idea of relevance and ORs the words;
   the page has to apply the question. */

const row = (title, extra = {}) => ({ id: 'r:' + title, title, type: 'journal-article', source: 'Crossref', ...extra });

test('an Arabic query keeps the records that carry the question, not one word of it', () => {
  const rows = [
    row('التحليل الكينماتيكي للتصويب الثلاثي في كرة السلة بمدافع سلبي'),
    row('تحسين أداء مكثف منظومة تبريد نوع سبلت باستخدام تبريد تبخيري للمباني'),
    row('الاغتراب الثقافي كمؤشر سلبي للمواطنة'),
  ];
  const out = applyRelevance(rows, 'تبريد سلبي للمباني');
  assert.equal(out.relevanceDropped, 2, 'the basketball paper and the citizenship paper are not answers');
  assert.equal(out.rows.length, 1);
  assert.match(out.rows[0].title, /تبريد/);
});

test('the definite article and the prefixes do not decide relevance', () => {
  const rows = [row('عزل حراري للمباني'), row('كرة السلة')];
  const out = applyRelevance(rows, 'عزل المباني');
  assert.equal(out.rows.length, 1, 'للمباني and المباني are the same word here');
});

test('an English question drops a record that answers one word of three', () => {
  const rows = [
    row('Passive aggression in coaching: a case study'),
    row('Phase change materials for passive cooling of buildings'),
  ];
  const out = applyRelevance(rows, 'passive cooling for buildings');
  assert.equal(out.relevanceDropped, 1);
  assert.equal(out.rows[0].title, 'Phase change materials for passive cooling of buildings');
});

test('a one-word query is not filtered: there is nothing to weigh it against', () => {
  const rows = [row('Solar dryers'), row('Mango pulp')];
  assert.equal(applyRelevance(rows, 'solar').relevanceDropped, 0);
});
