// What a Workers AI refusal means. The bug this guards: a refusal whose message mentions the word
// "neurons" was read as "the day's allowance is gone", which marks the rung spent until midnight.
// The account's analytics for 25 December show 6,968.96 of 10,000 neurons used while the health
// route reported 10,000 of 10,000 - so a rung was marked spent with 30% of the allowance left.

import test from 'node:test';
import assert from 'node:assert/strict';

import { workersAiKind } from '../functions/api/homz/model.mjs';

test('the daily allocation is code 4006 or the phrase, and nothing else', () => {
  assert.equal(workersAiKind('AiError: 4006: You have used up your daily free allocation of 10,000 neurons'), 'quota');
  assert.equal(workersAiKind('daily free allocation exceeded'), 'quota');
});

test('a refusal that merely mentions neurons is not a spent allowance', () => {
  for (const detail of [
    'AiError: 3040: Capacity temporarily exceeded, please try again. (neurons reserved)',
    'upstream error: neurons accounting unavailable',
    'AiError: 5007: No such model or task (cost is 35 neurons per call)',
  ]) {
    assert.notEqual(workersAiKind(detail), 'quota', detail);
  }
});

test('json and everything else keep their own kinds', () => {
  assert.equal(workersAiKind('json_validate_failed: response did not match schema'), 'bad_request');
  assert.equal(workersAiKind('socket hang up'), 'provider');
  assert.equal(workersAiKind(''), 'provider');
});
