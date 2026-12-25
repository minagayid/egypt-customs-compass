// A sequence or variant file in, a real parse out, and a refusal with its reason
// when the file is not what its name says.
//
// The wiring is driven, not read: the same wireFileInput the page uses is handed a
// fake input and a fake file, and the test presses the change event.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseFasta, parseVcf, parseRaw, readSequenceFile, wireFileInput, fileCopy } from '../lib/genopedia/file-input.mjs';

const FASTA = '>sp|P04637|P53_HUMAN Cellular tumor antigen p53\nMEEPQSDPSVEPPLSQETFSDLWKLLPENNVLSPLPSQAMDDLMLSPDDIEQWFTEDPGP\nDEAPRMPEAAPPVAPAPAAPTPAAPAPAPSWPLSSSVPSQKTYQGSYGFRLGFLHSGTAK\n';
const VCF = [
  '##fileformat=VCFv4.2',
  '##source=harness',
  '#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO',
  '17\t7676154\trs1\tG\tA\t.\tPASS\t.',
  '17\t7676223\t.\tC\tT\t.\tPASS\t.',
  '17\t7676500\t.\tATG\tA\t.\tPASS\t.',
  '17\t7676600\t.\tN\t<DEL>\t.\tPASS\t.',
].join('\n');

test('FASTA: the first record is read and the rest are counted', () => {
  const got = parseFasta(FASTA);
  assert.equal(got.ok, true);
  assert.equal(got.format, 'fasta');
  assert.match(got.header, /P04637/);
  assert.equal(got.sequence.startsWith('MEEPQSDPSV'), true);
  assert.equal(got.records, 1);
  assert.equal(got.ignored, 0);

  const two = parseFasta('>a\nACGT\n>b\nTTTT\n');
  assert.equal(two.ok, true);
  assert.equal(two.sequence, 'ACGT');
  assert.equal(two.ignored, 1);
});

test('FASTA: no header, no sequence, or bad characters are refused with the reason', () => {
  assert.deepEqual(parseFasta('ACGTACGT'), { ok: false, reason: 'not_fasta' });
  assert.deepEqual(parseFasta('>empty\n\n'), { ok: false, reason: 'fasta_empty' });
  assert.deepEqual(parseFasta('>bad\nACGT1234$%\n'), { ok: false, reason: 'fasta_bad' });
});

test('VCF: variants are counted and classified', () => {
  const got = parseVcf(VCF);
  assert.equal(got.ok, true);
  assert.equal(got.total, 4);
  assert.equal(got.chroms, 1);
  assert.equal(got.snv, 2);
  assert.equal(got.indel, 1);
  assert.equal(got.other, 1);
});

test('VCF: a multi-allelic line counts each allele', () => {
  const got = parseVcf('##fileformat=VCFv4.2\n#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO\n1\t100\t.\tA\tC,G\t.\tPASS\t.\n');
  assert.equal(got.total, 2);
  assert.equal(got.snv, 2);
});

test('VCF: no header, no variants, or a short line are refused with the reason and the line', () => {
  assert.deepEqual(parseVcf('1\t100\t.\tA\tC\t.\tPASS\t.'), { ok: false, reason: 'vcf_no_header' });
  assert.deepEqual(parseVcf('##fileformat=VCFv4.2\n#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO\n'), { ok: false, reason: 'vcf_empty' });
  const short = parseVcf('##fileformat=VCFv4.2\n#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO\n1\t100\t.\tA\tC\t.\tPASS\t.\n1\t200\t.\tA\tC\n');
  assert.equal(short.ok, false);
  assert.equal(short.reason, 'vcf_bad');
  assert.equal(short.line, 4);
});

test('a file is read by its extension, its declared type, or its first character', () => {
  assert.equal(readSequenceFile({ name: 'x.fasta', text: FASTA }).format, 'fasta');
  assert.equal(readSequenceFile({ name: 'x.vcf', text: VCF }).format, 'vcf');
  assert.equal(readSequenceFile({ name: 'x.txt', text: 'ACGTACGTAC' }).format, 'raw');
  assert.equal(readSequenceFile({ name: 'x.docx', text: 'ACGT' }).reason, 'unknown_type');
  assert.equal(readSequenceFile({ name: 'x', text: '' }).reason, 'not_a_file');
});

