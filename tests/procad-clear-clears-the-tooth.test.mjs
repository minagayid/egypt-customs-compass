// #161, first defect, reproduced on the served page (build 0f52885b): the tooth field was set to
// 16, Clear was pressed, the page said "Cleared." and the field still read 16. The next estimate's
// report is built from that field, so a report about one radiograph pair could carry the tooth
// recorded for the pair before it.
//
// The handler is a page script and there is no DOM here, so this holds the one thing that can be
// held without one: that Clear resets the field and the recorded value, and that it does so in the
// handler that says "Cleared." rather than somewhere that may not run.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const SRC = readFileSync(new URL('../atlas-homz/procad/scan.js', import.meta.url), 'utf8');

const reset = (() => {
  const start = SRC.indexOf("$('pc-reset').addEventListener('click'");
  assert.ok(start > 0, 'the Clear handler is not where it was');
  return SRC.slice(start, SRC.indexOf('\n});', start));
})();

test('Clear empties the tooth field', () => {
  assert.match(reset, /\$\('pc-tooth'\)\.value = ''/, 'the tooth number survives Clear');
});

test('Clear drops the tooth recorded on any report still in memory', () => {
  assert.match(reset, /state\.report\.subject\.tooth_recorded = null/, 'the old tooth is still on the report');
  assert.match(reset, /tooth_source = 'not recorded'/);
});

test('the report is built from the field at run time, not from a stored copy', () => {
  // If this ever changes, clearing the field stops being enough and the fix has to move.
  assert.match(SRC, /tooth: \$\('pc-tooth'\) \? \$\('pc-tooth'\)\.value : ''/);
});

test('a missing hash produces no report', () => {
  // #161, third defect, reproduced on the served page: with the hash function forced to fail, both
  // views had an empty sha256 and there was no case id, and the report was still built and
  // downloadable. A report that cannot name the images it was made from cannot be checked.
  const start = SRC.indexOf('const hashed =');
  assert.ok(start > 0, 'the hash guard is gone');
  const guard = SRC.slice(start, SRC.indexOf('state.report = buildReport', start));
  assert.ok(guard.includes('run.a.sha256'), 'the A view is not checked for a hash');
  assert.ok(guard.includes('run.c.sha256'), 'the C view is not checked for a hash');
  assert.ok(guard.includes('if (!hashed) throw'), 'the report is still built without the hashes');
  assert.ok(SRC.includes('say(hashed ? T.done : T.noHash'), 'the page still reports success when there is no report');
});
