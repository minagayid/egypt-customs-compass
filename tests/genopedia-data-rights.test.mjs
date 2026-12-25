import test from 'node:test';
import assert from 'node:assert/strict';
import {dataRightsCopy, dataRightsSources} from '../atlas-genopedia/data-rights-ui.mjs';

const LOCALES = ['en', 'ar', 'fr', 'es', 'de', 'ru', 'hi', 'zh-hans'];

/* The page shows data from four sources. Every one of them names its licence, and
   the licence name is an identifier that must not drift: CC BY 4.0 for UniProt and
   AlphaFold, CC0 for the PDB, public domain for NCBI. A source added without a
   licence, or a licence quietly reworded, fails here. */
test('every source states a licence and a terms link', () => {
  assert.equal(dataRightsSources.length, 4);
  const names = dataRightsSources.map((s) => s.name);
  assert.deepEqual(names, ['UniProt', 'RCSB PDB', 'AlphaFold DB', 'NCBI RefSeq']);
  for (const source of dataRightsSources) {
    assert.ok(source.termsHref?.startsWith('https://'), `${source.name} has no https terms link`);
    const stated = source.licence ?? source.licenceKey;
    assert.ok(stated, `${source.name} states no licence`);
  }
  const byName = Object.fromEntries(dataRightsSources.map((s) => [s.name, s]));
  assert.equal(byName['UniProt'].licence, 'CC BY 4.0');
  assert.equal(byName['RCSB PDB'].licence, 'CC0 1.0');
  assert.equal(byName['AlphaFold DB'].licence, 'CC BY 4.0');
  assert.equal(byName['NCBI RefSeq'].licenceKey, 'publicDomain');
  assert.match(byName['UniProt'].termsHref, /uniprot\.org/);
  assert.match(byName['RCSB PDB'].termsHref, /wwpdb\.org/);
  assert.match(byName['AlphaFold DB'].termsHref, /alphafold\.ebi\.ac\.uk/);
  assert.match(byName['NCBI RefSeq'].termsHref, /ncbi\.nlm\.nih\.gov/);
});

test('the panel is written in every locale', () => {
  for (const locale of LOCALES) {
    const table = dataRightsCopy[locale];
    assert.ok(table, `missing locale ${locale}`);
    for (const key of ['title', 'licence', 'terms', 'publicDomain', 'ncbiCaveat', 'note']) {
      assert.equal(typeof table[key], 'string', `${locale} has no ${key}`);
      assert.ok(table[key].length > 0, `${locale} ${key} is empty`);
    }
  }
});
