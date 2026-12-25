// Symptom classes: one presentation, the words people use for it in both languages, pointing at the
// rule that already owns it. The seventh and eighth sets failed because the presentation was in the
// table under one wording and the sentence used another; this layer is the fix, and these tests hold
// its two boundaries: it never invents a level, and it never lifts a mild sentence into a severe one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { screen, RULES } from '../lib/homz/redflags.mjs';

const RULES_LEVEL = (id) => RULES.find((r) => r.id === id).level;

test('a class reaches the rule it names, in both languages, without the table wording', () => {
  const en = screen('There is a heavy pain in the middle of my chest that will not go away.', { age: '18-64' });
  assert.equal(en.level, 'emergency');
  assert.ok(en.matches.some((m) => m.id === 'chest-pain' && m.via === 'class:chest-pain'));

  const ar = screen('فيه تقل في نص صدري ومش بيروح.', { age: '18-64' });
  assert.equal(ar.level, 'emergency');
  assert.ok(ar.matches.some((m) => m.id === 'chest-pain'));
});

test('a class speaks through the rule, so the level is the rule s level and not a new one', () => {
  // The head-injury rule is emergency in the table now, because the page it cites puts a drowsy
  // child after a bump in the emergency department. The class must carry that level, not its own.
  const en = screen('He banged his head on the door and has a bad headache.', { age: '18-64' });
  const matched = en.matches.find((m) => m.id === 'head-injury');
  assert.ok(matched, 'the head-injury class did not reach the rule');
  assert.equal(matched.level, 'emergency');
  assert.equal(matched.level, RULES_LEVEL('head-injury'));
});

test('a class cannot lift a mild sentence into a severe one', () => {
  // "a bit of a cough" and "my chest feels a little tight after a cold" are not a heart attack.
  assert.equal(screen('I have a bit of a cough and a slight headache.', { age: '18-64' }).level, 'routine');
  assert.equal(screen('My chest feels a little tight when I have a cold.', { age: '18-64' }).level, 'routine');
  assert.equal(screen('عندي كحة خفيفة وصداع بسيط.', { age: '18-64' }).level, 'routine');
});

test('a class respects the population gate', () => {
  // knocked-out is any; head-injury is any; but a child-only rule reached by a class must still be gated.
  const adult = screen('He banged his head and was out cold for a moment.', { age: '18-64' });
  assert.ok(adult.matches.some((m) => m.id === 'consciousness'));
  assert.equal(adult.level, 'emergency');
});

test('a negation still wins over a class', () => {
  const en = screen('I do not have any chest pain and no headache.', { age: '18-64' });
  assert.equal(en.level, 'routine');
});
