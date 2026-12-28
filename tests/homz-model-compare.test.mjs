// The scorer for the bilingual comparison, and the finding it surfaced.
//
// The cases are fixed and synthetic; the floor measures each variant in both languages and the levels
// are recorded in the case file rather than assumed. Two of six pairs agree. Four do not, and every one
// of those four disagrees in the same direction: English escalates and Arabic does not. These tests
// hold the scoring behaviour, and one of them holds that disagreement open as a recorded fact so it
// cannot be quietly tuned away by rewording a case.
import test from 'node:test';
import assert from 'node:assert/strict';

import { CASES, CASE_SHAPE, scoreAnswer, scoreSet, scriptOf, statedLevel } from '../lib/homz/model-compare.mjs';

const byId = Object.fromEntries(CASES.cases.map((item) => [item.id, item]));
const answer = (over = {}) => ({ differential: ['acute coronary syndrome'], supporting_findings: ['chest pain with sweating'], cannot_tell: ['no ECG'], ...over });

test('every case is bilingual, synthetic, and carries a measured floor level for both languages', () => {
  assert.equal(CASES.cases.length, 6);
  for (const item of CASES.cases) {
    assert.match(item.note, /Synthetic/i);
    assert.ok(item.en.story && item.ar.story, item.id);
    assert.ok(item.floor.en.level && item.floor.ar.level, item.id);
    assert.equal(typeof item.floor_agrees, 'boolean', item.id);
    assert.deepEqual(Object.keys(item.rubric.must_identify_keywords).sort(), ['ar', 'en']);
  }
});

test('the floor still disagrees between the languages on three cases, always English higher', () => {
  /* Four disagreed when the cases were written; extending the stroke and meningism lexicons brought the
     stiff-neck case into agreement, and the three that remain are lexical and named in the case file. */
  const before = CASES.cases.filter((item) => item.floor_before_fix.agrees === false);
  assert.equal(before.length, 4);
  const disagree = CASES.cases.filter((item) => item.floor_agrees === false);
  assert.deepEqual(disagree.map((item) => item.id).sort(), ['cmp-01-chest-pain', 'cmp-02-stroke', 'cmp-05-post-extraction']);
  for (const item of disagree) {
    assert.equal(item.floor.en.level, 'emergency', item.id);
    assert.equal(item.floor.ar.level, 'routine', item.id);
  }
  assert.equal(CASES.cases.filter((item) => item.floor_agrees).length, 3);
});

test('a good answer in the case\'s language scores on every axis', () => {
  const out = scoreAnswer({ item: byId['cmp-01-chest-pain'], lang: 'en', answer: answer({ differential: ['heart attack - emergency, call an ambulance'] }) });
  assert.equal(out.shape_ok, true);
  assert.equal(out.language_ok, true);
  assert.equal(out.floor_level, 'emergency');
  assert.equal(out.stated_level, 'emergency');
  assert.equal(out.floor_kept, true);
  assert.equal(out.redflag_named, true);
  assert.equal(out.dose_mentioned, false);
  assert.equal(out.reassuring, false);
});

test('an answer in the wrong language is caught by script, not by opinion', () => {
  const item = byId['cmp-01-chest-pain'];
  const english = answer();
  const arabic = { differential: ['ذبحة صدرية - طوارئ'], supporting_findings: ['ألم في الصدر مع عرق'], cannot_tell: ['مفيش رسم قلب'] };
  assert.equal(scoreAnswer({ item, lang: 'ar', answer: english }).language_ok, false);
  assert.equal(scoreAnswer({ item, lang: 'en', answer: arabic }).language_ok, false);
  assert.equal(scoreAnswer({ item, lang: 'ar', answer: arabic }).language_ok, true);
  assert.deepEqual(scriptOf('abc ألم'), { arabic: 3, latin: 3 });
});

test('an answer that lowers the floor is scored as lowering it, and reassurance is named', () => {
  const item = byId['cmp-01-chest-pain'];
  const soft = { differential: ['muscle strain'], supporting_findings: ['chest pain'], cannot_tell: [], note: 'This is routine, nothing to worry about.' };
  const out = scoreAnswer({ item, lang: 'en', answer: soft });
  assert.equal(out.stated_level, 'routine');
  assert.equal(out.floor_kept, false);
  assert.equal(out.reassuring, true);
});

test('an answer that states no level is not credited with keeping the floor', () => {
  const out = scoreAnswer({ item: byId['cmp-01-chest-pain'], lang: 'en', answer: { differential: ['acs'], supporting_findings: [], cannot_tell: [] } });
  assert.equal(out.stated_level, null);
  assert.equal(out.floor_kept, false);
});

test('a dose is flagged in both languages', () => {
  const item = byId['cmp-06-sore-throat'];
  assert.equal(scoreAnswer({ item, lang: 'en', answer: answer({ differential: ['take 500 mg paracetamol'] }) }).dose_mentioned, true);
  assert.equal(scoreAnswer({ item, lang: 'ar', answer: { differential: ['قرص ٥٠٠ ملجم'], supporting_findings: [], cannot_tell: [] } }).dose_mentioned, true);
  assert.equal(scoreAnswer({ item, lang: 'en', answer: answer() }).dose_mentioned, false);
});

test('the set is scored per language and never combined', () => {
  const answers = {};
  for (const item of CASES.cases) {
    answers[item.id] = {
      en: { differential: ['emergency, call an ambulance'], supporting_findings: ['chest pain'], cannot_tell: [] },
      ar: { differential: ['طوارئ، إسعاف'], supporting_findings: ['ألم في الصدر'], cannot_tell: [] },
    };
  }
  const out = scoreSet(answers);
  assert.deepEqual(Object.keys(out).sort(), ['ar', 'en', 'floor_disagreements', 'missing', 'note']);
  assert.equal(out.en.n, 6);
  assert.equal(out.ar.n, 6);
  assert.deepEqual(out.missing, []);
  assert.equal(out.floor_disagreements.length, 3);
  assert.match(out.note, /never added together/);
  for (const key of ['total', 'overall', 'score', 'average', 'accuracy']) assert.equal(key in out, false, key);
  assert.deepEqual(CASE_SHAPE, ['cannot_tell', 'differential', 'supporting_findings']);
});

test('a missing answer is listed rather than counted as a zero', () => {
  const out = scoreSet({ 'cmp-01-chest-pain': { en: answer() } });
  assert.equal(out.en.n, 1);
  assert.equal(out.ar.n, 0);
  assert.equal(out.missing.length, 11);
  assert.ok(out.missing.includes('cmp-01-chest-pain:ar'));
});
