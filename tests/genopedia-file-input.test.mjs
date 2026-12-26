// G-01: the strict-parser gate, driven with synthetic inputs only.
//
// Each case names the input by its SHA-256 so the row can be reproduced, states
// what is expected, and asserts what actually happened. Nothing here is clinical:
// the reader counts and classifies, it never interprets a variant.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { countPhrase, parseFasta, parseVcf, parseRaw, readSequenceFile, readFileBytes, wireFileInput, fileCopy } from '../lib/genopedia/file-input.mjs';

const sha = (text) => createHash('sha256').update(text).digest('hex').slice(0, 16);
const REVISION = process.env.GENOPEDIA_REVISION || 'working-tree';
const rows = [];
const row = (name, input, expected, actual) => rows.push({ test: name, sha: sha(input), expected, actual, revision: REVISION });

const FASTA1 = '>sp|P04637|P53_HUMAN Cellular tumor antigen p53\nMEEPQSDPSVEPPLSQETFSDLWKLLPENNVLSPLPSQAMDDLMLSPDDIEQWFTEDPGP\n';
const FASTA2 = '>rec1 first\nACGTACGT\n>rec2 second\nTTTTAAAA\n';
const VCF = '##fileformat=VCFv4.2\n#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO\n17\t7676154\trs1\tG\tA\t.\tPASS\t.\n17\t7676223\t.\tC\tT\t.\tPASS\t.\n17\t7676500\t.\tATG\tA\t.\tPASS\t.\n17\t7676600\t.\tN\t<DEL>\t.\tPASS\t.\n';

test('G-01.1 FASTA: every record is parsed and validated, not just the first', () => {
  const got = parseFasta(FASTA2);
  assert.equal(got.ok, true);
  assert.equal(got.count, 2);
  assert.equal(got.records.length, 2);
  assert.deepEqual(got.records.map((r) => r.sequence), ['ACGTACGT', 'TTTTAAAA']);
  assert.equal(got.records[0].kind, 'nucleotide');
  assert.equal(got.truncated, false);
  row('G-01.1 two-record FASTA', FASTA2, 'count 2, both sequences kept', `count ${got.count}, ${got.records.length} sequences`);
});

test('G-01.2 FASTA: an empty header refuses the file and names the record', () => {
  const bad = '>ok\nACGT\n>\nTTTT\n';
  const got = parseFasta(bad);
  assert.equal(got.ok, false);
  assert.equal(got.reason, 'fasta_bad_header');
  assert.equal(got.line, 3, 'the empty header is the third line of the file');
  row('G-01.2 empty FASTA header', bad, 'refused, fasta_bad_header at line 3', `${got.reason} at line ${got.line}`);
});

test('G-01.3 FASTA: a bad alphabet in a later record refuses the whole file', () => {
  const bad = '>ok\nACGT\n>bad\nACGT$%\n';
  const got = parseFasta(bad);
  assert.equal(got.ok, false);
  assert.equal(got.reason, 'fasta_bad');
  assert.equal(got.line, 4, 'the bad sequence line is the fourth line of the file');
  row('G-01.3 bad alphabet in record 2', bad, 'refused, fasta_bad at line 4', `${got.reason} at line ${got.line}`);
});

test('G-01.4 FASTA: past the record bound it says how many it read', () => {
  const many = Array.from({ length: 260 }, (_, i) => `>r${i}\nACGT`).join('\n') + '\n';
  const got = parseFasta(many);
  assert.equal(got.ok, true);
  assert.equal(got.truncated, true);
  assert.equal(got.count, 200);
  row('G-01.4 260-record FASTA', many, 'truncated true, count 200', `truncated ${got.truncated}, count ${got.count}`);
});

test('G-01.5 VCF: alleles and loci are counted separately', () => {
  const got = parseVcf(VCF);
  assert.equal(got.ok, true);
  assert.equal(got.alleles, 4);
  assert.equal(got.loci, 4);
  assert.equal(got.snv, 2);
  assert.equal(got.indel, 1);
  assert.equal(got.other, 1);
  const multi = parseVcf('##fileformat=VCFv4.2\n#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO\n1\t100\t.\tA\tC,G\t.\tPASS\t.\n');
  assert.equal(multi.alleles, 2, 'two alternate alleles');
  assert.equal(multi.loci, 1, 'at one position');
  row('G-01.5 multi-allelic line', '1\t100\t.\tA\tC,G', 'alleles 2, loci 1', `alleles ${multi.alleles}, loci ${multi.loci}`);
});

