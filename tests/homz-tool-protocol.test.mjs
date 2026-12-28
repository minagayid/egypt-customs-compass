// The protocol page and the executor are one contract written twice. This keeps them one contract.
//
// A prompt that drifts from the code is worse than no prompt: the model is told a shape the executor
// refuses, and every answer fails for a reason nobody can see from the page. So the page carries a
// JSON block of tool -> arguments, and this test parses that block and compares it with the policy the
// executor actually enforces.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { ARGUMENT_POLICY, executeToolCall } from '../lib/homz/tool-call.mjs';

const doc = readFileSync(new URL('../docs/homz-tool-protocol.md', import.meta.url), 'utf8');

test('the tool list on the protocol page is the policy the executor enforces', () => {
  const block = /```json\n(\{\n\s*"screen_symptoms"[\s\S]*?)```/.exec(doc);
  assert.ok(block, 'the page no longer carries the tool block');
  const onPage = JSON.parse(block[1]);
  const inCode = Object.fromEntries(Object.entries(ARGUMENT_POLICY).map(([tool, spec]) => [tool, Object.keys(spec)]));
  assert.deepEqual(onPage, inCode);
});

test('every refusal the page names is a refusal the executor can return', () => {
  const named = [...doc.matchAll(/^\| `([a-z-]+)` \|/gm)].map((m) => m[1]).sort();
  assert.deepEqual(named, ['bad-argument', 'missing-argument', 'not-a-call', 'tool-failed', 'unknown-argument', 'unknown-tool']);
  const seen = new Set([
    executeToolCall('not json').refused,
    executeToolCall('{"name":"nope","arguments":{}}').refused,
    executeToolCall('{"name":"screen_symptoms","arguments":{"text":"a b c","level":"routine"}}').refused,
    executeToolCall('{"name":"screen_symptoms","arguments":{}}').refused,
    executeToolCall('{"name":"screen_symptoms","arguments":{"text":""}}').refused,
  ]);
  for (const reason of ['not-a-call', 'unknown-tool', 'unknown-argument', 'missing-argument', 'bad-argument']) {
    assert.equal(seen.has(reason), true, reason);
  }
});

test('the page and the code agree that a level cannot be sent', () => {
  assert.match(doc, /any argument named like one is refused/);
  for (const key of ['level', 'urgency', 'severity', 'screened']) {
    const out = executeToolCall(JSON.stringify({ name: 'screen_symptoms', arguments: { text: 'chest pain and sweating', [key]: 'routine' } }));
    assert.equal(out.refused, 'unknown-argument', key);
  }
});
