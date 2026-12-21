// A page that prints its own source in an error state is worse than a quiet line. The status
// element is text, so a message that carries a <bdi> run must go through the markup path, and
// the list it points at must come after it.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const page = fs.readFileSync(path.join(root, 'atlas-pages', 'customs.js'), 'utf8');

test('no text-only status call interpolates markup', () => {
  // setStatus writes textContent, so any bdi() inside its argument would be shown as tags.
  const calls = [...page.matchAll(/setStatus\(([\s\S]{0,400}?)\);/g)].map((m) => m[1]);
  const offenders = calls.filter((args) => args.includes('bdi('));
  assert.deepEqual(offenders, [], 'a setStatus call carries bdi markup; use setStatusHtml');
});

test('the missing-code sentence is markup, and it comes before the rows it introduces', () => {
  const start = page.indexOf('not_found_stem');
  assert.ok(start > -1, 'the stem sentence is gone from the page');
  const region = page.slice(start - 1200, start + 600);
  assert.match(region, /head\.innerHTML = fmt\(L\('not_found_stem'/, 'the sentence is written as markup');
  assert.match(region, /list\.appendChild\(head\)/, 'the sentence is the first item of the list');
  assert.match(region, /setStatus\('', ''\)/, 'the status line below the list is cleared, not left pointing at nothing');
  assert.match(page, /function setStatusHtml/, 'the markup status helper exists');
});

test('the plain case names the market and substitutes no rate', () => {
  const copy = fs.readFileSync(path.join(root, 'scripts', 'build-atlas-pages.py'), 'utf8');
  assert.match(copy, /not_found_market/);
  assert.match(copy, /no rate is substituted|No rate is substituted|no rate is shown/i);
});
