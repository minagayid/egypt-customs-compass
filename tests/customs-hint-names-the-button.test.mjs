// A hint beside a box has to describe that box.
//
// Typing a description into the customs box printed "Type a code, then pick the line you want."
// That is what the page says when the text is not a code - so the one moment a reader needs to be
// told what to do with words is the moment they were told to pick from a list that never appears.
// The button that reads words was right there, labelled "Read it".
//
// The rule: the hint names the control that acts on the text, using that control's own label in
// that language, and does not promise a list. A language that renames the button and not the hint
// fails here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function strings() {
  const code = `
import importlib, json, sys
sys.path.insert(0, 'scripts')
m = importlib.import_module('build-atlas-pages')
out = {}
for p in m.PROJECTS:
    if p['key'] != 'customs':
        continue
    for lang in ('en', 'ar', 'es', 'de', 'fr', 'ru', 'hi', 'zh-hans'):
        d = p[lang]['t']
        out[lang] = {'hint': d.get('store_hint') or '', 'go': d.get('ask_go') or ''}
print(json.dumps(out))
`;
  return JSON.parse(execFileSync('python3', ['-c', code], { cwd: root, encoding: 'utf8' }));
}

const S = strings();

test('the hint tells the reader to press the button that reads words', () => {
  for (const [lang, { hint, go }] of Object.entries(S)) {
    assert.ok(hint, lang + ': the customs hint is empty');
    assert.ok(go, lang + ': the customs page has no label on the button');
    assert.ok(hint.includes(go), lang + ': the hint does not name the button it is asking the reader to press (' + JSON.stringify(go) + ') in ' + JSON.stringify(hint));
  }
});

test('the hint does not promise a list that never appears', () => {
  for (const [lang, { hint }] of Object.entries(S)) {
    assert.doesNotMatch(hint, /\b(pick|choose)\b|اختار|wählen|elige|choisissez|выберите|चुनें|选择/i,
      lang + ': the hint still tells the reader to pick a line, which is what it said when nothing appeared');
  }
});
