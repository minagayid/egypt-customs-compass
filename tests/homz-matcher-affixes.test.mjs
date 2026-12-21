// Arabic glues things onto words: a conjunction onto a preposition onto a definite article
// ("وبالضرس"), and a possessive or a plural onto the end ("أسناني"). The matcher knew one prefix
// and no suffix, so a whole class of ordinary sentences missed every rule in the table — not
// because a rule was wrong, but because the word never reached it.
//
// The danger in fixing it is the other direction: «سن» is a tooth and «سنة» is a year, and a
// matcher that strips endings will happily turn one into the other. So the suffix list is closed
// and short, a suffix is stripped only when what remains is already a word the tables use, and a
// stem shorter than three letters is never a stem.
//
// The negatives are the half that decides whether this is safe: a year must never become a tooth.
import test from 'node:test';
import assert from 'node:assert/strict';

import { screen, wordMatches } from '../functions/api/homz/redflags.mjs';

test('a word carrying two prefixes reaches the word', () => {
  assert.ok(wordMatches('كالضرس', 'ضرس'), 'ك + ال + ضرس');
  assert.ok(wordMatches('وبالضرس', 'ضرس'), 'و + بال + ضرس');
  assert.ok(wordMatches('وبضرسي', 'ضرسي'), 'و + ب + ضرسي');
  assert.ok(wordMatches('وللضرس', 'ضرس'), 'و + لل + ضرس');
  assert.ok(wordMatches('فبالضرس', 'ضرس'), 'ف + بال + ضرس');
});

test('a possessive or plural ending reaches the word', () => {
  assert.ok(wordMatches('أسناني', 'أسنان'), 'my teeth');
  assert.ok(wordMatches('ضرسها', 'ضرس'), 'her tooth');
  assert.ok(wordMatches('ضرسين', 'ضرس'), 'two teeth');
  assert.ok(wordMatches('ألمي', 'ألم'), 'my pain');
  assert.ok(wordMatches('أسنانها', 'أسنان'), 'her teeth');
});

test('a two-letter stem is never a stem, so a year never becomes a tooth', () => {
  assert.ok(!wordMatches('سنة', 'سن'), 'سنة is a year');
  assert.ok(!wordMatches('سنين', 'سن'), 'سنين is years');
  assert.ok(!wordMatches('سنين', 'سني'), 'سنين is not "my tooth"');
  assert.ok(wordMatches('سنة', 'سنة'), 'the word itself still matches itself');
  assert.ok(!wordMatches('ثانوية', 'سن'), 'ثانوية carries no tooth');
});

test('an ending that is not on the closed list is not stripped', () => {
  assert.ok(!wordMatches('ضرساوي', 'ضرس'), 'the ending is not possession or number');
  assert.ok(!wordMatches('أسنانهن', 'أسنان'), 'هن is not on the list');
});

test('a year in a sentence about a tooth does not become the complaint', () => {
  assert.equal(screen('عندي ألم في الضرس من سنة').level, screen('عندي ألم في الضرس من امبارح').level);
  assert.equal(screen('عندي وجع من سنة').level, 'routine');
  assert.equal(screen('سنين وأنا باخد دوا الضغط').level, 'routine');
  assert.equal(screen('ابني في ثانوية عامة').level, 'routine');
});

test('a suffix match alone does not invent urgency', () => {
  // "أسناني بتوجعني" reaches the word أسنان, and a toothache with nothing else in it is still
  // routine: this change widens what the table can see, it does not change what any rule decides.
  assert.equal(screen('أسناني بتوجعني').level, 'routine');
  assert.equal(screen('ضروسي بتوجعني من امبارح').level, 'routine');
  assert.equal(screen('لثتي وارمة').level, 'routine');
});

test('the sentences that needed the suffix still reach their rules', () => {
  assert.equal(screen('لثتي وارمة وبتوجعني').level, 'urgent');
  assert.equal(screen('اللثة وارمة ووجعي شديد').level, 'urgent', 'وجعي is وجع with a possessive');
  assert.equal(screen('اللثة وارمة وسخونية').level, 'emergency');
});
