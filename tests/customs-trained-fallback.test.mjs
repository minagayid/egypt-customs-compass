// When the word classifier places nothing, a classifier trained on the
// schedule's own descriptions gets one say, and only when it is sure. It names
// a heading, never a rate, and the answer says it is a guess.

import test from 'node:test';
import assert from 'node:assert/strict';
import { handleEstimate } from '../lib/customs/handler.mjs';

const lines = [
  { code: '821110', ar: 'سكاكين', duty: { raw: '30%' }, vat: { raw: '14%' } },
  { code: '821192', ar: 'سكاكين أخرى', duty: { raw: '30%' }, vat: { raw: '14%' } },
];

const deps = (guess) => ({
  classifier: { byText: async () => ({ status: 'no_match', candidates: [], head: null, headings: [] }) },
  getChapterFor: () => async () => ({ lines }),
  trained: guess ? {
    rank: () => guess,
    rows: 10137,
    headings: 678,
    metrics: { top1: 0.855, top5: 0.969 },
  } : null,
});

test('a confident trained guess becomes a labelled suggestion, not a refusal', async () => {
  const answer = await handleEstimate({ input: 'a chef knife with a wooden handle', kind: 'text' },
    deps([{ heading: '8211', confidence: 0.82, margin: 2.4 }]));
  assert.equal(answer.ok, true);
  assert.equal(answer.suggested, true);
  assert.equal(answer.needs_choice, true);
  assert.equal(answer.candidates.length, 2);
  assert.equal(answer.candidates[0].code, '821110');
  assert.equal(answer.classification.status, 'suggested');
  assert.equal(answer.classification.confidence, 0.82);
  assert.equal(answer.classification.model.top1, 0.855);
  assert.match(answer.message, /suggests heading 8211/);
  assert.match(answer.message, /guess/);
});

test('a guess the model is not sure of keeps the honest refusal', async () => {
  const answer = await handleEstimate({ input: 'a chef knife with a wooden handle', kind: 'text' },
    deps([{ heading: '8211', confidence: 0.31, margin: 0.2 }]));
  assert.equal(answer.ok, false);
  assert.equal(answer.error.code, 'no_match');
});

test('the band where the model is wrong more often than right never speaks', async () => {
  /* Measured on the held-out fifth: confidence 0.6 to 0.8 is right 45 times in
     100, 0.4 to 0.6 is right 30. A legal classification does not ship on those. */
  for (const confidence of [0.45, 0.62, 0.79]) {
    const answer = await handleEstimate({ input: 'a chef knife with a wooden handle', kind: 'text' },
      deps([{ heading: '8211', confidence, margin: 1.2 }]));
    assert.equal(answer.ok, false, `confidence ${confidence} should not speak`);
  }
});

test('with no trained model at all the refusal is unchanged', async () => {
  const answer = await handleEstimate({ input: 'a chef knife with a wooden handle', kind: 'text' }, deps(null));
  assert.equal(answer.ok, false);
  assert.equal(answer.error.code, 'no_match');
});
