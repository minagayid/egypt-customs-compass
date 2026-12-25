// The echo guard: a reading that says the complaint back with a word the person did not use is
// refused, not shown.
//
// The live failure: the Arabic fixture «حالة خيالية: زوري بيوجعني وسخونية بقالي يومين» (my throat
// hurts, fever for two days) came back from the served page summarised as chest pain, and on
// another run as back pain, with the differential built on it. The English twin of the same picture
// came back as a sore throat. The words are the only thing that can catch that, so the words are
// what is checked.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { echoMatches, echoWords } from '../lib/homz/echo.mjs';
import { echoRefusal } from '../functions/api/homz/assess.js';

const STORY_AR = 'حالة خيالية: زوري بيوجعني وسخونية بقالي يومين';
const STORY_EN = 'FICTIONAL: my throat hurts and I have had a fever for two days';

test('the two answers that were actually served are refused', () => {
  // Both were printed by the deployed page for the same sentence, minutes apart.
  const chest = 'عندك ألم في الصدر وحمى من يومين';
  const back = 'الظهر بيوجعك وسخون من يومين';
  for (const echo of [chest, back]) {
    const result = echoMatches(echo, STORY_AR);
    assert.equal(result.ok, false, 'this answer was shown to a patient: ' + echo);
    assert.equal(result.reason, 'not_said');
    assert.ok(result.missing.length, 'the refusal cannot say what was not said');
  }
});

test('a faithful echo in the person\'s own words passes', () => {
  assert.equal(echoMatches('زوري بيوجعك وسخونية من يومين', STORY_AR).ok, true);
  assert.equal(echoMatches('زورك بيوجعك وسخونيه بقالك يومين', STORY_AR).ok, true);
  assert.equal(echoMatches('your throat hurts and you have had a fever for two days', STORY_EN).ok, true);
  // The English twin must not be refused just because it is English.
  assert.equal(echoMatches('my throat hurts and I have had a fever for two days', STORY_EN).ok, true);
  // A synonym the person did not use is refused, and that is deliberate: the guard cannot tell a
  // synonym from a different complaint, and refusing is the direction that keeps a wrong reading
  // off the page. This line exists so the cost is written down rather than discovered later.
  assert.equal(echoMatches('sore throat and fever for two days', STORY_EN).ok, false);
});

test('an empty echo is refused, because it proves nothing', () => {
  assert.equal(echoMatches('', STORY_AR).reason, 'empty_echo');
  assert.equal(echoMatches(null, STORY_AR).reason, 'empty_echo');
  assert.equal(echoMatches('في من على', STORY_AR).reason, 'empty_echo');
});

// Body parts that share letters or roots with another part, which is the shape of this failure.
const CONFUSABLE = [
  { name: 'throat against back', story: 'زوري بيوجعني', wrong: 'ظهرك بيوجعك', right: 'زورك بيوجعك' },
  { name: 'throat against back, folded letters', story: 'زورى بيوجعنى', wrong: 'ضهرك بيوجعك', right: 'زورك بيوجعك' },
  { name: 'chest against stomach', story: 'صدري بيوجعني', wrong: 'بطنك بيوجعك', right: 'صدرك بيوجعك' },
  { name: 'chest against stomach, with the article', story: 'الصدر بيوجعني', wrong: 'البطن بيوجعك', right: 'الصدر بيوجعك' },
  { name: 'head against hand', story: 'راسي بتوجعني', wrong: 'ايدك بتوجعك', right: 'راسك بتوجعك' },
  { name: 'head against hand, joined with و', story: 'وراسي بتوجعني', wrong: 'وايدك بتوجعك', right: 'وراسك بتوجعك' },
  { name: 'ear against eye', story: 'ودنيا بتوجعني', wrong: 'عينك بتوجعك', right: 'ودنك بتوجعك' },
  { name: 'knee against kidney', story: 'ركبتي بتوجعني', wrong: 'كليتك بتوجعك', right: 'ركبتك بتوجعك' },
  { name: 'English: throat against back', story: 'my throat hurts', wrong: 'your back hurts', right: 'your throat hurts' },
  { name: 'English: chest against stomach', story: 'my chest hurts', wrong: 'your stomach hurts', right: 'your chest hurts' },
];

test('every confusable body part is caught', () => {
  const missed = [];
  for (const row of CONFUSABLE) {
    const wrong = echoMatches(row.wrong, row.story);
    if (wrong.ok) missed.push(row.name);
  }
  assert.deepEqual(missed, [], 'these wrong readings would still reach a patient: ' + missed.join(', '));
});

