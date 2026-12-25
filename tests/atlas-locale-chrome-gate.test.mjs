// The check that reads the served pages instead of the files that write them.
//
// Five copy defects in one night all came from a hand-written string in a file no test read. This
// check walks the localized pages and fails on an English chrome word or the demonstration family
// wherever they appear - text or accessible name - so the next one is caught by what the page does,
// not by where the string was written.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function run(args) {
  try {
    return { code: 0, out: execFileSync('python3', ['scripts/check-locale-chrome.py', ...args], { cwd: root, encoding: 'utf8' }) };
  } catch (error) {
    return { code: error.status ?? 1, out: String(error.stdout || '') };
  }
}

// The fixture root holds two French pages: one clean, one carrying both defects.
const { code, out } = run(['--dir', 'tests/fixtures/locale-chrome']);

test('it walks the localized pages and counts what it let through', () => {
  assert.match(out, /pages walked: 2/, out);
  assert.match(out, /allowlisted strings accepted: [1-9]/, 'nothing was counted as allowed, so the allowlist is inert');
});

test('the clean page passes and the broken one does not', () => {
  assert.equal(code, 1, 'the run passed with a broken page in it');
  assert.match(out, /\/fr\/broken\/: English chrome word 'Toggle theme' on a French page/, out);
  assert.match(out, /\/fr\/broken\/: demonstration wording on a French page/, out);
  assert.doesNotMatch(out, /\/fr\/clean\/: /, 'the clean page was flagged');
});

test('a proper name or a technical token is not a finding', () => {
  // The clean page names UniProt and SHA-256 in English inside French prose, which is not a defect.
  assert.doesNotMatch(out, /UniProt|SHA-256/, 'a proper name was reported as an English chrome word');
});
