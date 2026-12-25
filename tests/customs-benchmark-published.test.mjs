// The fixture behind the accuracy figures is published, and the page says so.
//
// A number on a page that nobody can reproduce is a claim. The 603 titles and the 167 rejections
// are public supplier product names, so they ship with the site, and the page carries one line
// saying where they are and how the figure is computed. The counts below are the set's size, not
// a guarantee being relaxed: every row still needs a source and every rejection a reason, and
// those two assertions are untouched.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('the fixture is in the tree, with a source on every row and a reason on every rejection', () => {
  const rows = read('data/customs/benchmark/supplier-titles.jsonl').trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(rows.length, 603);
  for (const row of rows) assert.match(String(row.source), /^https?:\/\//, `no source: ${row.text}`);
  const rejected = JSON.parse(read('data/customs/benchmark/rejected.json'));
  assert.equal(rejected.length, 167);
  for (const row of rejected) assert.ok(String(row.reason || '').length > 8, 'a rejection without a reason');
});

test('the deploy bundle carries the fixture', () => {
  const build = read('scripts/build-atlas.py');
  assert.match(build, /benchmark/, 'the bundle build does not mention the fixture directory');
  assert.match(build, /\.jsonl/, 'the bundle build drops the .jsonl fixture');
});

test('the page says where the fixture is and how the figure is computed', () => {
  const pages = read('scripts/build-atlas-pages.py');
  assert.match(pages, /BENCH_NOTE/, 'the page has no benchmark note');
  for (const link of ['/data/customs/benchmark/supplier-titles.jsonl', '/data/customs/benchmark/rejected.json']) {
    assert.ok(pages.includes(link), `the note does not link ${link}`);
  }
  assert.match(pages, /scripts\/customs-benchmark\.mjs/, 'the note does not say how to reproduce the figure');
  /* Every language the site ships, so no market gets a page that quietly omits the number. */
  const block = /BENCH_NOTE = \{([\s\S]*?)\n\}/.exec(pages);
  assert.ok(block, 'BENCH_NOTE is not a dictionary');
  for (const lang of ["'en'", "'ar'", "'es'", "'de'", "'fr'", "'ru'", "'hi'", "'zh-hans'"]) {
    assert.ok(block[1].includes(`${lang}:`), `BENCH_NOTE has no ${lang} entry`);
  }
});