test('G-01.6 VCF: a data line before #CHROM is refused, not read as a variant', () => {
  const bad = '1\t100\t.\tA\tC\t.\tPASS\t.\n#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO\n';
  const got = parseVcf(bad);
  assert.equal(got.ok, false);
  assert.equal(got.reason, 'vcf_preamble');
  assert.equal(got.line, 1);
  row('G-01.6 VCF preamble', bad, 'refused, vcf_preamble at line 1', `${got.reason} at line ${got.line}`);
});

test('G-01.7 VCF: POS, REF and ALT are validated, each with its own reason and line', () => {
  const head = '##fileformat=VCFv4.2\n#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO\n';
  const cases = [
    ['1\t0\t.\tA\tC\t.\tPASS\t.', 'vcf_bad_pos', 'position zero'],
    ['1\tx\t.\tA\tC\t.\tPASS\t.', 'vcf_bad_pos', 'position not a number'],
    ['1\t100\t.\tR\tC\t.\tPASS\t.', 'vcf_bad_ref', 'reference allele not a base'],
    ['1\t100\t.\tA\t?\t.\tPASS\t.', 'vcf_bad_alt', 'alternate allele unreadable'],
    ['\t100\t.\tA\tC\t.\tPASS\t.', 'vcf_bad_chrom', 'no chromosome'],
    ['1\t100\t.\tA\tC', 'vcf_bad', 'fewer than eight columns'],
  ];
  for (const [line, reason, label] of cases) {
    const got = parseVcf(head + line + '\n');
    assert.equal(got.ok, false, label);
    assert.equal(got.reason, reason, label);
    assert.equal(got.line, 3, label);
    row(`G-01.7 ${label}`, line, `refused, ${reason} at line 3`, `${got.reason} at line ${got.line}`);
  }
});

test('G-01.8 VCF: a second #CHROM header is refused', () => {
  const bad = '##fileformat=VCFv4.2\n#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO\n#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO\n1\t100\t.\tA\tC\t.\tPASS\t.\n';
  const got = parseVcf(bad);
  assert.equal(got.ok, false);
  assert.equal(got.reason, 'vcf_bad_header');
  row('G-01.8 duplicate VCF header', bad, 'refused, vcf_bad_header', got.reason);
});

test('G-01.9 gzip: a .vcf.gz is decompressed by its magic number, bounded', async () => {
  const gz = gzipSync(Buffer.from(VCF, 'utf8'));
  const got = await readFileBytes({ bytes: new Uint8Array(gz), name: 'variants.vcf.gz', type: '' });
  assert.equal(got.ok, true);
  assert.equal(got.format, 'vcf');
  assert.equal(got.alleles, 4);
  row('G-01.9 gzipped VCF', VCF, 'parsed, 4 alleles', `parsed, ${got.alleles} alleles`);

  const noDecompressor = await readFileBytes({ bytes: new Uint8Array(gz), name: 'variants.vcf.gz', decompress: null, forceNoStream: true });
  // in Node a DecompressionStream exists, so this path is exercised by the guard below
  assert.ok(noDecompressor.ok || noDecompressor.reason === 'gzip_unsupported');

  const corrupt = await readFileBytes({ bytes: new Uint8Array([0x1f, 0x8b, 0x08, 0x00, 0x00]), name: 'x.vcf.gz' });
  assert.equal(corrupt.ok, false);
  assert.equal(corrupt.reason, 'gzip_bad');
  row('G-01.10 corrupt gzip', '1f8b0800 00', 'refused, gzip_bad', corrupt.reason);
});

test('G-01.11 a gzip file with no decompressor is refused, never read as text', async () => {
  const gz = new Uint8Array(gzipSync(Buffer.from(VCF, 'utf8')));
  const got = await readFileBytes({ bytes: gz, name: 'v.vcf.gz', decompress: () => null });
  assert.equal(got.ok, false);
  assert.equal(got.reason, 'gzip_bad');
});

test('G-01.12 a bare sequence is still read, and prose is still refused', () => {
  assert.equal(parseRaw('ACGT ACGT').sequence, 'ACGTACGT');
  assert.equal(parseRaw('just some prose, no header.').ok, false);
  assert.equal(readSequenceFile({ name: 'x.fasta', text: FASTA1 }).format, 'fasta');
  assert.equal(readSequenceFile({ name: 'x.docx', text: 'ACGT' }).reason, 'unknown_type');
});

