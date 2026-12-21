// The standing check for the warning table, both directions.
//
// This is the harness that found the two defects on 21 December: a phrase firing from inside a
// denial ("no chest pain" matched chest pain), and then a plain mention silenced by a negator
// in an earlier sentence ("No fever. Chest pain now." came back routine). It runs every phrase
// in every rule through five denial cues in both languages, and then says every rule out loud
// in words that carry no denial at all, so a phrase that can never fire is caught too.
//
// Run it whenever redflags.mjs or negation.mjs changes. A rule that stops firing, or a phrase
// that fires from a denial, is a defect in one of those two files.
import test from 'node:test';
import assert from 'node:assert/strict';

import { screen, RULES, normalize } from '../functions/api/homz/redflags.mjs';

const ids = (text, options) => screen(text, options).matches.map((m) => m.id);

// The cues a person actually writes, in the language of the phrase.
const DENIALS = [
  (phrase) => 'no ' + phrase,
  (phrase) => 'denies ' + phrase,
  (phrase) => 'without ' + phrase,
  (phrase) => 'مفيش ' + phrase,
  (phrase) => 'من غير ' + phrase,
];

// A phrase that is itself a denial, or an ability phrase, is not a candidate for this sweep:
// "no مش قادر أتنفس" is not a sentence anybody writes.
const CUE_WORDS = new Set(['no', 'not', 'without', 'denies', 'deny', 'negative', 'never', 'none',
  'لا', 'مفيش', 'مش', 'بدون', 'من']);

// A phrase that opens with its own subject cannot take a cue in front of it: nobody writes
// "no my face is drooping", they write "my face is not drooping", which does not match the
// phrase at all. Those are skipped in the denial sweep and covered by the plain-mention sweep.
const OWN_SUBJECT = new Set(['i', 'im', 'am', 'my', 'he', 'she', 'they', 'we', 'you', 'your', 'his', 'her', 'their', 'our']);

test('every phrase in the table is silent when it is denied', () => {
  const failures = [];
  for (const rule of RULES) {
    for (const group of rule.groups) {
      for (const phrase of group) {
        const words = normalize(phrase).split(' ');
        if (words.some((word) => CUE_WORDS.has(word))) continue;
        if (OWN_SUBJECT.has(words[0])) continue;
        for (const denial of DENIALS) {
          const text = denial(phrase);
          if (ids(text).includes(rule.id)) failures.push(rule.id + ': ' + text);
        }
      }
    }
  }
  assert.deepEqual(failures, [], 'phrases that fire from inside a denial: ' + failures.slice(0, 5).join(' | '));
});

test('every rule fires when it is said out loud with no denial in it', () => {
  const failures = [];
  for (const rule of RULES) {
    // One phrase from each group, joined, so a two-group rule gets both halves and a
    // one-group rule gets its first phrase.
    const text = rule.groups.map((group) => group[0]).join(' and ');
    if (!ids(text).includes(rule.id)) failures.push(rule.id + ': ' + text);
  }
  assert.deepEqual(failures, [], 'rules that stopped firing: ' + failures.slice(0, 5).join(' | '));
});

test('a denial of one rule does not silence a different rule said beside it', () => {
  const pairs = [
    ['no chest pain', 'I am vomiting blood', 'bleeding'],
    ['no fever', 'the worst headache of my life started suddenly', 'sudden-worst-headache'],
    ['no chest pain', 'my face is drooping', 'stroke-signs'],
  ];
  for (const [denial, mention, rule] of pairs) {
    assert.ok(ids(denial + ', ' + mention).includes(rule), 'a denial silenced a different pattern: ' + denial + ' / ' + mention);
  }
});

test('the table has not been emptied or left with a rule that can never match', () => {
  assert.ok(RULES.length >= 15, 'rules went missing: ' + RULES.length);
  for (const rule of RULES) {
    assert.ok(rule.groups.length >= 1 && rule.groups.every((g) => g.length >= 1), 'empty group in ' + rule.id);
    assert.ok(rule.ar && rule.en, 'a rule without its line in both languages: ' + rule.id);
  }
});

test('the known limit: a bare noun after a denial is read as part of the denial', () => {
  // "no fever, no cough" and "no fever, cough" are the same shape to a word list, and the
  // second one is a report. Splitting on the comma would deny the first and fire the second,
  // but it would also turn "denies fever, cough and rash" into a fever denial and two
  // findings. Until the table can tell a list from a statement, the safe side of that
  // ambiguity is the denial — this is a miss, and it is written down here so nobody thinks it
  // is covered. A new statement marked by a subject ("no chest pain, I am vomiting blood")
  // does fire, and that is what the test above holds.
  assert.deepEqual(ids('no chest pain, vomiting blood'), []);
  assert.deepEqual(ids('مفيش سخونية، نزيف مش بيقف'), []);
});
