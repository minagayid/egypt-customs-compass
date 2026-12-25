import test from 'node:test';
import assert from 'node:assert/strict';
import {copy} from '../atlas-genopedia/locales.mjs';
import {cleanSequence, detectKind, translate, reverseComplement, readingFrames, proteinProperties, buildIndex, findPeptide, analyseSequence, looksLikeText} from '../atlas-genopedia/sequence.mjs';

const HBB='MVHLTPEEKSAVTALWGKVNVDEVGGEALGRLLVVYPWTQRFFESFGDLSTPDAVMGNPKVKAHGKKVLGAFSDGLAHLDNLKGTFATLSELHCDKLHVDPENFRLLGNVLVCVLAHHFGKEFTPPVQAAYQKVVAGVANALAHKYH';
const CDS='ATGGTGCATCTGACTCCTGAGGAGAAGTCTGCCGTTACTGCCCTGTGGGGCAAGGTGAACGTGGATGAAGTTGGTGGTGAGGCCCTGGGCAGGCTGCTGGTGGTCTACCCTTGGACCCAGAGGTTCTTTGAGTCCTTTGGGGATCTGTCCACTCCTGATGCTGTTATGGGCAACCCTAAGGTGAAGGCTCATGGCAAGAAAGTGCTCGGTGCCTTTAGTGATGGCCTGGCTCACCTGGACAACCTCAAGGGCACCTTTGCCACACTGAGTGAGCTGCACTGTGACAAGCTGCACGTGGATCCTGAGAACTTCAGGCTCCTGGGCAACGTGCTGGTCTGTGTGCTGGCCCATCATTTTGGCAAAGAATTCACCCCACCAGTGCAGGCTGCCTATCAGAAAGTGGTGGCTGGTGTGGCTAATGCCCTGGCCCACAAGTATCACTAA';

test('the pasted text is cleaned, and what was dropped is counted rather than hidden',()=>{
  const cleaned=cleanSequence('>NM_000518.5 Homo sapiens hemoglobin subunit beta\n1 atggtgcat ctgact\n  2 cctgag\n');
  assert.equal(cleaned.sequence,'ATGGTGCATCTGACTCCTGAG');
  assert.equal(cleaned.dropped,2);
  assert.deepEqual(cleanSequence(''),{sequence:'',dropped:0});
});

test('DNA, RNA and protein are told apart, and a guess says that it is a guess',()=>{
  assert.deepEqual(detectKind(CDS),{kind:'dna',assumed:true});
  assert.equal(detectKind(CDS.replace(/T/g,'U')).kind,'rna');
  assert.equal(detectKind(HBB).kind,'protein');
  /* A string of nothing but A, C, G and T is a nucleotide sequence by
     construction: too short is its own refusal, not "ambiguous". */
  assert.deepEqual(detectKind('ACGT'),{kind:'short',alphabet:'nucleotide',length:4,minimum:20});
  assert.equal(detectKind('ACGTACGTACGT').kind,'short');
  assert.equal(detectKind('ACGTACGTACGTACGTACGT').kind,'dna');
  assert.equal(detectKind('hello world 123').kind,'invalid');
  assert.equal(detectKind('').kind,'empty');
});

test('translation uses the standard code and the reverse complement is the reverse complement',()=>{
  assert.equal(translate('ATGGTGCAT'),'MVH');
  assert.equal(translate('ATGGTGTGA'),'MV*');
  assert.equal(translate(CDS.slice(0,9).replace(/T/g,'U')),'MVH');
  assert.equal(reverseComplement('ATGC'),'GCAT');
});

test('all six frames are read, and the coding frame is found with its nucleotide range',()=>{
  const frames=readingFrames(CDS,{minAA:10});
  const coding=frames.find(f=>f.frame==='+1'&&f.startsWithMet&&f.peptide.length===147);
  assert.ok(coding);
  assert.equal(coding.ntStart,1);
  assert.equal(coding.ntEnd,441);
  assert.equal(coding.endsAtStop,true);
  assert.equal(frames.filter(f=>f.frame.startsWith('-')).length>0,true);
  assert.equal(frames.every(f=>f.peptide.length>=10),true);
});