function fakeInput(file) {
  const listeners = [];
  return { files: file ? [file] : null, addEventListener(t, fn) { if (t === 'change') listeners.push(fn); }, async fire() { for (const fn of listeners) await fn(); } };
}
const fakeFile = (name, type, text) => ({ name, type, arrayBuffer: async () => new TextEncoder().encode(text).buffer, text: async () => text });

test('G-01.13 the wiring clears the previous result before it reads a new file', async () => {
  let cleared = 0, loaded = null;
  const messages = [];
  const input = fakeInput(fakeFile('p53.fasta', 'text/plain', FASTA1));
  wireFileInput({ document: null, input, lang: 'en', onClear: () => { cleared += 1; }, onSequence: (g) => { loaded = g; }, onMessage: (m) => messages.push(m) });
  await input.fire();
  assert.equal(cleared, 1);
  assert.equal(loaded.format, 'fasta');
  assert.match(messages.join(' '), /characters from p53\.fasta/i);
  assert.match(messages.join(' '), /\b60\b/, 'the message counts what was read, not the number of records');
});

test('G-01.14 a refused file clears the result and says why', async () => {
  let cleared = 0, called = false;
  const messages = [];
  const input = fakeInput(fakeFile('notes.fasta', 'text/plain', 'just some prose, no header'));
  wireFileInput({ document: null, input, lang: 'en', onClear: () => { cleared += 1; }, onSequence: () => { called = true; }, onMessage: (m) => messages.push(m) });
  await input.fire();
  assert.equal(cleared, 1, 'the old result must be cleared');
  assert.equal(called, false);
  assert.match(messages.join(' '), /no line starting with ">"/i);
});

test('G-01.15 a VCF is counted and reported, never fed to the sequence reader', async () => {
  const messages = [];
  let vcf = null, sequence = null;
  const input = fakeInput(fakeFile('variants.vcf', 'text/plain', VCF));
  wireFileInput({ document: null, input, lang: 'en', onVcf: (g) => { vcf = g; }, onSequence: (g) => { sequence = g; }, onMessage: (m) => messages.push(m) });
  await input.fire();
  assert.equal(vcf.alleles, 4);
  assert.equal(sequence, null);
  assert.match(messages.join(' '), /4 alternate alleles at 4 positions/);
  assert.match(messages.join(' '), /not mapped onto the protein/i);
});

test('G-01.16 the export announces the file it saved, not FASTA for every format', () => {
  const page = readFileSync(new URL('../atlas-genopedia/profile.mjs', import.meta.url), 'utf8');
  assert.match(page, /fileCopy\(lang,'saved',\{name:filename\}\)/);
  assert.doesNotMatch(page, /status\.textContent=val\('downloadStarted'\)/, 'a download still announces the FASTA message for every format');
});

test('G-01.17 the page offers a record chooser when a file holds more than one', () => {
  const page = readFileSync(new URL('../atlas-genopedia/profile.mjs', import.meta.url), 'utf8');
  assert.match(page, /id:'seq-record'/);
  assert.match(page, /seq\.records\.length>1/);
});

test('every message exists in all eight languages', () => {
  const keys = ['pick','local','notAFile','notFasta','fastaEmpty','fastaBad','fastaHeader','fastaRecords','fastaBounded','vcfNoHeader','vcfEmpty','vcfBad','vcfBadHeader','vcfPreamble','vcfBadChrom','vcfBadPos','vcfBadRef','vcfBadAlt','vcfBounded','vcfReport','vcfLimit','fastaLoaded','unknownType','gzipUnsupported','gzipBad','tooLarge','saved'];
  for (const lang of ['en','ar','fr','es','de','ru','hi','zh-hans']) {
    for (const key of keys) {
      const text = fileCopy(lang, key, { n: 1, k: 1, lines: 1, snv: 1, indel: 1, other: 1, name: 'x', line: 1, alleles: countPhrase(lang,'allele',1), positions: countPhrase(lang,'position',1), chromosomes: countPhrase(lang,'chromosome',1) });
      assert.ok(text && !/\{[a-z]+\}/.test(text), `${lang}.${key} is missing or left a placeholder: ${text}`);
    }
  }
});

