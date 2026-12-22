// The register recorded three function names defined in both /homzdoctor/app.js and
// /homzdoctor/clinic.js and asked for one implementation each, or a note saying why they differ.
//
// They differ because the two pages have different authority over a case: one is a person reopening
// their own case with a token from their own device, the other is a clinician opening a case they
// were assigned. docs/homzdoctor-two-pages.md says why for each name, and this test keeps the note
// honest: a new name in both files has to be argued for there before it can ship.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const APP = read('atlas-homz/homzdoctor/app.js');
const CLINIC = read('atlas-homz/homzdoctor/clinic.js');
const NOTE = read('docs/homzdoctor-two-pages.md');

const functions = (source) => new Set([...source.matchAll(/^(?:async )?function ([A-Za-z0-9_$]+)\(/gm)].map((m) => m[1]));

test('every name defined in both pages is explained in the note', () => {
  const shared = [...functions(APP)].filter((name) => functions(CLINIC).has(name));
  const undocumented = shared.filter((name) => !NOTE.includes('`' + name + '`'));
  assert.deepEqual(undocumented, [], 'names in both files with no entry in docs/homzdoctor-two-pages.md');
});

test('the note does not describe names that are no longer shared', () => {
  const shared = new Set([...functions(APP)].filter((name) => functions(CLINIC).has(name)));
  const documented = [...NOTE.matchAll(/^\| `([A-Za-z0-9_$]+)`/gm)].map((m) => m[1]);
  const stale = documented.filter((name) => !shared.has(name));
  assert.deepEqual(stale, [], 'the note documents names the two files no longer share');
});
