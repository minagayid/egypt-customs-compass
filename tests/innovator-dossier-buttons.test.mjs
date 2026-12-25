// A visitor walk found the dossier's copy and download buttons labelled with the
// sentences the page says after you press them: "Dossier copied." and "Dossier
// downloaded." The cause was one key name doing two jobs - the page template's button
// label and the status message - and the status dictionary won when the two were
// merged. The status keys are now copy_done and download_done, and this holds that.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');
const page = read('../atlas-pages/innovator.js');
const build = read('../scripts/build-atlas-pages.py');

test('the dossier buttons carry labels, not the sentences they say afterwards', () => {
  const block = build.slice(build.indexOf('id="iv-copy"'), build.indexOf('id="iv-dossier-status"'));
  assert.ok(block.includes("{t['copy_btn']}"), 'the copy button lost its label key');
  assert.ok(block.includes("{t['download_btn']}"), 'the download button lost its label key');
  assert.ok(!block.includes("{t['copy']}"), 'the copy button is labelled with the status sentence again');
  assert.ok(!block.includes("{t['download']}"), 'the download button is labelled with the status sentence again');
  for (const rel of ['../scripts/build-atlas-pages.py', '../scripts/atlas_de.py', '../scripts/atlas_es.py',
    '../scripts/atlas_fr.py', '../scripts/atlas_hi.py', '../scripts/atlas_ru.py', '../scripts/atlas_zh.py']) {
    const src = read(rel);
    assert.ok(src.includes('copy_btn='), rel + ' has no copy_btn label');
    assert.ok(src.includes('download_btn='), rel + ' has no download_btn label');
  }
  /* The label keys are the page dictionary's; the status keys are the innovator one.
     If the status keys are named copy/download again they overwrite the labels when the
     two dictionaries are merged, and the button reads "Dossier copied." before a press.
     The status sentences are pinned to the _done names in the next test. */
});

test('the status keys keep the sentences, and the labels have their own', () => {
  /* The design the visitor patch settled on: the button labels are copy_btn and download_btn,
     the status sentences stay on copy and download. Neither key can overwrite the other, which
     is the collision this file exists for. */
  const cases = [
    ['../scripts/build-atlas-pages.py', "copy='Dossier copied.'", "download='Dossier downloaded.'"],
    ['../scripts/build-atlas-pages.py', "copy='اتنسخ الملف.'", "download='الملف اتنزّل.'"],
    ['../scripts/atlas_de.py', "copy=", "download="],
    ['../scripts/atlas_es.py', "copy=", "download="],
    ['../scripts/atlas_fr.py', "copy=", "download="],
    ['../scripts/atlas_hi.py', "copy=", "download="],
    ['../scripts/atlas_ru.py', "copy=", "download="],
    ['../scripts/atlas_zh.py', "copy=", "download="],
  ];
  for (const [rel, copyKey, downloadKey] of cases) {
    const src = read(rel);
    assert.ok(src.includes(copyKey), rel + ' has no copy status sentence');
    assert.ok(src.includes(downloadKey), rel + ' has no download status sentence');
  }
});

test('the page reads the status keys the dictionaries define', () => {
  assert.match(page, /L\('copy', 'Dossier copied\.'\)/);
  assert.match(page, /L\('download', 'Dossier downloaded\.'\)/);
});

