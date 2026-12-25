import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync, readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

/* One numeral system on the site, and it is Latin digits. That is why an Arabic
   page can show "1,480.00 EGP" and "2026-12-17" without the reader stumbling, and
   why the customs page stopped printing Arabic-Indic amounts. The GenoPedia
   quality panel was the one place that disagreed: its file label said "حد ٥
   ميجابايت" beside a panel that prints 5 MB in every other language. A quoted
   figure keeps its source's form; a label we wrote does not. */
const ARABIC_INDIC = /[\u0660-\u0669\u06f0-\u06f9]/;
const ARABIC_LETTER = /[\u0621-\u064a]/;
const DIRS = ['atlas-genopedia', 'lib/genopedia'];

function sources() {
  const files = [];
  for (const dir of DIRS) {
    const base = fileURLToPath(new URL(`../${dir}/`, import.meta.url));
    for (const name of readdirSync(base)) {
      if (name.endsWith('.mjs')) files.push(`${dir}/${name}`);
    }
  }
  return files;
}

test('no Arabic-Indic digits in GenoPedia copy', () => {
  const found = [];
  for (const file of sources()) {
    const text = readFileSync(fileURLToPath(new URL(`../${file}`, import.meta.url)), 'utf8');
    text.split('\n').forEach((line, i) => {
      const trimmed = line.trim();
      /* A comment may quote a reader's own input; rendered copy may not carry it. */
      if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) return;
      if (ARABIC_LETTER.test(line) && ARABIC_INDIC.test(line)) found.push(`${file}:${i + 1} ${line.trim().slice(0, 80)}`);
    });
  }
  assert.deepEqual(found, [], `Arabic-Indic digits in GenoPedia copy:\n${found.join('\n')}`);
});

test('the file label names its limit in Latin digits', () => {
  const text = readFileSync(fileURLToPath(new URL('../atlas-genopedia/sequence-tools-ui.mjs', import.meta.url)), 'utf8');
  assert.match(text, /اختار ملف \(حد 5 ميجابايت/, 'the Arabic file label does not say 5');
  assert.doesNotMatch(text, /حد ٥ ميجابايت/, 'the Arabic file label still says ٥');
});
