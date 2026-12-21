import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

/* data/customs/headings-au.json is 29,000 lines of data the route reads: the
   name of every four-digit heading in the Australian store, taken from the
   shortest non-placeholder label beneath it, and the same for each six-digit
   subheading. Nothing in it is written by hand, and the generator that makes it
   is in the tree (scripts/build-au-headings.mjs).

   It is committed rather than generated at build time because the route reads it
   at runtime and a build that skipped it would answer with bare codes. The risk
   of committing generated data is drift: the store gets re-crawled, the headings
   file is forgotten, and headings quietly carry the wrong name. This test closes
   that: regenerate from the store and compare. If it fails, run the generator. */

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const committed = JSON.parse(readFileSync(join(root, 'data/customs/headings-au.json'), 'utf8'));

test('the Australian headings file is what the generator makes from the store', () => {
  const out = execFileSync(process.execPath, [join(root, 'scripts/build-au-headings.mjs')], {
    cwd: root,
    maxBuffer: 64 * 1024 * 1024,
  }).toString();
  const regenerated = JSON.parse(out);
  assert.equal(committed.jurisdiction, regenerated.jurisdiction);
  assert.equal(committed.generated_from, regenerated.generated_from);
  assert.equal(committed.headings.length, regenerated.headings.length,
    'the store has a different number of headings than the committed file');
  assert.deepEqual(committed.headings, regenerated.headings,
    'data/customs/headings-au.json is out of date: run node scripts/build-au-headings.mjs > data/customs/headings-au.json');
});

test('every heading carries a name and every name came from a row in the store', () => {
  const nameless = committed.headings.filter((h) => !h.en || !h.en.trim());
  assert.deepEqual(nameless, [], 'a heading with no name would print a bare code');
  const wrongShape = committed.headings.filter((h) => !/^[0-9]{4}$/.test(h.hs4) || !/^[0-9]{2}$/.test(h.ch));
  assert.deepEqual(wrongShape, []);
});
