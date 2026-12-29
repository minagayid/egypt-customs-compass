import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source = readFileSync(new URL('../atlas-genopedia/record-export.mjs',import.meta.url),'utf8');
// This is a text-only synthetic fixture; never call sequence analytics or a provider.
const buildRecord = Function('proteinProperties',source
  .replace(/^import\s+\{proteinProperties\}.*$/m,'')
  .replace(/export function/g,'function')
  + '\nreturn buildRecord;')(() => null);
const fake = {id:'SYN-TEXT-ONLY',name:'Fictional metadata',fetchedAt:'2026-12-28T00:00:00Z'};
const options = {now: new Date('2026-12-29T00:00:00Z')};
test('standalone text export says FASTA is separate, not beside this file', () => {
  const value=buildRecord({...fake,sequence:'TEXT-FIXTURE-ONLY'},options);
  assert.ok(value.text.includes('available as a separate FASTA export from GenoPedia'));
  assert.ok(!value.text.includes('in the FASTA file beside this one'));
  assert.ok(value.filenames.fasta.endsWith('.fasta'));
  assert.ok(value.filenames.text.endsWith('.txt'));
});
test('without placeholder text, no FASTA export promise appears in plain text', () => {
  const value=buildRecord(fake,options);
  assert.ok(!value.text.includes('available as a separate FASTA export from GenoPedia'));
  assert.ok(!value.text.includes('in the FASTA file beside this one'));
});
