// Two things the served page got wrong, in the order a person actually works:
// choosing a variant file after a FASTA left the protein card underneath, and the
// count the panel claimed to have made was never shown because the limit sentence
// replaced it in the one status line.

import test from 'node:test';
import assert from 'node:assert/strict';
import { wireFileInput, clearPreviousResult, readSequenceFile } from '../lib/genopedia/file-input.mjs';

const FASTA = '>sp|P69905|HBA_HUMAN\nMVLSPADKTNVKAAWGKVGAHAGEYGAEALERMFLSFPTTKTYFPHF\n';
const VCF = '##fileformat=VCFv4.2\n#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO\n7\t117548628\t.\tA\tG\t.\tPASS\t.\n7\t117548630\t.\tAT\tA\t.\tPASS\t.\n7\t117548633\t.\tA\t<DEL>\t.\tPASS\t.\n';

function fakeInput(file) {
  const listeners = {};
  return {
    files: [file],
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    async fire() { for (const fn of listeners.change || []) await fn(); },
  };
}

function fakePage() {
  const children = ['the protein card from the FASTA'];
  const host = { replaceChildren() { children.length = 0; } };
  return {
    children,
    document: { getElementById: (id) => (id === 'seq-result' ? host : null) },
  };
}

test('a variant file says how many it counted and what they are, in the message the page shows', async () => {
  const messages = [];
  const input = fakeInput({ name: 'variants.vcf', type: '', text: async () => VCF });
  wireFileInput({ input, lang: 'en', onMessage: (m) => messages.push(m) });
  await input.fire();
  assert.equal(messages.length, 1, 'one message, so the second cannot replace the first');
  assert.match(messages[0], /3 alternate alleles at 3 positions on 1 chromosome/);
  assert.match(messages[0], /1 single-base/);
  assert.match(messages[0], /1 insertion or deletion/);
  assert.match(messages[0], /1 other/);
  assert.match(messages[0], /counted, not mapped/);
});

test('the previous answer is gone before the new file is read, whatever the new file is', async () => {
  const order = [];
  const page = fakePage();
  const seq = { result: { kind: 'protein', length: 142 }, phase: 'done', text: 'MVLS' };
  const field = { value: 'MVLS' };
  const input = fakeInput({ name: 'variants.vcf', type: '', text: async () => VCF });
  wireFileInput({
    input, lang: 'en',
    onClear: () => { order.push('clear'); clearPreviousResult({ seq, field, document: page.document }); },
    onMessage: () => order.push('message'),
    onVcf: () => order.push('vcf'),
  });
  await input.fire();
  assert.deepEqual(order.slice(0, 2), ['clear', 'message']);
  assert.equal(seq.result, null, 'the protein result is gone');
  assert.equal(seq.text, '');
  assert.equal(field.value, '');
  assert.deepEqual(page.children, [], 'and the rendered card with it');
});

test('a refused file clears the last answer too', async () => {
  const page = fakePage();
  const seq = { result: { kind: 'protein' }, phase: 'done', text: 'MVLS' };
  const field = { value: 'MVLS' };
  const messages = [];
  const input = fakeInput({ name: 'notes.docx', type: '', text: async () => 'just some words' });
  wireFileInput({
    input, lang: 'en',
    onClear: () => clearPreviousResult({ seq, field, document: page.document }),
    onMessage: (m) => messages.push(m),
  });
  await input.fire();
  assert.equal(seq.result, null);
  assert.deepEqual(page.children, []);
  assert.match(messages[0], /Unrecognized file type/);
});

test('clearing leaves the file control and the status line alone', () => {
  const seq = { result: { kind: 'protein' }, phase: 'done', text: 'X' };
  const field = { value: 'X' };
  const untouched = [];
  const document = {
    getElementById(id) {
      if (id === 'seq-result') return { replaceChildren: () => untouched.push('result') };
      untouched.push('other:' + id);
      return { replaceChildren: () => untouched.push('wrong') };
    },
  };
  clearPreviousResult({ seq, field, document });
  assert.deepEqual(untouched, ['result'], 'only the result region is touched');
});

test('a FASTA still loads and runs as before', async () => {
  const got = readSequenceFile({ name: 'hba.fasta', type: '', text: FASTA });
  assert.equal(got.ok, true);
  assert.equal(got.format, 'fasta');
  assert.match(got.sequence, /^MVLSPADKTNVKAAWGKVGAHAGEYGAEALERMFLSFPTTKTYFPHF$/);
});
