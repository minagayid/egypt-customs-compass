// One brand mark across the site.
//
// The working pages carried an inline SVG triangle as their wordmark while every other page on
// the site uses /favicon-48.png, the dark tile with the A. Two marks is a mark nobody chose: a
// reader moving from the hub into the tool sees the brand change under them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;

function htmlFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...htmlFiles(path));
    else if (name.endsWith('.html')) out.push(path);
  }
  return out;
}

const pages = htmlFiles(join(root, 'atlas-homz'));

test('every working page carries the site tile, not a second mark', () => {
  assert.ok(pages.length > 5, 'the working pages are there to check');
  for (const path of pages) {
    const html = readFileSync(path, 'utf8');
    assert.doesNotMatch(html, /<a class="wordmark"[^>]*><svg/, path + ' carries the inline triangle mark');
    if (/class="wordmark"/.test(html)) {
      assert.match(html, /<img class="brand-mark" src="\/favicon-48\.png"/, path + ' has no brand mark');
    }
  }
});