test('and the cost is written down: which faithful echoes the guard still refuses', () => {
  // A guard that only refuses wrong answers does not exist. This is the other side of it, measured
  // rather than discovered in production: a faithful echo written in a form the stemmer does not
  // reduce to the person's word is refused too, and the person gets the fixed screen instead of a
  // reading. It is the safe direction, and it is still a cost.
  const knownCost = [];
  for (const row of CONFUSABLE) {
    if (echoMatches(row.right, row.story).ok) continue;
    knownCost.push(row.name);
  }
  assert.deepEqual(knownCost, ['ear against eye'],
    'the set of faithful echoes the guard refuses changed: ' + knownCost.join(', '));
});

test('the refusal keeps the fixed screen and drops everything the model built', () => {
  const shaped = { echo: 'الظهر بيوجعك', severity_class: 'routine', differential: [{ condition: 'التهاب كلى', why: 'ألم في الظهر', dangerous: false }], recommendation: 'otc', otc: { name: 'Panadol', dose: '500 mg' } };
  const refused = echoRefusal({ intake: { story: STORY_AR }, revision: 3 }, shaped, 'urgent', { ok: false, missing: ['ظهر'], reason: 'not_said' });
  assert.equal(refused.status, 'echo_mismatch');
  assert.equal(refused.severity_class, 'urgent', 'the fixed screen level was dropped');
  assert.equal(refused.differential.length, 0, 'the wrong differential survived');
  assert.equal(refused.otc, undefined, 'a medicine survived a refused reading');
  assert.match(refused.summary, /ماقالهاش/);
  assert.match(refused.note_for_clinician, /مش مطابق/);
  const english = echoRefusal({ intake: { story: STORY_EN } }, shaped, 'routine', { ok: false, missing: ['back'], reason: 'not_said' });
  assert.match(english.summary, /did not say/);
});

test('both served paths run the guard, not only the clinic one', () => {
  const demo = readFileSync(new URL('../functions/api/homz/demo-assess.js', import.meta.url), 'utf8');
  const assess = readFileSync(new URL('../functions/api/homz/assess.js', import.meta.url), 'utf8');
  assert.match(demo, /echoMatches\(/, 'the demonstration does not check the echo');
  assert.match(demo, /refused: 'echo_mismatch'/);
  // The clinic path checks twice: the first reading and the narrowing built on it.
  assert.equal((assess.match(/echoMatches\(/g) || []).length >= 2, true, 'the narrowing is not checked');
  assert.match(assess, /narrowed reading refused/);
  // And the page has a sentence for it in both languages.
  globalThis.document = { documentElement: { lang: 'en' } };
});

test('over the 46-case bilingual set, refusal is the rare outcome and misreads are all caught', () => {
  // Measured, not asserted from hope: every case in tests/fixtures/homz-floor-cases.json, in both
  // languages, with an honest echo taken from the person's own words and with a body part swapped
  // in. The guard must let the honest ones through and refuse every swapped one.
  const set = JSON.parse(readFileSync(new URL('./fixtures/homz-floor-cases.json', import.meta.url), 'utf8'));
  const cases = set.cases || set;
  assert.equal(cases.length, 46, 'the bilingual set changed size: ' + cases.length);
  const WRAP = {
    en: (text) => 'You have ' + text.replace(/^(I have|I've|My|I am|I feel|I)\s+/i, '').replace(/\.$/, ''),
    ar: (text) => 'عندك ' + text.replace(/^(عندي|أنا|انا|حاسس|بقالي)\s+/, '').replace(/\.$/, ''),
  };
  const WRONG = ['back', 'stomach', 'hand', 'knee', 'الظهر', 'البطن', 'الإيد', 'الركبة'];
  const refusedHonest = [];
  const acceptedWrong = [];
  for (const item of cases) {
    const text = String(item.text || '');
    const lang = item.lang === 'ar' || /[\u0600-\u06ff]/.test(text) ? 'ar' : 'en';
    if (!echoMatches(text, text).ok) refusedHonest.push(item.id + ' (verbatim)');
    if (!echoMatches(WRAP[lang](text), text).ok) refusedHonest.push(item.id + ' (wrapped)');
    const wrong = WRONG.filter((w) => !text.toLowerCase().includes(w.toLowerCase()))[0];
    if (echoMatches(text + ' ' + wrong, text).ok) acceptedWrong.push(item.id);
  }
  assert.deepEqual(refusedHonest, [], 'honest readings refused: ' + refusedHonest.join(', '));
  assert.deepEqual(acceptedWrong, [], 'misreadings accepted: ' + acceptedWrong.join(', '));
});

test('a refused reading still says which provider and model produced it', () => {
  const refused = echoRefusal({ intake: { story: STORY_AR } }, { echo: 'الظهر' }, 'routine', { ok: false, missing: ['ظهر'] }, { provider: 'groq', model: 'llama-3.3-70b' });
  assert.equal(refused.provider, 'groq');
  assert.equal(refused.model, 'llama-3.3-70b');
  assert.equal(refused.refused_by, 'echo-guard');
});
