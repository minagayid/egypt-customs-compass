// #162, the second half: the anatomy page's own description said 716 structures, 205 bones,
// 51 cartilages and 411 muscles while the library on the same page said 718 - the numbers were
// typed into the meta tag, and the body sentence had already been fixed to take them from the
// generated index. A description is what a search result and a link preview show, so the stale
// number travels further than the page.
//
// The body carries {{ANATOMY_1..4}} and the build fills them from the library's counts. This holds
// the meta tag to the same placeholders, in every language that has the sentence.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const PAGES = [
  'atlas-dentaloop/anatomy/index.html',
  'atlas-dentaloop/ar/anatomy/index.html',
  'atlas-dentaloop/es/anatomy/index.html',
  'atlas-dentaloop/fr/anatomy/index.html',
];

const metaOf = (path) => {
  const html = readFileSync(new URL('../' + path, import.meta.url), 'utf8');
  const m = html.match(/<meta name="description" content="([^"]*)"/);
  assert.ok(m, path + ' has no description');
  return m[1];
};

for (const path of PAGES) {
  test('the description takes its counts from the library: ' + path, () => {
    const desc = metaOf(path);
    for (const token of ['{{ANATOMY_1}}', '{{ANATOMY_2}}', '{{ANATOMY_3}}', '{{ANATOMY_4}}']) {
      assert.ok(desc.includes(token), path + ' does not carry ' + token);
    }
    // The four numbers that were typed, and the ones they were before: none may come back.
    for (const typed of ['716', '718', '205', '207', '411', '51 ']) {
      assert.ok(!new RegExp('(^|\\D)' + typed.trim() + '(?!\\d)').test(desc),
        path + ' has a typed count again: ' + typed);
    }
  });
}

test('the build fills those tokens from the library, not from prose', () => {
  const gen = readFileSync(new URL('../scripts/build-atlas.py', import.meta.url), 'utf8');
  assert.match(gen, /filled_with = \[str\(counts\['structures'\]\)/, 'the build no longer takes the counts from the library');
  assert.match(gen, /token = '\{\{ANATOMY_%d\}\}' % index/);
});
