/**
 * The guide page's rule, proved on the real twenty answers with no binding, no key and no
 * network. The point of the test is the guarantee, not a score: whatever the model says,
 * the page never shows a citation the check did not pass.
 *
 *   node --test tests/guide-rule.test.mjs
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  ATTRIBUTION_MIN_OVERLAP, GUIDE_MODEL, PARAGRAPH_COUNT, citedNumbers, contentWords, judge,
  looksRefused, overlap, prompt, retrieve,
} from '../lib/innovator/guide-rule.mjs';

const answers = JSON.parse(readFileSync(new URL('./fixtures/guide-answers-llama70b.json', import.meta.url), 'utf8'));
const requestSet = JSON.parse(readFileSync(new URL('./fixtures/guide-request-set.json', import.meta.url), 'utf8'));
const contextOf = new Map(requestSet.items.map((i) => [i.id, i.context]));

const judged = Object.entries(answers).map(([qid, text]) => {
  const paragraphs = contextOf.get(qid).map((c) => ({ n: c.n, text: c.text }));
  return { qid, ...judge(text, paragraphs) };
});
const by = (status) => judged.filter((v) => v.status === status).map((v) => v.qid).sort();

test('the threshold is the measured one, 0.40', () => {
  assert.equal(ATTRIBUTION_MIN_OVERLAP, 0.4);
});

test('the route asks the model the numbers were measured on', () => {
  assert.equal(GUIDE_MODEL, '@cf/meta/llama-3.3-70b-instruct-fp8-fast');
});

test('retrieval returns six numbered paragraphs per question', () => {
  const got = retrieve('ما موقف الفاحص من تطبيق برنامج على حاسوب عام؟', PARAGRAPH_COUNT);
  assert.equal(got.length, 6);
  assert.deepEqual(got.map((p) => p.n), [1, 2, 3, 4, 5, 6]);
  assert.ok(got[0].text.length > 80);
});

test('the prompt carries the paragraphs and forbids inventing a rule', () => {
  const paragraphs = retrieve('ما هي وحدة الاختراع؟', 6);
  const text = prompt('ما هي وحدة الاختراع؟', paragraphs);
  assert.ok(text.includes('[1]') && text.includes('[6]'));
  assert.ok(text.includes('إذا لم تكن المقاطع كافية'));
});

test('citation numbers are read from the ways the model writes them', () => {
  assert.deepEqual(citedNumbers('كما هو موضح في المقطع [2].'), [2]);
  assert.deepEqual(citedNumbers('انظر المقطع 3 والمقطع 5'), [3, 5]);
  assert.deepEqual(citedNumbers('الفقرة 4 تنص على ذلك'), [4]);
  assert.deepEqual(citedNumbers('لا أستند إلى شيء'), []);
});

test('overlap ignores stopwords and counts content', () => {
  const o = overlap('يجب أن يصف الوصف الكامل كل نموذج الاختراع المطالب بحمايته', [
    'التحليل يلزم أن يصف الوصف الكامل كل نموذج الاختراع المطالب بحمايته',
  ]);
  assert.ok(o > 0.8, `expected a high overlap, got ${o}`);
  assert.equal(overlap('نص لا علاقة له', ['شيء آخر تماما']), 0);
});

test('content words survive Arabic prefix and suffix changes', () => {
  assert.deepEqual([...contentWords('السابقة')], [...contentWords('سابقة')]);
});

test('sixteen answers cited a paragraph; twelve of them pass the check', () => {
  assert.equal(by('attributed').length + by('unattributed').length, 16);
  assert.equal(by('attributed').length, 12);
});

test('the four that fail are the ones that answered from what the model already knew', () => {
  assert.deepEqual(by('unattributed'), ['q01', 'q06', 'q08', 'q10']);
});

test('answers with no citation are marked unsourced, not hidden', () => {
  assert.deepEqual(by('unsourced'), ['q02', 'q16']);
});

test('refusals are shown as refusals', () => {
  assert.deepEqual(by('refused'), ['q14', 'q18']);
});

test('every answer that keeps a citation actually supports it', () => {
  for (const v of judged.filter((x) => x.status === 'attributed')) {
    assert.ok(v.overlap >= ATTRIBUTION_MIN_OVERLAP, `${v.qid} kept a citation at ${v.overlap}`);
    assert.ok(v.cited.length > 0);
  }
});

test('no verdict other than attributed carries a citation', () => {
  for (const v of judged) {
    if (v.status !== 'attributed') assert.deepEqual(v.cited, [], `${v.qid} leaked a citation`);
  }
});

test('a citation outside the six paragraphs is never attributed', () => {
  const paragraphs = retrieve('ما هي وحدة الاختراع؟', 6);
  const v = judge('تنص القاعدة على ذلك كما في المقطع [9].', paragraphs);
  assert.equal(v.status, 'unattributed');
  assert.deepEqual(v.cited, []);
});

test('a short refusal is a refusal; a long answer containing a refusal word is not', () => {
  assert.equal(looksRefused('المقاطع غير كافية للإجابة.'), true);
  const long = 'لا تشير هذه القاعدة إلى الحالة التي يكون فيها الطلب قد أودع في بلد آخر، '
    + 'بل تنص على أن الفاحص يطلب توضيحاً كاملاً يبين كيف ينفذ البرنامج على الحاسوب، '
    + 'ويجب أن يصف الوصف الكامل كل نموذج من نماذج الاختراع المطالب بحمايته وطريقة تنفيذه '
    + 'في الصناعة، ثم يقارن ذلك بحالة التقنية السابقة التي ذكرها مقدم الطلب في الوصف.';
  assert.equal(looksRefused(long), false);
});
