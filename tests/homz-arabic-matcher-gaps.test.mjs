// The three Arabic matcher gaps this lane found, as tests.
//
// Two of them were closed by phrase work before this file existed and are here as guards: a
// conjunction glued to the front of a word, and a possessive written as "my son's neck" instead of
// "his neck". The third was open - the chest rule carried «وجع في صدري» and a person writing «تقل في
// صدري» matched nothing - and it is closed by the pain-head fold in wordMatches, because one symptom
// written with four ordinary words is a matcher problem, not four rules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { screen, wordMatches, normalize } from '../lib/homz/redflags.mjs';

test('a conjunction glued to the front of the phrase does not lose it', () => {
  const plain = screen('بيقول كلمتين بس وبيتنفس بسرعة', {});
  const glued = screen('وبيقول كلمتين بس وبيتنفس بسرعة', {});
  assert.equal(glued.level, plain.level);
  assert.deepEqual(glued.matches.map((m) => m.id).sort(), plain.matches.map((m) => m.id).sort());
});

test('a possessive written with the persons name does not lose the phrase', () => {
  // «رقبته بتشد» and «رقبة ابني بتشد» are the same sentence about the same child.
  const withSuffix = screen('رقبته بتشد وهو بيتنفس', {});
  const withPossessor = screen('رقبة ابني بتشد وهو بيتنفس', {});
  assert.equal(withPossessor.level, withSuffix.level);
  assert.ok(withPossessor.matches.some((m) => m.id === 'neck-muscle-breathing'));
});

test('the same chest symptom in the words people actually use reaches the chest rule', () => {
  const base = 'في صدري ومش بيروح';
  for (const head of ['وجع', 'تقل', 'ضغط', 'ألم']) {
    const result = screen(`${head} ${base}`, {});
    assert.equal(result.level, 'emergency', `${head} did not reach the chest rule`);
    assert.ok(result.matches.some((m) => m.id === 'chest-pain'), `${head} matched something else`);
  }
});

test('the fold is one symptom, not a licence to match any word', () => {
  assert.equal(wordMatches('تقل', 'وجع'), true);
  assert.equal(wordMatches('وجع', 'الم'), true);
  assert.equal(wordMatches('صدري', 'وجع'), false);
  assert.equal(wordMatches('تقل', 'كحة'), false);
  // And a sentence about something else entirely still comes back routine.
  assert.equal(screen('عندي كحة خفيفة من امبارح', {}).level, 'routine');
});

test('folding does not reach across languages', () => {
  assert.equal(wordMatches('pain', 'وجع'), false);
  assert.equal(normalize('أَلَمٌ'), 'الم');
});
