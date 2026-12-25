// Register #97: the line under the box has to name what was actually searched, and
// when a link could not be read the reason has to survive the results that replace the
// status line a second later.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = readFileSync(new URL('../atlas-pages/innovator.js', import.meta.url), 'utf8');
const DICTS = ['../scripts/build-atlas-pages.py', '../scripts/atlas_de.py', '../scripts/atlas_es.py',
  '../scripts/atlas_fr.py', '../scripts/atlas_hi.py', '../scripts/atlas_ru.py', '../scripts/atlas_zh.py'];

const fn = (name, next) => page.slice(page.indexOf('function ' + name), page.indexOf(next, page.indexOf('function ' + name)));

test('a resolved link names the identifier, not the words in the URL', () => {
  const readLink = fn('readLink', '/* Emptying the box');
  assert.ok(readLink.includes('explain(/^10\\.'), 'the resolved identifier no longer replaces the plan');
  assert.ok(readLink.includes("kind: 'doi'"), 'a resolved DOI must be explained as a DOI');
});

test('a link that could not be read says why, in the line that stays', () => {
  const readLink = fn('readLink', '/* Emptying the box');
  const failed = readLink.slice(readLink.indexOf('var failed'), readLink.indexOf('fetch('));
  assert.ok(failed.includes('unread: true'), 'the failed read must mark the plan so the reason is printed');
  assert.ok(failed.includes('explain('), 'the failed read must rewrite the line, not only the status');
  assert.ok(fn('explain', 'var EXACT_COPY').includes("L('iv_link_unread_short'"), 'explain must print the reason');
  assert.ok(fn('settleInterpret', 'function explain').includes("L('iv_link_unread_short'"),
    'the reason must survive the results, which replace the status line');
});

test('the reason exists in every dictionary the page is built in', () => {
  for (const rel of DICTS) {
    const src = readFileSync(new URL(rel, import.meta.url), 'utf8');
    assert.ok(src.includes('iv_link_unread_short='), rel + ' has no iv_link_unread_short');
  }
});
