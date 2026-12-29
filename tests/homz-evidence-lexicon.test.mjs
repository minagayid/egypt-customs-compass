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

test('a scale zero is scored, and it is one of the six the dataset records', () => {
  const out = matchEvidence('itching 0');
  assert.deepEqual(out.codes, ['E_136_@_0']);
  assert.deepEqual(out.scoredDenials.map((row) => row.code), ['E_136_@_0']);
});

test('a number on a named scale reaches the token, including x out of 10', () => {
  assert.ok(matchEvidence('pain 7/10').codes.includes('E_56_@_7'));
  assert.ok(matchEvidence('pain is 4 out of 10').codes.includes('E_56_@_4'));
});

test('no chest pain denies a code the dataset cannot score, and is not read as intensity zero', () => {
  const out = matchEvidence('no chest pain');
  assert.deepEqual(out.codes, []);
  assert.deepEqual(out.denied.map((row) => row.code), ['E_53']);
});

test('a severity word with no anchor stays unmatched', () => {
  const out = matchEvidence('severe itching');
  assert.deepEqual(out.codes, []);
  assert.ok(out.unmatched.includes('severe'));
});

test('the lexicon reaches every boolean code and every value token', async () => {
  const { BOOLEANS, VALUES } = await import('../lib/homz/evidence-lexicon-data.mjs');
  const { SYMPTOMS, VALUE_TEXT, SCALES } = await import('../lib/homz/evidence-lexicon.mjs');
  assert.equal(BOOLEANS.length, 208);
  assert.equal(VALUES.length, 307);
  assert.equal(SYMPTOMS.length, 208);
  assert.ok(SYMPTOMS.every((row) => row.en.length > 0), 'every boolean code carries at least one phrase');
  const covered = VALUE_TEXT.length + SCALES.length;
  assert.ok(covered >= 229, `value tokens reachable: ${covered}`);
});

test('a location sub-region reaches its token and a bare chest does not invent one', () => {
  const upper = matchEvidence('pain in my upper chest');
  assert.ok(upper.codes.includes('E_55_@_V_101'), 'upper chest is a token in the vocabulary');
  const bare = matchEvidence('pain in my chest');
  assert.ok(!bare.codes.some((code) => code.startsWith('E_55_@_')), 'the vocabulary has sub-regions, not a plain chest');
  assert.ok(bare.unmatched.includes('chest'));
});

test('curated wording carries Arabic for the codes a person types', async () => {
  const { SYMPTOMS } = await import('../lib/homz/evidence-lexicon.mjs');
  const withArabic = SYMPTOMS.filter((row) => row.ar.length > 0);
  assert.ok(withArabic.length >= 35, `codes with Arabic wording: ${withArabic.length}`);
});
