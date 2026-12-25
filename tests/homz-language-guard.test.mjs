// The pattern list reads Arabic and English. A sentence in another language screens to
// "routine, nothing matched" - a check that could not read the words, reported as a clean result.
// These tests hold the guard that stops that claim, and the API rows that carried it.
import test from 'node:test';
import assert from 'node:assert/strict';

const { readableByPatternList, GUARD, PATTERN_LANGUAGES } = await import('../lib/homz/language-guard.mjs');
const { disposition } = await import('../lib/homz/disposition.mjs');
const { demoCase } = await import('../functions/api/homz/demo-case.mjs');

test('English and Arabic are readable; the other six languages the site serves are not', () => {
  const readable = [
    ['my knee has hurt on stairs for two weeks', 'en'],
    ['ركبتي بتوجعني على السلم من أسبوعين', 'ar'],
  ];
  const notReadable = [
    ['mon genou me fait mal depuis deux semaines', 'fr'],
    ['me duele la rodilla desde hace dos semanas', 'es'],
    ['mein Knie tut seit zwei Wochen weh', 'de'],
    ['моё колено болит две недели', 'ru'],
    ['मेरा घुटना दो हफ्ते से दर्द करता है', 'hi'],
    ['我的膝盖疼了两周', 'zh-hans'],
  ];
  for (const [text, locale] of readable) {
    assert.equal(readableByPatternList(text, locale).readable, true, `${locale} must be readable`);
  }
  for (const [text, locale] of notReadable) {
    const result = readableByPatternList(text, locale);
    assert.equal(result.readable, false, `${locale} must not be called screened`);
    assert.equal(result.reason, 'language');
  }
});

test('a French sentence typed on the English page is not read as English', () => {
  const result = readableByPatternList('j ai mal au genou depuis deux semaines', 'en');
  assert.equal(result.readable, false, 'the guard must not trust the declared locale alone');
  assert.ok(result.languages.includes('fr'));
});

test('the guard fails closed when both languages are present', () => {
  const result = readableByPatternList('the pain is bad, mon genou depuis hier', 'en');
  assert.equal(result.readable, false, 'an unreadable half makes the whole sentence unreadable');
});

test('the guard is data, not a language identifier', () => {
  assert.deepEqual([...PATTERN_LANGUAGES], ['en', 'ar']);
  assert.ok(Object.keys(GUARD.words).length >= 5, 'the word lists are data a reviewer can read');
  assert.ok(GUARD.threshold >= 2, 'one borrowed word is not enough to call a sentence another language');
});

test('a case that was not screened gets a disposition that says so, not a routine one', () => {
  const decided = disposition({ severity: 4 }, { screened: false, languages: ['fr'], matches: [], level: null });
  assert.equal(decided.level, null, 'an unscreened case has no level');
  assert.equal(decided.code, 'not-screened');
  assert.match(decided.reason.en, /not screened against the warning-pattern list/);
  assert.doesNotMatch(decided.reason.en, /no warning pattern/i);
});

test('the activity row does not report a check that did not run', () => {
  const record = demoCase({
    intake: { story: 'mon genou me fait mal', severity: 4 },
    triage: { screened: false, languages: ['fr'], matches: [], level: null },
    decided: { level: null, code: 'not-screened', reason: { en: 'x', ar: 'y' } },
    storyRead: {},
    labs: null,
    labsInput: null,
    completeness: () => ({}),
    now: '2026-12-25T00:00:00Z',
  });
  const row = record.provenance.find((step) => step.step === 'red-flags');
  assert.equal(row.ok, false, 'the row must not be marked ok');
  assert.match(row.detail, /not screened/i);
  assert.doesNotMatch(row.detail, /routine · 0 patterns/, 'the false claim must be gone');
});

// The defect found on the served build 23fc495f: two French sentences, one refused and one stored as
// though it had been screened. "J'ai de la fièvre depuis hier et mal à la gorge" was refused with
// reason language; "j ai mal aux dents depuis hier soir" - the same language written without accents
// or apostrophes, the way a patient writes - came back routine with an empty match list and a
// screened_at stamp. A word list that only recognises the French it happens to contain will keep
// failing on exactly that input, so the decision now also fires on one unambiguous word when the
// sentence carries no English or Arabic function word at all.
import { screen } from '../lib/homz/redflags.mjs';

test('both French spellings of the same complaint are refused the same way', () => {
  const accented = "J'ai de la fièvre depuis hier et mal à la gorge";
  const plain = 'j ai mal aux dents depuis hier soir';
  for (const text of [accented, plain]) {
    const guard = readableByPatternList(text);
    assert.equal(guard.readable, false, text);
    assert.equal(guard.reason, 'language', text);
    assert.ok(guard.languages.includes('fr'), text);
  }
});

test('no path produces a level and a stamp for input it did not screen', () => {
  const unscreened = screen('j ai mal aux dents depuis hier soir', {});
  assert.equal(unscreened.screened, false);
  assert.equal(unscreened.screened_at, null);
  assert.deepEqual(unscreened.matches, []);
  assert.equal(unscreened.reason, 'language');
  assert.ok(unscreened.languages.includes('fr'));
});

test('the English and Arabic controls are unchanged', () => {
  const english = screen('I have a sore throat since yesterday', {});
  assert.equal(english.screened, true);
  assert.ok(english.screened_at);
  const arabic = screen('عندي وجع في زوري من امبارح', {});
  assert.equal(arabic.screened, true);
  assert.ok(arabic.screened_at);
  // And a short English phrase with no function word at all is still readable, not French.
  const short = screen('knee pain', {});
  assert.equal(short.screened, true);
});
