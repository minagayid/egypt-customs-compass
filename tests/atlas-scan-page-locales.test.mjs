// The ProCAD scan page in its six translations: the move kept every word, and the chrome speaks
// the page's language.
//
// The page was committed once per language tree, and each copy carried an English theme button and
// an English "Language" in the switcher's accessible name. The bodies moved into scripts/scan_page/
// and the build writes the page from them. What this holds: nothing the committed copy said is
// missing from the generated page, no chrome word reverts to English, and each language still has
// its own words in the body.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const CODES = ['es', 'de', 'fr', 'ru', 'hi', 'zh-hans'];

// The body of the page: everything after the header, with scripts, styles and tags removed.
function visibleBody(html) {
  const start = html.indexOf('</header>');
  const body = (start === -1 ? html : html.slice(start))
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z#0-9]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return body;
}

const generated = JSON.parse(execFileSync('python3', ['-c',
  'import json, sys; sys.path.insert(0, "scripts"); import atlas_scan_page as m; ' +
  'print(json.dumps({c: m.page(c) for c in m.CODES}, ensure_ascii=False))',
], { cwd: root, encoding: 'utf8' }));

test('every translated word survives the move', () => {
  for (const code of CODES) {
    const source = readFileSync(join(root, 'scripts/scan_page', code + '.html'), 'utf8');
    assert.equal(visibleBody(generated[code]), visibleBody(source),
      `${code}: the generated page does not say what the committed copy said`);
  }
});

test('the chrome speaks the page\'s language', () => {
  for (const code of CODES) {
    const html = generated[code];
    const header = html.slice(0, html.indexOf('</header>'));
    assert.doesNotMatch(header, /aria-label="Toggle theme"|title="Toggle theme"/,
      `${code}: the theme button is still English`);
    assert.doesNotMatch(header, /aria-label="Language/, `${code}: the switcher is still English`);
    assert.match(header, /aria-label="[^"]+"/, `${code}: the theme button lost its name entirely`);
  }
});

test('each language still has its own words in the body', () => {
  const NATIVE = { es: /[áéíóúñ¿]/i, de: /[äöüß]/i, fr: /[éèêàç]/i, ru: /[\u0400-\u04FF]/, hi: /[\u0900-\u097F]/, 'zh-hans': /[\u4E00-\u9FFF]/ };
  for (const code of CODES) {
    assert.match(visibleBody(generated[code]), NATIVE[code], `${code}: the body is not in its language`);
  }
});

test('the build writes the pages from the moved bodies', () => {
  const BUILD = readFileSync(join(root, 'scripts/build-atlas.py'), 'utf8');
  assert.match(BUILD, /atlas_scan_page'\)/, 'the build does not use the moved bodies');
  assert.match(BUILD, /%s\/procad\/scan\/index\.html/, 'the build writes no localized scan page');
});
