// Which sentences in the suite the guard refuses, held as a record.
//
// The identifier exists to refuse a language the pattern list cannot read. The failure that matters in
// the other direction is refusing English, because a person writing in English then gets nothing screened
// at all - no level, no advice. That happened on 29 December on a 0.25 floor with a 0.02 margin:
// "swelling under my jaw and a broken tooth" was read as German at 0.265 and came back with no level.
//
// So this test recomputes the refusals over the whole suite and fails when a sentence starts being
// refused (a new false refusal) and when one stops being refused without the record being updated. The
// French, German, Spanish and mixed sentences on record are correct behaviour; the absence of English
// ones is the point.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { readableByPatternList } from '../lib/homz/language-guard.mjs';
import { screen } from '../functions/api/homz/redflags.mjs';
import { corpus } from './homz-sentences.mjs';

const recorded = JSON.parse(readFileSync(new URL('./fixtures/homz-guard-refusals.json', import.meta.url), 'utf8'));

test('the guard refuses exactly the sentences on record, and no English one', () => {
  const now = new Map();
  for (const text of corpus()) {
    const result = readableByPatternList(text);
    if (!result.readable) now.set(text, (result.languages || []).join('+'));
  }
  const before = new Map(recorded.refused.map((row) => [row.text, (row.languages || []).join('+')]));
  const newlyRefused = [...now.keys()].filter((text) => !before.has(text)).map((text) => `${now.get(text)} :: ${text}`);
  const noLongerRefused = [...before.keys()].filter((text) => !now.has(text)).map((text) => `${before.get(text)} :: ${text}`);
  assert.deepEqual(newlyRefused, [], 'sentences the guard started refusing');
  assert.deepEqual(noLongerRefused, [], 'sentences the guard stopped refusing - update the fixture');
  assert.equal(now.size, recorded.count);
});

test('no refusal on record is an English sentence', () => {
  const english = recorded.refused.filter((row) => (row.languages || []).length === 1 && row.languages[0] === 'en');
  assert.deepEqual(english.map((row) => row.text), []);
});

test('the dental sentence that was refused as German screens as an emergency', () => {
  const text = 'swelling under my jaw and a broken tooth';
  assert.equal(readableByPatternList(text).readable, true);
  assert.equal(screen(text).level, 'emergency');
});
