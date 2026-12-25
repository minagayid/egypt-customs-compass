// The fixture's identity, pinned.
//
// Until now the tests pinned the fixture's size, its sources and its reasons, but not the
// fixture itself: a row could be edited in place and every test would still pass. The manifest
// closes that. It carries a version, the two counts, the two file hashes and the held-out
// fingerprint, and every assertion below names the version so a failure says which fixture the
// reader is looking at rather than that a number changed.
//
// The version is a plain counter, incremented by hand in the same commit that changes a row, a
// rejection or the held-out set. Not a date, because two changes on one day are two versions.
// Not a git commit, because a rebase renames it and the version should survive a rebase.
//
// The counts here are compared against the files, never trusted: a manifest that lies fails the
// same way a stale test did.

import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const bench = path.join(root, 'data', 'customs', 'benchmark');
const read = (p) => fs.readFileSync(p, 'utf8');
const sha256 = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');

const manifest = JSON.parse(read(path.join(bench, 'manifest.json')));
const v = `fixture version ${manifest.version}`;

test('the manifest carries a version, a plain counter starting at 1', () => {
  assert.ok(Number.isInteger(manifest.version) && manifest.version >= 1,
    `${v}: version must be a whole number of at least 1`);
  assert.ok(manifest.note && manifest.note.length > 40, `${v}: the manifest does not say what the version means`);
});

test('the counts in the manifest are the counts in the files', () => {
  const rows = read(path.join(bench, 'supplier-titles.jsonl')).trim().split('\n');
  assert.equal(rows.length, manifest.rows, `${v}: the fixture holds ${rows.length} rows but the manifest says ${manifest.rows}`);
  const rejected = JSON.parse(read(path.join(bench, 'rejected.json')));
  assert.equal(rejected.length, manifest.rejections, `${v}: the fixture holds ${rejected.length} rejections but the manifest says ${manifest.rejections}`);
});

test('the file hashes are the files', () => {
  for (const [name, expected] of Object.entries(manifest.files)) {
    const actual = sha256(path.join(bench, name));
    assert.equal(actual, expected, `${v}: ${name} sha256 is ${actual} but the manifest says ${expected}`);
  }
});

test('the held-out fingerprint is the held-out set', () => {
  const items = read(path.join(bench, 'supplier-titles.jsonl')).trim().split('\n').map((l) => JSON.parse(l));
  const keyed = items
    .map((item) => ({ item, h: crypto.createHash('sha256').update(item.text, 'utf8').digest('hex') }))
    .sort((a, b) => (a.h < b.h ? -1 : a.h > b.h ? 1 : 0));
  const held = keyed.slice(0, manifest.held_out.count).map((k) => k.item);
  assert.equal(held.length, manifest.held_out.count, `${v}: the held-out set is ${held.length} rows but the manifest says ${manifest.held_out.count}`);
  const m = crypto.createHash('sha256');
  for (const it of held) m.update(`${it.text}\t${it.code}\n`);
  const actual = m.digest('hex');
  assert.equal(actual, manifest.held_out.sha256, `${v}: the held-out ${held.length} rows hash to ${actual} but the manifest says ${manifest.held_out.sha256}`);
});

test('the manifest travels with the site, so a reader can see which fixture a number came from', () => {
  const build = read(path.join(root, 'scripts', 'build-atlas.py'));
  assert.match(build, /benchmark/, 'the bundle build does not mention the fixture directory');
  assert.match(build, /\.jsonl/, 'the bundle build drops the .jsonl fixture');
  /* The build copies the benchmark directory as it finds it; if that ever becomes an explicit
     file list, the manifest has to be on it or the served copy would disagree with the tested one. */
  assert.ok(fs.existsSync(path.join(bench, 'manifest.json')), 'no manifest in the fixture directory');
});