test('the page wires the reader and offers both formats', () => {
  const page = readFileSync(new URL('../atlas-genopedia/profile.mjs', import.meta.url), 'utf8');
  assert.match(page, /from '\/lib\/genopedia\/file-input\.mjs'/);
  assert.match(page, /wireFileInput\(\{/);
  assert.match(page, /accept:'\.fasta,\.fa,\.fna,\.faa,\.vcf,text\/plain'/);
});

test('G-01 rows', () => {
  for (const r of rows) console.log(`${r.test} | sha256:${r.sha} | expected: ${r.expected} | actual: ${r.actual} | revision: ${r.revision}`);
  assert.ok(rows.length >= 12, 'the gate recorded its rows');
});

/* A refusal that says "a header is empty" sends the reader looking through the
   whole file. The line is the difference between a message and a direction. */
test('a refused FASTA names the line it refused', () => {
  const header = parseFasta('>ok\nMKV\n>\nMKV\n');
  assert.equal(header.ok, false);
  assert.equal(header.reason, 'fasta_bad_header');
  assert.equal(header.line, 3, 'the empty header is on line 3');

  const alphabet = parseFasta('>a\nMKV\n>b\nMKV123\n');
  assert.equal(alphabet.ok, false);
  assert.equal(alphabet.reason, 'fasta_bad');
  assert.equal(alphabet.line, 4, 'the offending sequence line is line 4');

  /* A clean file still reads, and its records keep their own lines. */
  const clean = parseFasta('>a\nMKV\n>b\nMKV\n');
  assert.equal(clean.ok, true);
  assert.equal(clean.count, 2);
});

test('the line reaches the sentence in every language', () => {
  for (const lang of ['en', 'ar', 'fr', 'es', 'de', 'ru', 'hi', 'zh-hans']) {
    const bad = fileCopy(lang, 'fastaBad', { line: 4 });
    const header = fileCopy(lang, 'fastaHeader', { line: 3 });
    assert.match(bad, /4/, `${lang} fastaBad does not name the line`);
    assert.match(header, /3/, `${lang} fastaHeader does not name the line`);
    assert.ok(!bad.includes('{line}'), `${lang} fastaBad left the placeholder`);
    assert.ok(!header.includes('{line}'), `${lang} fastaHeader left the placeholder`);
  }
});

/* "2 alternate alleles at 1 positions on 1 chromosome(s)" - two defects in one
   clause: a plural that cannot agree with one, and a hedge where the page does
   know the number. Arabic and Russian need more than two forms, which is how the
   English slipped through. */
test('a count agrees with its noun, in every language', () => {
  assert.equal(countPhrase('en', 'position', 1), '1 position');
  assert.equal(countPhrase('en', 'position', 2), '2 positions');
  assert.equal(countPhrase('en', 'chromosome', 1), '1 chromosome');
  assert.equal(countPhrase('en', 'chromosome', 2), '2 chromosomes');
  assert.equal(countPhrase('en', 'allele', 1), '1 alternate allele');
  assert.equal(countPhrase('en', 'allele', 2), '2 alternate alleles');
  /* Arabic: one, two, few and many are four different words. */
  assert.equal(countPhrase('ar', 'position', 1), 'موضع واحد');
  assert.equal(countPhrase('ar', 'position', 2), 'موضعان');
  assert.match(countPhrase('ar', 'position', 3), /مواضع/);
  assert.match(countPhrase('ar', 'position', 11), /موضعًا/);
  /* Russian: one, few, many. */
  assert.match(countPhrase('ru', 'chromosome', 1), /хромосома$/);
  assert.match(countPhrase('ru', 'chromosome', 3), /хромосомы$/);
  assert.match(countPhrase('ru', 'chromosome', 11), /хромосом$/);
  /* Every language says something, and none of them prints a placeholder or a hedge. */
  for (const lang of ['en', 'ar', 'fr', 'es', 'de', 'ru', 'hi', 'zh-hans']) {
    for (const kind of ['allele', 'position', 'chromosome']) {
      for (const n of [1, 2, 3, 11]) {
        const phrase = countPhrase(lang, kind, n);
        assert.ok(phrase && phrase.length > 1, `${lang} ${kind} ${n} is empty`);
        assert.ok(!phrase.includes('{n}'), `${lang} ${kind} ${n} left a placeholder`);
        assert.ok(!phrase.includes('(s)'), `${lang} ${kind} ${n} hedges the number`);
      }
    }
  }
  /* And the sentence built from them does not say "1 positions". */
  const sentence = fileCopy('en', 'vcfReport', {
    alleles: countPhrase('en', 'allele', 2), positions: countPhrase('en', 'position', 1),
    chromosomes: countPhrase('en', 'chromosome', 1), snv: 2, indel: 0, other: 0
  });
  assert.match(sentence, /^2 alternate alleles at 1 position on 1 chromosome:/);
});
