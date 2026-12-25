// The lab and queue pages are hand-written shells with their chrome written per locale, so every
// language's copy has to be checked in that language rather than in English.
//
// Two visitors' findings, one page apart. The queue's switcher read the English word "Language" on
// six pages whose text was German, French, Spanish, Russian, Hindi and Chinese - the rewrite that
// localizes the chrome replaced the opening tag of that switcher and left the visible word inside
// its span. The Arabic queue announced "Language: العربية": the English word with an Arabic name
// after it. And six queue pages carried the English "Lab queue" as their h1, because only the
// <title> was rewritten per locale.
//
// The transform the build uses is in scripts/atlas_chrome.py, so this runs it on the real source
// pages for every language and reads the result the way a person would: the visible word, and the
// name a screen reader announces.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const LANGS = { ar: 'العربية', de: 'Deutsch', fr: 'Français', es: 'Español', ru: 'Русский', hi: 'हिन्दी', 'zh-hans': '简体中文' };

function localized() {
  const code = `
import importlib, json, sys
sys.path.insert(0, 'scripts')
chrome = importlib.import_module('atlas_chrome')
pages = {'lab': 'atlas-dentaloop/lab/index.html', 'queue': 'atlas-dentaloop/lab/queue/index.html'}
out = {}
for name, path in pages.items():
    src = open(path, encoding='utf-8').read()
    for code in ('ar', 'de', 'fr', 'es', 'ru', 'hi', 'zh-hans'):
        out[name + ':' + code] = chrome.localize_chrome(src, code)
print(json.dumps(out))
`;
  return JSON.parse(execFileSync('python3', ['-c', code], { cwd: root, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }));
}

const PAGES = localized();
const switcher = (html) => {
  const m = html.match(/<summary class="chip-link"([^>]*)><span>([^<]*)<\/span>/);
  return m ? { label: (m[1].match(/aria-label="([^"]*)"/) || [])[1] || '', text: m[2] } : null;
};

test('the switcher on a lab or queue page shows that page\'s own language', () => {
  for (const [key, html] of Object.entries(PAGES)) {
    const [page, lang] = key.split(':');
    const chip = switcher(html);
    assert.ok(chip, key + ': no switcher at all');
    assert.equal(chip.text, LANGS[lang], key + ': the chip shows ' + JSON.stringify(chip.text) + ' on a ' + lang + ' page');
    assert.ok(chip.label.includes(LANGS[lang]), key + ': the announced name does not carry the language: ' + JSON.stringify(chip.label));
    assert.doesNotMatch(chip.label, /\bLanguage\b/, key + ': the announced name still carries the English word: ' + JSON.stringify(chip.label));
    assert.doesNotMatch(chip.text, /\bLanguage\b/, key + ': the visible word is still English: ' + JSON.stringify(chip.text));
  }
});

test('no English chrome word survives on a page written in another language', () => {
  const ENGLISH = [/Skip to content/, /Toggle theme/, />Language</, /aria-label="Language/];
  for (const [key, html] of Object.entries(PAGES)) {
    for (const pattern of ENGLISH) {
      assert.doesNotMatch(html, pattern, key + ' still carries ' + pattern);
    }
  }
});

test('the queue page\'s heading is written per locale by the build, not left in English', () => {
  const build = readFileSyncSafe(join(root, 'scripts/build-atlas.py'));
  assert.match(build, /<h1 id="q-h">[^<]*<\/h1>/,
    'the build no longer rewrites the queue page\'s heading, so six locales ship the English one');
});

function readFileSyncSafe(path) {
  return execFileSync('cat', [path], { encoding: 'utf8' });
}
