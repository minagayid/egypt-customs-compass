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
  /* The counts are read from the fixture, not typed here, so this fails the day the set grows and
     the note is not moved with it. Presence of an entry is not the check: Hindi once carried an
     entry that still said 208, because its anchor text puts the number after the words instead of
     straight after the '>', so a locale-exists assertion passed while the served line was wrong. */
  const rows = read('data/customs/benchmark/supplier-titles.jsonl').trim().split('\n').length;
  const rejected = JSON.parse(read('data/customs/benchmark/rejected.json')).length;
  for (const lang of ["'en'", "'ar'", "'es'", "'de'", "'fr'", "'ru'", "'hi'", "'zh-hans'"]) {
    assert.ok(block[1].includes(`${lang}:`), `BENCH_NOTE has no ${lang} entry`);
    const line = block[1].split('\n').find((l) => l.trim().startsWith(`${lang}:`));
    assert.ok(line, `BENCH_NOTE has no line for ${lang}`);
    assert.match(line, new RegExp(`\\b${rows}\\b`), `BENCH_NOTE ${lang} does not say ${rows} titles`);
    assert.match(line, new RegExp(`\\b${rejected}\\b`), `BENCH_NOTE ${lang} does not say ${rejected} left out`);
  }
});

test('the page says which fixture the score came from, in every language, built from the manifest', () => {
  const pages = read('scripts/build-atlas-pages.py');
  assert.match(pages, /BENCH_VERSION/, 'the page has no fixture version line');
  /* The line must be built from the manifest, not typed: if it were typed, bumping the version
     would leave a page claiming an older fixture than the numbers were measured on. */
  assert.match(pages, /BENCH_MANIFEST\['version'\]/, 'the version line does not read the version from the manifest');
  assert.match(pages, /BENCH_MANIFEST\['rows'\]/, 'the version line does not read the row count from the manifest');
  assert.match(pages, /BENCH_MANIFEST\['held_out'\]/, 'the version line does not read the held-out count from the manifest');
  const block = /BENCH_VERSION = \{([\s\S]*?)\n\}/.exec(pages);
  assert.ok(block, 'BENCH_VERSION is not a dictionary');
  for (const lang of ["'en'", "'ar'", "'es'", "'de'", "'fr'", "'ru'", "'hi'", "'zh-hans'"]) {
    const line = block[1].split('\n').find((l) => l.trim().startsWith(`${lang}:`));
    assert.ok(line, `BENCH_VERSION has no ${lang} entry`);
    for (const ph of ['{v}', '{rows}', '{held}']) {
      assert.ok(line.includes(ph), `BENCH_VERSION ${lang} does not carry ${ph}`);
    }
  }
});
