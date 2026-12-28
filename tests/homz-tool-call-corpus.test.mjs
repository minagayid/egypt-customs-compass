// The floor's level, measured through the executor over the whole sentence suite.
//
// The executor exists so a model's answer cannot decide urgency. That claim is worth exactly as much
// as the evidence that the pipe does not change what comes out of it, so this runs every sentence the
// test suite holds through screen() directly and through executeToolCall() and compares the two. Any
// difference is the executor having an opinion, which it must not have.
import test from 'node:test';
import assert from 'node:assert/strict';

import { screen } from '../functions/api/homz/redflags.mjs';
import { executeToolCall } from '../lib/homz/tool-call.mjs';
import { corpus } from './homz-sentences.mjs';

test('the executor returns the floor\'s own level for every sentence in the suite', () => {
  const sentences = corpus();
  const levels = { emergency: 0, urgent: 0, routine: 0, none: 0 };
  const mismatches = [];
  const refused = [];
  for (const text of sentences) {
    const direct = screen(text);
    const through = executeToolCall(JSON.stringify({ name: 'screen_symptoms', arguments: { text } }));
    if (!through.ok) { refused.push(`${through.refused}:${through.detail} :: ${text.slice(0, 60)}`); continue; }
    if (through.result.level !== direct.level) mismatches.push(`${direct.level} -> ${through.result.level} :: ${text.slice(0, 60)}`);
    const key = direct.level === null ? 'none' : direct.level;
    if (key in levels) levels[key] += 1;
  }
  assert.deepEqual(mismatches, [], 'the executor changed a level');
  assert.deepEqual(refused, [], 'the executor refused a sentence the suite holds');
  assert.ok(sentences.length > 2000, `expected the whole suite, saw ${sentences.length}`);
  assert.equal(levels.emergency + levels.urgent + levels.routine + levels.none, sentences.length);
  /* Printed on failure only: the counts are the evidence that this test saw a real distribution and
     not a corpus of empty strings. */
  if (process.env.HOMZ_TOOL_CALL_VERBOSE === '1') console.log(JSON.stringify({ sentences: sentences.length, ...levels }));
});

test('nothing the executor returns carries a field a model could have set', () => {
  const out = executeToolCall(JSON.stringify({ name: 'screen_symptoms', arguments: { text: 'chest pain and sweating and breathless' } }));
  assert.equal(out.ok, true);
  assert.deepEqual(Object.keys(out.result).sort(), ['languages', 'level', 'matches', 'reason', 'screened', 'screened_at']);
  assert.equal(out.result.level, screen('chest pain and sweating and breathless').level);
  assert.equal(out.result.level, 'emergency');
});
