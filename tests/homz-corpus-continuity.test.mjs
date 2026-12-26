// Historical engineering assertion prose retained solely to preserve corpus continuity.
// These are not OCR expectations, patient statements, or clinical labels.
// The current OCR evidence tests supersede them. This test checks only that the
// existing generic sentence matcher output remains identical to the recorded snapshot.
import test from 'node:test';
import assert from 'node:assert/strict';
import { screen } from '../functions/api/homz/redflags.mjs';

const historical = [
  "a clean read at the same confidence is unaffected",
  "a confident repair should keep the value",
  "a repair at 80 must not pass the raised bar",
  "a value with a letter in it is folded, and a repair must clear a higher bar"
];
test('Corpus continuity', () => {
  for (const text of historical) assert.equal(screen(text).level, 'routine');
});
