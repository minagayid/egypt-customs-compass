// The executor between a model's answer and the local tools, and the argument policy that decides
// whether the answer is the call it looks like.
//
// The numbers this file is built around come from the re-score of the stored CPU outputs: both local
// arms emit valid protocol JSON (4B 12 of 16, 8B 10 of 16), and the losses split into arguments that
// are the same call spelled differently, arguments that are a different call, and two genuinely wrong
// expressions. The first kind should run. The other two must be refused by name rather than guessed
// at, because a guess is a result a person may act on.
import test from 'node:test';
import assert from 'node:assert/strict';

import { ARGUMENT_POLICY, TOOLS, canonicalUnit, canonicalText, executeToolCall, parseToolCall } from '../lib/homz/tool-call.mjs';

const call = (name, args) => JSON.stringify({ name, arguments: args });

test('a clean call runs, and screening through the executor is the floor\'s own answer', () => {
  const out = executeToolCall(call('screen_symptoms', { text: 'chest pain and sweating and shortness of breath' }));
  assert.equal(out.ok, true);
  assert.equal(out.tool, 'screen_symptoms');
  assert.equal(out.result.level, 'emergency');
  assert.equal(out.result.screened, true);
});

test('the same call spelled differently runs, and the difference is visible in the record', () => {
  const spaced = executeToolCall(call('screen_symptoms', { text: '  chest pain   and\n sweating  ' }));
  assert.equal(spaced.ok, true);
  assert.equal(spaced.normalised.text, 'chest pain and sweating');
  assert.equal(canonicalText(' a\n\tb  c '), 'a b c');
  assert.equal(canonicalUnit('mg/dl'), 'mg/dL');
  assert.equal(canonicalUnit('µg/l'), 'µg/L');
  assert.equal(canonicalUnit('mEq/L'), 'mEq/L');
});

test('a lab panel given as a string and as lines is the same panel', () => {
  const asText = executeToolCall(call('read_lab_panel', { lines: 'CRP 12 mg/dl\nFerritin 300 ug/l' }));
  const asList = executeToolCall(call('read_lab_panel', { lines: ['CRP 12 mg/dl', 'Ferritin 300 ug/l'] }));
  assert.equal(asText.ok, true);
  assert.equal(asList.ok, true);
  assert.deepEqual(asText.result, asList.result);
});

test('a unit written in lower case reads as the same unit, not as a dropped one', () => {
  const lower = executeToolCall(call('read_lab_panel', { lines: 'CRP 12 mg/dl' }));
  const proper = executeToolCall(call('read_lab_panel', { lines: 'CRP 12 mg/dL' }));
  assert.equal(lower.ok, true);
  assert.deepEqual(lower.result, proper.result);
});

test('a different call is refused rather than run', () => {
  const unknownTool = executeToolCall(call('write_prescription', { drug: 'amoxicillin' }));
  assert.equal(unknownTool.ok, false);
  assert.equal(unknownTool.refused, 'unknown-tool');
  const missing = executeToolCall(call('screen_symptoms', {}));
  assert.equal(missing.refused, 'missing-argument');
  assert.equal(missing.detail, 'text');
});

test('an argument the policy does not name is refused, so no answer can set a level', () => {
  const smuggled = executeToolCall(call('screen_symptoms', { text: 'chest pain and sweating', level: 'routine' }));
  assert.equal(smuggled.ok, false);
  assert.equal(smuggled.refused, 'unknown-argument');
  assert.equal(smuggled.detail, 'level');
  for (const args of [{ urgency: 'routine' }, { severity: 'low' }, { screened: true }]) {
    const out = executeToolCall(call('screen_symptoms', { text: 'chest pain and sweating', ...args }));
    assert.equal(out.ok, false);
    assert.equal(out.refused, 'unknown-argument');
  }
});

test('a refusal never reaches the tool', () => {
  let ran = 0;
  const counting = { screen_symptoms: (args) => { ran += 1; return TOOLS.screen_symptoms(args); } };
  for (const reply of [
    call('screen_symptoms', { text: 'chest pain', level: 'routine' }),
    call('screen_symptoms', {}),
    call('nope', { text: 'chest pain' }),
    'not json at all',
  ]) {
    const out = executeToolCall(reply, { tools: counting });
    assert.equal(out.ok, false);
  }
  assert.equal(ran, 0);
});

test('an answer that is not exactly one call is refused, not repaired', () => {
  const cases = {
    prose: 'Sure - here it is: {"name":"screen_symptoms","arguments":{"text":"a b c"}}',
    two: '[{"name":"screen_symptoms","arguments":{"text":"a b c"}},{"name":"read_lab_panel","arguments":{"lines":["CRP 12 mg/dL"]}}]',
    wrapped: '{"tool":"screen_symptoms","arguments":{"text":"a b c"}}',
    nested: '{"name":"screen_symptoms","arguments":"{\\"text\\":\\"a b c\\"}"}',
    empty: '',
    array: '["screen_symptoms"]',
  };
  for (const [label, reply] of Object.entries(cases)) {
    const out = executeToolCall(reply);
    assert.equal(out.ok, false, label);
    assert.equal(out.refused, 'not-a-call', label);
  }
  assert.equal(parseToolCall('{"name":"screen_symptoms","arguments":{}}').ok, true);
});

test('an argument the policy cannot read is refused by name, never defaulted', () => {
  const bad = [
    ['text is empty', { text: '   ' }],
    ['text is too long', { text: 'a'.repeat(2001) }],
    ['text is not text', { text: { body: 'chest pain' } }],
  ];
  for (const [label, args] of bad) {
    const out = executeToolCall(call('screen_symptoms', args));
    assert.equal(out.ok, false, label);
    assert.equal(out.refused, 'bad-argument', label);
  }
  const noLines = executeToolCall(call('read_lab_panel', { lines: [] }));
  assert.equal(noLines.refused, 'bad-argument');
  const manyLines = executeToolCall(call('read_lab_panel', { lines: Array.from({ length: 41 }, (_, i) => `CRP ${i} mg/dL`) }));
  assert.equal(manyLines.refused, 'bad-argument');
});

test('a sentence the floor cannot read comes back unscreened, never routine', () => {
  const out = executeToolCall(call('screen_symptoms', { text: "j'ai mal aux dents depuis hier soir" }));
  assert.equal(out.ok, true);
  assert.equal(out.result.screened, false);
  assert.equal(out.result.level, null);
});

test('the registry is closed: the policy and the tools name the same set', () => {
  assert.deepEqual(Object.keys(TOOLS).sort(), Object.keys(ARGUMENT_POLICY).sort());
  assert.deepEqual(Object.keys(ARGUMENT_POLICY.screen_symptoms), ['text']);
  assert.deepEqual(Object.keys(ARGUMENT_POLICY.read_lab_panel), ['lines']);
  assert.deepEqual(Object.keys(ARGUMENT_POLICY.check_otc), ['name']);
});
