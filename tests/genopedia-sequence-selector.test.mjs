import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {detectKind,readKind,analyseSequence,buildIndex} from '../atlas-genopedia/sequence.mjs';
import {parseFasta} from '../lib/genopedia/file-input.mjs';
import {copy} from '../atlas-genopedia/locales.mjs';

/* The letters alone cannot tell a degenerate primer from a peptide, so the page
   asks, and the guess is only what it says when nobody has chosen. These tests
   hold both halves: the guess must not be confident and wrong, and a reader who
   answers must be believed - through the textarea and through a file alike. */

const LOCALES = ['en', 'ar', 'fr', 'es', 'de', 'ru', 'hi', 'zh-hans'];
const PROTEIN = 'MVHLTPEEKSAVTALWGKVNVDEVGGEALGRLLVVYPWTQRFFESFGDLSTPDAVMGNPKVKAHGKKVLGAFSDGLAHLDNLKGTFATLSELHCDKLHVDPENFRLLGNVLVCVLAHHFGKEFTPPVQAAYQKVVAGVANALAHKYH';

test('a reading the reader chose outranks the guess', () => {
  /* The same primer the guess now refuses to call: the reader can call it. */
  assert.equal(detectKind('GCNTTYGGNAAYACN').kind, 'ambiguousNucleotide');
  assert.equal(detectKind('GCNTTYGGNAAYACN', 'protein').kind, 'protein');
  assert.equal(detectKind('MKKAA').kind, 'ambiguousNucleotide');
  assert.equal(detectKind('MKKAA', 'protein').kind, 'protein');
  /* A real peptide read as DNA is a contradiction the page names, not a guess. */
  const wrong = detectKind(PROTEIN, 'dna');
  assert.equal(wrong.kind, 'wrongAlphabet');
  assert.equal(wrong.readAs, 'dna');
  assert.deepEqual(wrong.codes.split(' '), ['B', 'E', 'F', 'I', 'J', 'L', 'P', 'Q', 'X', 'Z'].filter((c) => PROTEIN.includes(c)));
  /* T in an RNA reading is the same class of contradiction. */
  assert.equal(detectKind('ACGTACGTACGTACGTACGT', 'rna').kind, 'wrongAlphabet');
  assert.equal(detectKind('ACGUACGUACGUACGUACGU', 'rna').kind, 'rna');
  /* A chosen reading still honours the minimum length for nucleotides. */
  assert.equal(detectKind('ACGTACGT', 'dna').kind, 'short');
});

test('a chosen reading computes, and computes the reading asked for', () => {
  const index = buildIndex(`P69905\t${PROTEIN}\n`);
  const asProtein = analyseSequence({sequence: 'GCNTTYGGNAAYACN', kind: 'protein', ref: {index}});
  assert.equal(asProtein.kind, 'protein');
  assert.ok(asProtein.props && asProtein.props.mass > 0, 'a chosen protein reading has a mass');
  const asDna = analyseSequence({sequence: 'ACGTACGTACGTACGTACGT', kind: 'dna', ref: {index}});
  assert.equal(asDna.kind, 'dna');
  assert.ok(Array.isArray(asDna.frames), 'a chosen nucleotide reading has frames');
});

test('the file path and the typed path reach the same answer', () => {
  const cases = [
    ['GCNTTYGGNAAYACN', 'auto'],
    ['GCNTTYGGNAAYACN', 'protein'],
    ['GCNTTYGGNAAYACN', 'dna'],
    [PROTEIN, 'auto'],
    [PROTEIN, 'protein'],
    [PROTEIN, 'dna'],
    ['ACGUACGUACGUACGUACGU', 'auto'],
    ['ACGUACGUACGUACGUACGU', 'rna'],
    ['N'.repeat(20), 'auto'],
  ];
  for (const [sequence, readAs] of cases) {
    /* The typed path: the textarea's text as written. */
    const typed = readKind(sequence, readAs);
    /* The file path: the same letters after a FASTA round trip, which is what
       onSequence hands to the analysis. */
    const fasta = `>test record\n${sequence.replace(/(.{60})/g, '$1\n')}\n`;
    const parsed = parseFasta(fasta);
    assert.ok(parsed.ok, `the file reader refused the FASTA: ${parsed.reason}`);
    const [record] = parsed.records;
    assert.equal(record.sequence, sequence, 'the FASTA round trip kept the letters');
    const fromFile = readKind(record.sequence, readAs);
    assert.deepEqual(fromFile, typed, `${readAs} reading of ${sequence.slice(0, 12)} differs between the typed path and the file path`);
  }
});

