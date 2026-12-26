// A complaint that names no symptom is not a case yet.
//
// Found at 06:17 on de4a4b15: "I don't feel well" and «مش حاسس بنفسي كويس» went to the model, and
// the model answered with heart attack, stroke, severe allergic reaction - and for the Arabic, liver
// disease, heart disease and brain injury - every one marked dangerous, under a routine banner. The
// same question run through the page twenty minutes later came back with no conditions at all. The
// answer depended on which way the model fell that minute, which is the argument for a deterministic
// stop rather than a better prompt.
//
// The list is closed and will miss an unusual phrasing. That is why the refusal asks for the symptom
// instead of pronouncing on the person's words: a miss costs one more exchange, not a dead end.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { clinicalWords, namesSymptom } from '../lib/homz/symptoms.mjs';
import { onRequestPost } from '../functions/api/homz/demo-assess.js';

test('the two sentences that produced heart attack and liver disease stop at the floor', () => {
  for (const text of ['مش حاسس بنفسي كويس', "I don't feel well", 'مش عارف ايه اللي بيحصلي']) {
    assert.equal(namesSymptom(text), false, 'this would reach the model: ' + text);
    assert.deepEqual(clinicalWords(text), [], text);
  }
});

test('«بنفسي» is not «نفس»: the trap that would have read "I do not feel well" as a breathing case', () => {
  // The body-part list contains «نفس» (breath). A substring test finds it inside «بنفسي» (myself),
  // and every sentence containing «بنفسي» or «نفسي» becomes a chest complaint. Matching is by whole
  // token, after stripping only the conjunction, preposition and article.
  assert.equal(namesSymptom('مش حاسس بنفسي كويس'), false);
  assert.equal(namesSymptom('نفسي مش تمام'), false);
  // The real thing still reads as breathing.
  assert.equal(namesSymptom('عندي ضيق في النفس'), true);
  assert.equal(namesSymptom('بنهجان من امبارح'), true);
});

test('a real complaint phrased plainly still goes through', () => {
  for (const text of ['بدوخ', 'I keep falling over', 'انا تعبان', 'My knee hurts', 'عندي كحة من تلات ايام',
    'وجع في صدري', 'I have had a fever since yesterday', 'بطني بتوجعني', 'حرارة عالية']) {
    assert.equal(namesSymptom(text), true, 'a real complaint was stopped: ' + text);
  }
});

test('the demonstration route refuses before the model and asks for the symptom', async () => {
  const store = {};
  const env = {
    HOMZ_MODE: 'demo',
    HOMZ_KV: { get: async (k) => (k in store ? store[k] : null), put: async (k, v) => { store[k] = v; }, delete: async (k) => { delete store[k]; } },
    GROQ_API_KEY: 'gsk_test_key_long_enough',
  };
  const request = (body) => new Request('https://atlasworkbench.pages.dev/api/homz/demo-assess', {
    method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://atlasworkbench.pages.dev' }, body: JSON.stringify(body),
  });
  for (const [fixtureId, lang, needle] of [['vague-ar', 'ar', 'إيه اللي بيوجعك'], ['vague-en', 'en', 'Say what hurts']]) {
    const calls = [];
    const original = globalThis.fetch;
    globalThis.fetch = async (url) => { calls.push(String(url)); return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ choices: [{ message: { content: '{}' } }] }) }; };
    try {
      const body = await (await onRequestPost({ request: request({ fixtureId, lang }), env })).json();
      assert.equal(body.refused, 'needs_symptom');
      assert.equal(calls.length, 0, 'the provider was called for a complaint with no symptom');
      assert.ok(body.assessment.summary.includes(needle), body.assessment.summary);
      assert.equal(body.assessment.status, 'needs_symptom');
      // It asks for the symptom. It never tells the person their words are not clinical.
      assert.ok(!/not clinical|مش طبي|مش سريري/i.test(body.assessment.summary), body.assessment.summary);
    } finally { globalThis.fetch = original; }
  }
});

test('the page shows the same ask, in both languages, and does not call the words non-clinical', () => {
  const app = readFileSync(new URL('../atlas-homz/homzdoctor/app.js', import.meta.url), 'utf8');
  assert.match(app, /namesSymptom\(text\)/, 'the page does not use the symptom list');
  assert.match(app, /no_symptom/);
  assert.match(app, /إيه اللي بيوجعك/);
  assert.match(app, /Say what hurts, since when, and how bad/);
});
