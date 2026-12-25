import test from 'node:test';
import assert from 'node:assert/strict';
import {sequenceToolLabels} from '../atlas-genopedia/sequence-tools-ui.mjs';

/* Every metric a parser can return is named in the reader's language. The panel
   used to print the parser's own keys, so a reader met "minLength" and
   "gcPercent". This test fails the moment a parser gains a key with no label. */
const KEYS = ['format', 'molecule', 'records', 'reads', 'minLength', 'maxLength',
  'totalResidues', 'total', 'known', 'gc', 'ambiguous', 'gcPercent', 'encoding',
  'meanPhred', 'minPhred', 'maxPhred', 'q20Percent', 'q30Percent'];
const LOCALES = ['en', 'ar', 'fr', 'es', 'de', 'ru', 'hi', 'zh-hans'];

test('every metric key is labelled in every locale', () => {
  for (const locale of LOCALES) {
    const table = sequenceToolLabels[locale];
    assert.ok(table, `missing locale ${locale}`);
    for (const key of KEYS) {
      const label = table.metrics[key];
      assert.equal(typeof label, 'string', `${locale} has no label for ${key}`);
      assert.ok(label.length > 0, `${locale} label for ${key} is empty`);
      assert.notEqual(label, key, `${locale} still shows the raw key ${key}`);
    }
    assert.equal(typeof table.noGc, 'string', `${locale} has no GC-absent sentence`);
    assert.equal(typeof table.pick, 'string', `${locale} has no words for the file button`);
    assert.ok(table.pick.length > 0, `${locale} file button label is empty`);
    assert.equal(typeof table.molecules?.protein, 'string', `${locale} has no word for a protein molecule`);
    assert.ok(table.molecules.protein.length > 0, `${locale} protein word is empty`);
    assert.equal(table.cols.length, 8, `${locale} has ${table.cols.length} BLAST columns`);
    assert.ok(table.cols.every((c) => typeof c === 'string' && c.length > 0), `${locale} has an empty column header`);
  }
});