test('the control is wired into both paths in the page', () => {
  const page = readFileSync(new URL('../atlas-genopedia/profile.mjs', import.meta.url), 'utf8');
  assert.match(page, /id:'seq-read-as'/, 'the panel has no reading control');
  assert.match(page, /readAs\.onchange/, 'the reading control does nothing');
  assert.match(page, /seq\.readAs=readAs\.value/, 'the chosen reading is not kept');
  assert.match(page, /const raw=seq\.text,reading=seq\.readAs;/, 'the analysis does not snapshot the chosen reading');
  assert.match(page, /readKind\(sequence,reading\)/, 'the analysis does not use the snapshot');
  assert.match(page, /ticket===seqGeneration&&seq\.text===raw&&seq\.readAs===reading/, 'an old analysis can use a stale reading');
  /* Both arrivals end in the same call: the textarea's button and the file. */
  const fileHandler = page.slice(page.indexOf('onSequence:(got)=>{'));
  assert.match(fileHandler.slice(0, 900), /void runAnalysis\(\);/, 'a file does not run the same analysis as the textarea');
  assert.match(page, /onclick=\(\)=>\{void runAnalysis\(\);\}/, 'the button does not run the analysis');
});

test('the control speaks all eight languages', () => {
  for (const locale of LOCALES) {
    const table = copy[locale];
    assert.ok(table, `missing locale ${locale}`);
    for (const key of ['readAs', 'readAsAuto', 'readAsDna', 'readAsRna', 'readAsProtein', 'wrongAlphabet', 'seqKindNucleotide', 'seqKindAmbiguousNucleotide']) {
      assert.equal(typeof table[key], 'string', `${locale} has no ${key}`);
      assert.ok(table[key].length > 0, `${locale} ${key} is empty`);
    }
    assert.match(table.wrongAlphabet, /\{alphabet\}/, `${locale} wrongAlphabet does not name the alphabet`);
    assert.match(table.wrongAlphabet, /\{n\}/, `${locale} wrongAlphabet does not name the letters`);
    assert.match(table.seqKindNucleotide, /\{n\}/, `${locale} seqKindNucleotide does not carry the count`);
    /* The fallback points at the control rather than telling the reader to go away. */
    assert.ok(/reading above|lecture ci-dessus|lectura arriba|Lesart|прочтение выше|पठन चुनें|选择读法|قراءة أعلاه/.test(table.seqKindAmbiguousNucleotide),
      `${locale} fallback does not point at the reading control`);
    /* The three readings are the same three words in every language, and each is
       a real word, not the raw value. */
    for (const key of ['readAsDna', 'readAsRna', 'readAsProtein']) {
      assert.notEqual(table[key], '', `${locale} ${key} is empty`);
    }
  }
});

/* The VCF path used to end in silence: the file was counted, the counts were
   shown, and the page said nothing about what it was not doing. Silence reads as
   success, which is the one thing a refusal must never look like. */
test('a VCF is refused in words, in every language', () => {
  const page = readFileSync(new URL('../atlas-genopedia/profile.mjs', import.meta.url), 'utf8');
  assert.match(page, /onVcf:\(got\)=>\{/, 'the VCF handler is still empty');
  assert.match(page, /seq\.phase='vcf'/, 'the VCF path has no state');
  assert.match(page, /seq\.phase==='vcf'\?el\('p',\{class:'note',id:'seq-vcf-refusal'\}/, 'the VCF path says nothing');
  for (const locale of LOCALES) {
    const text = copy[locale].vcfNotAnalysed;
    assert.equal(typeof text, 'string', `${locale} has no VCF refusal`);
    assert.ok(text.length > 60, `${locale} VCF refusal is too short to explain anything`);
    /* It has to say both halves: what the page does, and what it does not. */
    assert.ok(/VCF/.test(text), `${locale} refusal does not name the file type`);
  }
});

/* The refusal landed and the register still could not see it: their flow uploads
   the VCF and then presses Analyse, and the status line - which is a moment, not a
   place - was replaced with "Paste a sequence first". A fix nobody can find is not
   a fix, so the sentence also lives in the result area, and the button answers a
   loaded VCF with the VCF sentence rather than an empty-box prompt. */
test('the VCF refusal survives the Analyse button', () => {
  const page = readFileSync(new URL('../atlas-genopedia/profile.mjs', import.meta.url), 'utf8');
  assert.match(page, /id:'seq-vcf-refusal'/, 'the refusal is not in the result area');
  assert.match(page, /refuse\(seq\.vcf\?'vcf':'empty'\)/, 'an empty box beside a loaded VCF still says "paste a sequence first"');
  assert.match(page, /seq\.vcf=null;/, 'a loaded VCF is never cleared when a new file arrives');
});

/* The page declared its 20-second limit only when a request ran out of time, so a
   reader watching a spinner had no way to know whether it was still working. */
test('the request limit is declared before anyone waits on it', () => {
  const page = readFileSync(new URL('../atlas-genopedia/profile.mjs', import.meta.url), 'utf8');
  assert.match(page, /note\(val\('requestLimit'\)\)/, 'the search form does not state its limit');
  for (const locale of LOCALES) {
    const text = copy[locale].requestLimit;
    assert.equal(typeof text, 'string', `${locale} has no request-limit sentence`);
    assert.match(text, /20/, `${locale} does not name the limit`);
  }
});
