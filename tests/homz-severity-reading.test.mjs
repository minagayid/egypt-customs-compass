// The demonstration reads the severity out of a typed sentence. It used to accept
// "8 من 10", "8/10" and "8 out of 10" and nothing else, so the English sentence the
// page itself suggests, "severity 7 of 10", came back with no severity - and the card
// then printed "0 / 10", which is a real answer the person never gave.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readStory } from '../functions/api/homz/story-parse.mjs';
import { validateIntake } from '../functions/api/homz/_lib.mjs';

const sentence = 'Chest pain since yesterday, I am 58, severity 7 of 10';

test('the severity forms a person types are all read', () => {
  for (const [text, value] of [
    [sentence, 7],
    ['pain 7/10', 7],
    ['7 out of 10', 7],
    ['7 on a scale of 10', 7],
    ['شدته 7 من 10', 7],
  ]) {
    const read = readStory(text);
    assert.ok(read.severity, 'no severity read from ' + JSON.stringify(text));
    assert.equal(read.severity.value, value, JSON.stringify(text));
  }
});

test('a sentence with no severity reads none, and validation asks rather than inventing zero', () => {
  assert.equal(readStory('Chest pain since yesterday, I am 58').severity, undefined);
  // Asking is the correct outcome: the person is told what is missing instead of
  // being handed a 0 they never gave.
  assert.throws(
    () => validateIntake({ story: 'Chest pain since yesterday, I am 58', age: '18-64', duration: 'd1' }),
    /how bad it is on the 0 to 10 scale/,
    'a missing severity must be refused, not filled with zero');
  assert.throws(
    () => validateIntake({ story: 'Chest pain', age: '18-64', duration: 'd1', severity: null }),
    /how bad it is on the 0 to 10 scale/);
});

test('zero is still a severity when the person says zero', () => {
  const intake = validateIntake({ story: 'no pain at all', age: '18-64', duration: 'd1', severity: 0 });
  assert.equal(intake.severity, 0);
});
