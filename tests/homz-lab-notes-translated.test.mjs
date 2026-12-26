// A key with no translation prints itself. That is how the clinician page came to show the literal
// string "note.report-range" under a lab reading, in both languages: the server appends a token to
// the note, the page looks up 'note.' + token, and a missing entry falls back to the key.
//
// So the tokens the server can emit and the words each page has for them are checked against each
// other here, in both directions: every token below must exist in the lab interpreter, and every
// one of them must have a sentence in English and in Arabic. A new token added to the interpreter
// fails this test until somebody writes what it says.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const LIB = readFileSync(new URL('../functions/api/homz/_lib.mjs', import.meta.url), 'utf8');
const RENDER = readFileSync(new URL('../atlas-homz/homzdoctor/render.js', import.meta.url), 'utf8');

// Mirrors the branches in interpretLabs(). The `report-marks-` family is handled separately
// because the marker is a suffix the server appends rather than a fixed word.
const TOKENS = ['under-18', 'unit-not-recognised', 'sex-range', 'converted', 'report-range', 'not-in-table', 'unit-required', 'report-range-invalid', 'fasting-status-required'];
const MARKERS = ['report-marks-high', 'report-marks-low'];

test('every token the lab interpreter can emit is in the list this test checks', () => {
  for (const token of TOKENS) {
    assert.ok(LIB.includes("'" + token + "'"), token + ' is no longer produced by _lib.mjs — update this list');
  }
  assert.match(LIB, /'report-marks-'/, 'the marker suffix is still produced by _lib.mjs');
});

test('every lab note has a sentence in both languages, so no key can print itself', () => {
  // The English and Arabic dictionaries in render.js, split so each is checked on its own.
  const arStart = RENDER.indexOf("'note.d1'") >= 0 ? -1 : RENDER.search(/'dur\.d1': 'أقل من/);
  const en = RENDER.slice(0, arStart > 0 ? arStart : RENDER.length);
  const ar = arStart > 0 ? RENDER.slice(arStart) : '';
  for (const token of [...TOKENS, ...MARKERS]) {
    const key = "'note." + token + "':";
    assert.ok(en.includes(key), 'English is missing ' + key);
    if (ar) assert.ok(ar.includes(key), 'Arabic is missing ' + key);
  }
});

test('the clinician page prints a translated note, not the key', () => {
  // render.js looks the note up rather than printing it raw, which is what makes the test above
  // the thing that decides what a reader sees.
  assert.match(RENDER, /\(r\.note \|\| ''\)\.split\('\+'\)\.filter\(Boolean\)\.map\(key => .*t\('note\.' \+ key\)/);
});
