// The Arabic surface of the floor, counted.
//
// 31 of 1,049 Arabic phrases do not fire even when paired with their rule's other groups. The fixture is
// the record of that known defect. This test fails when a new phrase goes quiet, and it fails when one is
// fixed without the record being updated - the same discipline as the sentence-level snapshot, for the
// same reason: a number nobody re-measures is a number that stops being true.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { audit } from '../scripts/homz-arabic-phrase-audit.mjs';

const recorded = JSON.parse(readFileSync(new URL('./fixtures/homz-arabic-silent-phrases.json', import.meta.url), 'utf8'));

test('no Arabic phrase has gone quiet since the audit', () => {
  const now = audit();
  const key = (row) => `${row.rule} :: ${row.phrase}`;
  const before = new Set(recorded.silent.map(key));
  const after = new Set(now.silent.map(key));
  const newlySilent = [...after].filter((k) => !before.has(k));
  const fixed = [...before].filter((k) => !after.has(k));
  assert.deepEqual(newlySilent, [], 'phrases that stopped firing');
  assert.deepEqual(fixed, [], 'phrases fixed but still recorded as silent - update the fixture');
  assert.equal(now.total, recorded.total, 'the number of Arabic phrases changed; the audit total is part of the record');
});

test('the recorded defect is what it looks like: the "not" words are being read as denials', () => {
  const startsWithMish = recorded.silent.filter((row) => row.phrase.startsWith('مش')).length;
  assert.ok(startsWithMish >= 20, `expected the مش family to dominate, saw ${startsWithMish} of ${recorded.silent.length}`);
  assert.ok(recorded.silent.some((row) => row.rule === 'dental-airway'));
  assert.ok(recorded.silent.some((row) => row.rule === 'stroke-signs'));
});
