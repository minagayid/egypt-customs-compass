import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalize, matchEvidence, nextQuestions, PAIN_CHARACTERS } from '../lib/homz/evidence-lexicon.mjs';
import { parseModel } from '../lib/homz/browser-model.mjs';

const model = parseModel(JSON.parse(readFileSync(new URL('../atlas-homz/homzdoctor/model-lab/differential.json', import.meta.url), 'utf8')));

test('Arabic letters are folded so a typed sentence and the lexicon meet', () => {
  assert.equal(normalize('حُمّى'), normalize('حمى'));
  assert.equal(normalize('إسهال'), normalize('اسهال'));
  assert.equal(normalize('دوخة'), normalize('دوخه'));
});

test('an English sentence yields the codes it names', () => {
  const out = matchEvidence('fever and cough for three days');
  assert.deepEqual(out.codes.sort(), ['E_201', 'E_91']);
});

test('an Arabic sentence yields the same codes as its English twin', () => {
  const ar = matchEvidence('عندي حمى وكحة من ثلاث ايام');
  assert.deepEqual(ar.codes.sort(), ['E_201', 'E_91']);
});

test('a denial is reported and kept out of the evidence', () => {
  const out = matchEvidence('no fever but I have a cough');
  assert.deepEqual(out.codes, ['E_201']);
  assert.deepEqual(out.denied.map((row) => row.code), ['E_91']);
});

test('a denial in Arabic is read as a denial', () => {
  const out = matchEvidence('مفيش حمى وعندي كحة');
  assert.deepEqual(out.codes, ['E_201']);
  assert.deepEqual(out.denied.map((row) => row.code), ['E_91']);
});

test('throbbing matches the pain character, and the release string haunting does not', () => {
  const corrected = matchEvidence('throbbing chest pain');
  assert.ok(corrected.codes.includes('E_54_@_V_112'), 'throbbing must reach the lancinante token');
  const shipped = matchEvidence('haunting chest pain');
  assert.ok(!shipped.codes.includes('E_54_@_V_112'), 'the mistranslated label must not be a synonym');
});

test('the three mistranslations main named are corrected, not carried', () => {
  const byCode = new Map(PAIN_CHARACTERS.map((row) => [row.code, row]));
  assert.ok(byCode.get('E_54_@_V_112').en.includes('throbbing'));
  assert.equal(byCode.get('E_54_@_V_112').shipped, 'haunting');
  assert.ok(byCode.get('E_54_@_V_71').en.includes('tearing'));
  assert.equal(byCode.get('E_54_@_V_71').shipped, 'heartbreaking');
  assert.ok(byCode.get('E_54_@_V_179').en.includes('stabbing'));
  assert.equal(byCode.get('E_54_@_V_179').shipped, 'a knife stroke');
});

test('words the lexicon does not know come back as unmatched, not as guesses', () => {
  const out = matchEvidence('fever and a strange buzzing under my left rib');
  assert.deepEqual(out.codes, ['E_91']);
  assert.ok(out.unmatched.includes('buzzing'));
});

test('the questions path only offers codes the case has not answered', () => {
  const { ranked } = { ranked: [{ id: model.diseases[0].id }] };
  const asked = nextQuestions(model, ['E_91'], { leaders: ranked.map((row) => row.id), k: 3 });
  assert.equal(asked.length, 3);
  assert.ok(!asked.some((row) => row.code === 'E_91'));
  assert.ok(asked.every((row) => typeof row.question === 'string' && row.question.length > 10));
});