test('parseRaw reads a bare sequence and refuses text with punctuation', () => {
  // A block of letters with no punctuation is a sequence as far as this module can
  // tell; the page runs its own looksLikeText check before analysing it, which is
  // where prose of ordinary words is caught.
  assert.equal(parseRaw('ACGT ACGT').sequence, 'ACGTACGT');
  assert.equal(parseRaw('just some prose, no header.').ok, false);
  assert.equal(parseRaw('   ').ok, false);
});

function fakeInput(file) {
  const listeners = [];
  return {
    files: file ? [file] : null,
    addEventListener(type, fn) { if (type === 'change') listeners.push(fn); },
    async fire() { for (const fn of listeners) await fn(); },
  };
}

const fakeFile = (name, type, text) => ({ name, type, text: async () => text });

test('the wiring loads a FASTA sequence and says what it read', async () => {
  const messages = [];
  let loaded = null;
  const input = fakeInput(fakeFile('p53.fasta', 'text/plain', FASTA));
  wireFileInput({ document: null, input, lang: 'en', onSequence: (got) => { loaded = got; }, onMessage: (m) => messages.push(m) });
  await input.fire();
  assert.equal(loaded.format, 'fasta');
  assert.equal(loaded.sequence.startsWith('MEEPQ'), true);
  assert.match(messages.join(' '), /bases from p53\.fasta/i);
});

test('the wiring reports a VCF instead of feeding it to the sequence reader', async () => {
  const messages = [];
  let vcf = null;
  let sequence = null;
  const input = fakeInput(fakeFile('variants.vcf', 'text/plain', VCF));
  wireFileInput({ document: null, input, lang: 'en', onVcf: (got) => { vcf = got; }, onSequence: (got) => { sequence = got; }, onMessage: (m) => messages.push(m) });
  await input.fire();
  assert.equal(vcf.total, 4);
  assert.equal(sequence, null, 'a VCF must not be fed to the sequence analysis');
  assert.match(messages.join(' '), /4 variants/);
  assert.match(messages.join(' '), /not mapped onto the protein/i);
});

test('the wiring refuses a file that is not what its name says, and says why', async () => {
  const messages = [];
  let called = false;
  const input = fakeInput(fakeFile('notes.fasta', 'text/plain', 'just some prose, no header'));
  wireFileInput({ document: null, input, lang: 'en', onSequence: () => { called = true; }, onMessage: (m) => messages.push(m) });
  await input.fire();
  assert.equal(called, false);
  assert.match(messages.join(' '), /no line starting with ">"/i);
});

test('the wiring refuses an empty file and an unknown type', async () => {
  const empty = [];
  const a = fakeInput(fakeFile('empty.fasta', 'text/plain', '   '));
  wireFileInput({ document: null, input: a, lang: 'en', onMessage: (m) => empty.push(m) });
  await a.fire();
  assert.match(empty.join(' '), /empty or could not be read/i);

  const unknown = [];
  const b = fakeInput(fakeFile('report.docx', 'application/msword', 'ACGT'));
  wireFileInput({ document: null, input: b, lang: 'en', onMessage: (m) => unknown.push(m) });
  await b.fire();
  assert.match(unknown.join(' '), /Unrecognized file type/i);
});

test('every message exists in all eight languages', () => {
  const keys = ['pick', 'local', 'notAFile', 'notFasta', 'fastaEmpty', 'fastaBad', 'fastaIgnored', 'vcfNoHeader', 'vcfEmpty', 'vcfBad', 'vcfReport', 'vcfLimit', 'fastaLoaded', 'unknownType'];
  for (const lang of ['en', 'ar', 'fr', 'es', 'de', 'ru', 'hi', 'zh-hans']) {
    for (const key of keys) {
      const text = fileCopy(lang, key, { n: 1, c: 1, snv: 1, indel: 1, other: 1, name: 'x', line: 1 });
      assert.ok(text && !/\{[a-z]+\}/.test(text), `${lang}.${key} is missing or left a placeholder: ${text}`);
    }
  }
});

test('the GenoPedia page wires the file input and offers both formats', () => {
  const page = readFileSync(new URL('../atlas-genopedia/profile.mjs', import.meta.url), 'utf8');
  assert.match(page, /from '\/lib\/genopedia\/file-input\.mjs'/, 'the page does not import the reader');
  assert.match(page, /wireFileInput\(\{/, 'the page never calls wireFileInput');
  assert.match(page, /accept:'\.fasta,\.fa,\.fna,\.faa,\.vcf,text\/plain'/, 'the input does not offer FASTA and VCF');
  assert.match(page, /position:absolute;inline-size:1px/, 'the file input is not visually hidden');
});
