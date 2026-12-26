// A dangerous condition must not sit under a routine banner without a word.
//
// At 06:17 on de4a4b15 the model returned heart attack, stroke and severe allergic reaction marked
// dangerous for "I don't feel well", and liver, heart and brain disease for «مش حاسس بنفسي كويس»,
// with level routine. A person reading "routine" beside a heart attack is being told two
// contradictory things and will believe the banner.
//
// Raising the level was tried and refused: the same model marks pneumonia and meningitis dangerous
// for a two-day sore throat, so a banner that is always urgent carries no information, and it would
// put the page above the fixed screen in the direction the screen exists to prevent. So the page
// says it plainly and the level stays where the screen put it.
import test from 'node:test';
import assert from 'node:assert/strict';

import { dangerousNote } from '../functions/api/homz/assess.js';
import { onRequestPost } from '../functions/api/homz/demo-assess.js';

test('the note appears only for a dangerous row under a routine level', () => {
  const dangerous = { differential: [{ condition: 'heart attack', dangerous: true }, { condition: 'viral illness', dangerous: false }] };
  const plain = { differential: [{ condition: 'viral illness', dangerous: false }] };
  assert.match(dangerousNote('routine', dangerous, false), /needs urgent care/);
  assert.match(dangerousNote('routine', dangerous, true), /رعاية عاجلة/);
  assert.equal(dangerousNote('routine', plain, false), '');
  assert.equal(dangerousNote('urgent', dangerous, false), '');
  assert.equal(dangerousNote('emergency', dangerous, false), '');
});

test('the route puts the sentence beside the reading, in the language of the case', async () => {
  const store = {};
  const env = {
    HOMZ_MODE: 'demo',
    HOMZ_KV: { get: async (k) => (k in store ? store[k] : null), put: async (k, v) => { store[k] = v; }, delete: async (k) => { delete store[k]; } },
    GROQ_API_KEY: 'gsk_test_key_long_enough',
  };
  const request = (body) => new Request('https://atlasworkbench.pages.dev/api/homz/demo-assess', {
    method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://atlasworkbench.pages.dev' }, body: JSON.stringify(body),
  });
  const reading = (lang) => JSON.stringify({
    echo: lang === 'ar' ? 'زوري بيوجعني وسخونية بقالي يومين' : 'sore throat and fever for two days',
    severity_class: 'routine',
    summary: lang === 'ar' ? 'التهاب حلق مع سخونية' : 'sore throat with fever',
    differential: [{ condition: lang === 'ar' ? 'التهاب رئوي' : 'pneumonia', why: 'fever', dangerous: true }],
    tests: [],
  });
  for (const [fixtureId, lang, needle] of [['throat', 'en', 'needs urgent care'], ['throat-ar', 'ar', 'رعاية عاجلة']]) {
    const original = globalThis.fetch;
    globalThis.fetch = async () => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => ({ choices: [{ message: { content: reading(lang) } }] }) });
    try {
      const body = await (await onRequestPost({ request: request({ fixtureId, lang }), env })).json();
      assert.equal(body.refused, undefined, JSON.stringify(body).slice(0, 300));
      assert.equal(body.assessment.severity_class, 'routine', 'the level was raised');
      assert.ok(body.assessment.dangerous_note.includes(needle), JSON.stringify(body.assessment.dangerous_note));
      assert.ok(body.assessment.summary.includes(needle), 'the sentence is not in the reading the page shows');
      assert.ok(body.assessment.differential.length > 0, 'the reading itself was dropped');
    } finally { globalThis.fetch = original; }
  }
});
