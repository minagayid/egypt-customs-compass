// The retrieval fallback: when every model is out, a question the guide's own paragraphs answer
// gets the paragraph and its number, labelled as retrieval - and a question they do not answer
// gets nothing rather than the nearest paragraph dressed as an answer.

import test from 'node:test';
import assert from 'node:assert/strict';

import { retrievalAnswer } from '../functions/api/innovator/talk.js';

const ask = (text, language = 'en') => retrievalAnswer(
  { messages: [{ role: 'user', content: text }], language }, 'out', '2026-12-26T00:00:00Z');

/* The guide's index is Arabic - 456 paragraphs of the Saudi examination guide - so a question has
   to be in the guide's own language to retrieve anything. An English question about the guide
   therefore gets the capacity sentence, which is honest: retrieval that cannot read the question
   must not answer it. */
test('a guide-shaped question comes back as a cited paragraph, labelled retrieval', () => {
  const got = ask('ايه الغرض من تقرير الفحص وما لازم يتحدد فيه عن الاختراع المطلوب حمايته؟', 'ar');
  assert.ok(got, 'nothing retrieved');
  assert.equal(got.answeredBy, 'retrieval');
  assert.equal(got.label, 'retrieval_not_a_model');
  assert.equal(got.cited.length, 1);
  assert.match(got.reply, /الدليل نفسه|استرجاع/);
  assert.match(got.reply, new RegExp('المقطع ' + got.cited[0]));
  assert.equal(got.resetAt, '2026-12-26T00:00:00Z');
  assert.ok(got.overlap >= 0.34);
});

test('the same paragraph is framed in English on the English page', () => {
  const got = ask('ايه الغرض من تقرير الفحص وما لازم يتحدد فيه عن الاختراع المطلوب حمايته؟', 'en');
  assert.ok(got, 'nothing retrieved');
  assert.match(got.reply, /guide itself, not a model/);
  assert.match(got.reply, /retrieved from the guide/);
});

test('an English question about the guide gets nothing rather than an Arabic paragraph', () => {
  assert.equal(ask('What must the examination report contain about the cited documents?'), null);
});

test('a question the guide does not cover gets nothing, not the nearest paragraph', () => {
  for (const q of [
    'How do I bake sourdough bread with a wet starter?',
    'What is the weather in Cairo tomorrow morning?',
    'x',
  ]) {
    assert.equal(ask(q), null, q);
  }
});
