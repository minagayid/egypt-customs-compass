// A control's label says what pressing it does. Not what it did.
//
// Innovator shipped two dossier buttons reading "Dossier copied." and "Dossier downloaded."
// before anyone had pressed either: the project's dictionary gave those two keys a label, and
// the demo's dictionary gave the same two keys the sentence the page says afterwards, so the
// merge handed the sentence to the button. Two test users read it as the page reporting an
// event that had not happened.
//
// The rule below reads every rendered page in every language and holds the shape rather than
// the two strings: an event report is a sentence, and a button label is not. A label that ends
// in a full stop is a sentence, so it fails here whatever language it is written in, and a
// button added later with the same mistake is caught the same way.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/* Every page the generator renders, with the text of every button on it. The pages are built
   once, here, rather than read from a committed copy: the defect was in what the merge produced,
   which exists only after the build. */
function rendered() {
  const code = `
import importlib, json, sys, re, pathlib
sys.path.insert(0, 'scripts')
m = importlib.import_module('build-atlas-pages')
out = {}
for path, html in m.make_pages(pathlib.Path('.')).items():
    if not isinstance(html, str):
        continue
    buttons = []
    for tag in re.findall(r'<button\\b([^>]*)>(.*?)</button>', html, re.S):
        attrs, inner = tag
        text = re.sub(r'<[^>]+>', '', inner).strip()
        ident = (re.search(r'\\bid="([^"]+)"', attrs) or [None, ''])[1]
        buttons.append([ident, text])
    out[path] = buttons
print(json.dumps(out))
`;
  return JSON.parse(execFileSync('python3', ['-c', code], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }));
}

const PAGES = rendered();

test('no button on any page is labelled with a sentence', () => {
  const offenders = [];
  for (const [path, buttons] of Object.entries(PAGES)) {
    for (const [id, text] of buttons) {
      /* A full stop at the end of a control's label is the mark of an event report:
         "Dossier copied." A label names an action, so it does not end like a sentence.
         An ellipsis is not one: "Reading it…" is a state the control is in now. */
      if (/[.۔]\s*$/.test(text)) offenders.push(`${path} #${id || '?'}: ${JSON.stringify(text)}`);
    }
  }
  assert.deepEqual(offenders, [], 'these controls report an event instead of naming an action:\n' + offenders.join('\n'));
});

test('the dossier buttons name the action, in both languages that carry the dossier', () => {
  const label = (path, id) => {
    const found = (PAGES[path] || []).find(([bid]) => bid === id);
    return found ? found[1] : null;
  };
  assert.equal(label('innovator/index.html', 'iv-copy'), 'Copy dossier');
  assert.equal(label('innovator/index.html', 'iv-download'), 'Download .txt');
  assert.equal(label('ar/innovator/index.html', 'iv-copy'), 'انسخ الملف');
  assert.equal(label('ar/innovator/index.html', 'iv-download'), 'نزّل ملف نصي');
});