test('properties follow from the letters, and HBB reproduces the record mass',()=>{
  const p=proteinProperties(HBB);
  assert.equal(p.length,147);
  assert.equal(Math.round(p.mass),15998);
  assert.ok(Math.abs(p.pI-7.3)<0.2,p.pI);
  assert.ok(Math.abs(p.gravy-0.014)<0.01,p.gravy);
  assert.ok(Math.abs(p.aromaticity-0.088)<0.01,p.aromaticity);
  assert.equal(proteinProperties(''),null);
});

test('an exact substring is found with its accession and residue range, and nothing crosses a boundary',()=>{
  const index=buildIndex(`P68871\t${HBB}\nP02144\t${HBB}\nQ00000\tACDEFGHIKLMNPQRSTVWY\n`);
  const hit=findPeptide(index,HBB.slice(1,51));
  assert.equal(hit.count,2);
  assert.deepEqual(hit.hits.map(h=>[h.accession,h.start,h.end]),[['P68871',2,51],['P02144',2,51]]);
  assert.equal(findPeptide(index,'WWWWWWWWWWWW').count,0);
  assert.equal(findPeptide(index,'MVHL').tooShort,true);
  const boundary=buildIndex('P00001\tAAAAAA\nP00002\tAAAAAA\n');
  assert.equal(findPeptide(boundary,'AAAAAAAAAAAA').count,0);
});

test('a nucleotide input is translated and its open reading frames are searched',()=>{
  const index=buildIndex(`P68871\t${HBB}\n`);
  const result=analyseSequence({sequence:CDS,kind:'dna',ref:{index}});
  assert.equal(result.kind,'dna');
  assert.equal(result.length,444);
  assert.equal(result.searches.length,1);
  assert.equal(result.searches[0].frame,'+1');
  assert.equal(result.searches[0].match.hits[0].accession,'P68871');
  assert.deepEqual([result.searches[0].match.hits[0].start,result.searches[0].match.hits[0].end],[1,147]);
});

test('a protein input reports properties and the exact match, and a miss reports nothing else',()=>{
  const index=buildIndex(`P68871\t${HBB}\n`);
  const hit=analyseSequence({sequence:HBB,kind:'protein',ref:{index}});
  assert.equal(hit.match.hits[0].accession,'P68871');
  assert.equal(Math.round(hit.props.mass),15998);
  const miss=analyseSequence({sequence:'WWWWWWWWWWWWWWWWWWWW',kind:'protein',ref:{index}});
  assert.equal(miss.match.count,0);
  assert.equal(miss.props.length,20);
});

test('prose is refused as text, while a short peptide and a spaced sequence still work',()=>{
  assert.equal(looksLikeText('zzzz nonsense qqq lorem ipsum'),true);
  assert.equal(looksLikeText('this is not a sequence at all'),true);
  assert.equal(looksLikeText('MKV'),false);
  assert.equal(looksLikeText('MVHLTPEEKS AVTALWGKVN VDEVGGEALG KVLGAFSDGL'),false);
  assert.equal(looksLikeText('ATGGTGCATCTGACTCCTGAGGAGAAGT'),false);
});

/* The two refusals are two sentences now: one says how short the input is and what
   it needs, the other says the letters are not a sequence at all. The old single
   sentence passed both cases, which is why it described neither. */
test('too short and unreadable are separate sentences in every locale', () => {
  for (const [lang, table] of Object.entries(copy)) {
    assert.match(table.seqKindShort, /\{n\}/, `${lang}.seqKindShort has no count`);
    assert.match(table.seqKindShort, /\{min\}/, `${lang}.seqKindShort has no minimum`);
    assert.notEqual(table.seqKindShort, table.seqKindInvalid, `${lang} uses one sentence for both`);
  }
  assert.equal(copy.en.seqKindShort.replace('{n}', '12').replace('{min}', '20'), 'This is 12 bases. Analysis needs at least 20.');
  /* Arabic agrees the noun with the number: 3 to 10 take a plural, 11 and up a
     singular. A short sequence can be either, so this sentence names the count
     instead of agreeing with it. */
  assert.equal(copy.ar.seqKindShort.replace('{n}', '12').replace('{min}', '20'), 'عدد القواعد: 12. التحليل محتاج 20 على الأقل.');
  assert.equal(copy.ar.seqKindShort.replace('{n}', '3').replace('{min}', '20'), 'عدد القواعد: 3. التحليل محتاج 20 على الأقل.');
});
