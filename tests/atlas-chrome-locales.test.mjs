// The chrome of a hand-written page, in the language of the copy being written.
//
// Three of these pages are written in English and copied into each language tree, so the chrome
// inside them stayed English: "Skip to content", "Toggle theme", a switcher labelled "Language",
// and - in the one place only a screen reader reads - the accessible name "Language: English" on a
// French page. This runs the real transform on the real source pages and reads the result, which
// is the check that would have caught the accessible name the text check missed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const CODES = ['fr', 'de', 'es', 'ru', 'hi', 'zh-hans'];
const PAGES = ['atlas-dentaloop/lab/index.html', 'atlas-homz/procad/scan/index.html'];

const out = JSON.parse(execFileSync('python3', ['-c', `
import json, sys
sys.path.insert(0, 'scripts')
import atlas_chrome
from pathlib import Path
pages = ${JSON.stringify(PAGES)}
codes = ${JSON.stringify(CODES)}
print(json.dumps({c: {p: atlas_chrome.localize_chrome(Path(p).read_text(encoding='utf-8'), c) for p in pages} for c in codes}, ensure_ascii=False))
`], { cwd: root, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }));

const ENGLISH = ['Skip to content', 'Toggle theme', 'Language: English', '>Language<', 'aria-label="Language"'];

test('no English chrome word survives, in the text or in an accessible name', () => {
  for (const code of CODES) {
    for (const page of PAGES) {
      const html = out[code][page];
      for (const word of ENGLISH) {
        assert.ok(!html.includes(word), `${code} ${page}: still carries "${word}"`);
      }
    }
  }
});

test('the words it writes are the page\'s own language', () => {
  const NATIVE = { fr: 'Français', de: 'Deutsch', es: 'Español', ru: 'Русский', hi: 'हिन्दी', 'zh-hans': '简体中文' };
  for (const code of CODES) {
    for (const page of PAGES) {
      const html = out[code][page];
      assert.match(html, new RegExp(`aria-label="[^"]*${NATIVE[code]}`),
        `${code} ${page}: the switcher does not name the language you are reading`);
      assert.ok(!/aria-label="[^"]*English"/.test(html),
        `${code} ${page}: an accessible name still says English`);
    }
  }
});

test('English itself is left alone', () => {
  const html = execFileSync('python3', ['-c', `
import sys; sys.path.insert(0, 'scripts')
import atlas_chrome
from pathlib import Path
print(atlas_chrome.localize_chrome(Path('atlas-dentaloop/lab/index.html').read_text(encoding='utf-8'), 'en'))
`], { cwd: root, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  assert.match(html, /Skip to content/, 'the English page was rewritten');
  assert.match(html, /Language: English/, 'the English switcher name was rewritten');
});
