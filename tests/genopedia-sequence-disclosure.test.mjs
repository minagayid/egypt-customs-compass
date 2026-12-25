import test from 'node:test';
import assert from 'node:assert/strict';
import {copy} from '../atlas-genopedia/locales.mjs';
import {detectKind, proteinProperties, analyseSequence} from '../atlas-genopedia/sequence.mjs';

/* Three numbers that used to describe something other than what sat next to them:
   a peptide length over a mass computed from fewer residues, a DNA label over a
   sequence that contained uracil, and a protein label over degenerate nucleotide
   codes. Each one now says what it actually did. */

test('degenerate nucleotide codes are not called a protein', () => {
  const kind = detectKind('ACGTNRYKMSWBDHV');
  assert.equal(kind.kind, 'ambiguousNucleotide');
  assert.ok(kind.codes.includes('R') && kind.codes.includes('Y'), 'the codes are named');
  assert.equal(kind.length, 15);
  /* A real peptide is still a peptide, and a real protein still is one. */
  assert.equal(detectKind('MKKAA').kind, 'protein');
  assert.equal(detectKind('MVHLTPEEKSAVTALWGKVNVDEVGGEALGRLLVVYPWTQRFFESFGDLSTPDAVMGNPKVKAHGKKVLGAFSDGLAHLDNLKGTFATLSELHCDKLHVDPENFRLLGNVLVCVLAHHFGKEFTPPVQAAYQKVVAGVANALAHKYH').kind, 'protein');
  /* Plain DNA and RNA are untouched by the new rule. */
  assert.equal(detectKind('ACGTACGTACGTACGTACGT').kind, 'dna');
  assert.equal(detectKind('ACGUACGUACGUACGUACGU').kind, 'rna');
});

test('an ambiguous nucleotide input computes nothing', () => {
  const result = analyseSequence({sequence: 'ACGTNRYKMSWBDHV', kind: 'ambiguousNucleotide', ref: {index: null}});
  assert.equal(result.props, null);
  assert.equal(result.match, null);
  assert.deepEqual(result.frames, []);
});

test('the properties say how many residues they cover', () => {
  const props = proteinProperties('MKKXUOAAAAAAAAAAAAAAAA');
  assert.equal(props.total, 22);
  assert.equal(props.covered, 19, 'X, U and O have no residue values');
  assert.ok(props.mass > 0);
  const clean = proteinProperties('MKKAAAAAAAAAAAAAAAAAAA');
  assert.equal(clean.covered, clean.total);
});

test('the disclosure sentences exist in every locale', () => {
  const keys = ['seqKindAmbiguousNucleotide', 'propsPartial', 'mixedNote', 'seqKindInvalid'];
  for (const locale of ['en', 'ar', 'fr', 'es', 'de', 'ru', 'hi', 'zh-hans']) {
    const table = copy[locale];
    for (const key of keys) {
      assert.equal(typeof table[key], 'string', `${locale} has no ${key}`);
      assert.ok(table[key].length > 0, `${locale} ${key} is empty`);
    }
    assert.match(table.seqKindAmbiguousNucleotide, /\{codes\}/, `${locale} does not name the codes`);
    assert.match(table.propsPartial, /\{n\}/, `${locale} has no covered count`);
    assert.match(table.propsPartial, /\{total\}/, `${locale} has no total`);
    /* The old sentence agreed a plural with a number that can be one. */
    assert.ok(!/^\{n\} (characters|caractères|caracteres|Zeichen|символов|अक्षर|个字符)/.test(table.seqKindInvalid), `${locale} still opens with a plural`);
  }
});

/* Arabic agrees the noun with the number: three to ten take a plural, eleven and
   up a singular accusative. A count can be either, so these labels state the count
   instead of agreeing with it - the same shape as the twelve-base sentence. A
   label that puts a number straight in front of an agreeing noun fails here. */
test('the Arabic counts do not agree with a number that varies', () => {
  const table = copy.ar;
  const agreeing = /\{n\}\s+\S*ً/;
  for (const key of ['seqKindProtein', 'seqKindDna', 'seqKindRna', 'seqOrfLine']) {
    assert.ok(!agreeing.test(table[key]), `${key} still agrees: ${table[key]}`);
    assert.match(table[key], /\{n\}/, `${key} lost its count`);
  }
  assert.ok(!/^\{n\}/.test(table.seqMoreHits), 'seqMoreHits still opens with the number');
  assert.match(table.seqMoreHits, /\{n\}/);
  for (const key of ['seqKindProtein', 'seqKindDna', 'seqKindRna']) {
    assert.match(table[key], /عدد/, `${key} does not name the count neutrally`);
  }
});

/* A confident wrong answer is worse than an ambiguous one: ambiguous asks the
   reader and costs one tap, protein computes a mass from the wrong alphabet and
   looks exactly as sure as a right answer. These are the two the measurement found
   reading as something they are not. */
test('primer-shaped input is ambiguous, and undetermined bases are not RNA', () => {
  assert.equal(detectKind('GCNTTYGGNAAYACN').kind, 'ambiguousNucleotide');
  assert.equal(detectKind('ATHGGNCCNTTY').kind, 'ambiguousNucleotide');
  assert.equal(detectKind('ACGTNRYKMSWBDHV').kind, 'ambiguousNucleotide');
  assert.equal(detectKind('ACGTACGTNNNNACGTACGT').kind, 'dna');
  assert.equal(detectKind('N'.repeat(20)).kind, 'nucleotide');
  assert.equal(detectKind('ACGUACGUACGUACGUACGU').kind, 'rna');
  assert.equal(detectKind('MKKAA').kind, 'protein');
  assert.equal(detectKind('ACTH').kind, 'protein');
});
