import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {cleanSequence,readKind,detectKind,proteinProperties,analyseSequence,looksLikeText} from '../atlas-genopedia/sequence.mjs';
const source=readFileSync(new URL('../atlas-genopedia/profile.mjs',import.meta.url),'utf8');
function fn(name){
 const start=source.indexOf('function '+name+'(');assert.ok(start>=0);
 const first=source.lastIndexOf('\n',start)+1;
 const end=source.indexOf('\n}',start);assert.ok(end>start);
 return source.slice(first,end+2);
}
test('ambiguous IUPAC and all-N never silently become protein or ordinary DNA',()=>{
 for(const value of ['NNNNNNNNNNNNNNNNNNNN','RYSWK','ACGTRYSWKMBDHVN','ACGACGACGACGACGACGACG']){
  assert.equal(detectKind(value).kind,'ambiguousNucleotide',value);
 }
});
test('mixed T/U is refused before any translation or search',()=>{
 assert.equal(detectKind('ACGTU'.repeat(5)).kind,'mixedAlphabet');
 assert.equal(readKind('ACGTU'.repeat(5),'dna').kind,'wrongAlphabet');
 assert.equal(readKind('ACGTU'.repeat(5),'rna').kind,'wrongAlphabet');
});
test('chosen nucleotide alphabet with unresolved bases does not compute frames',()=>{
 for(const [kind,seq] of [['dna','ACGTN'.repeat(5)],['rna','ACGUN'.repeat(5)]]){
  assert.equal(readKind(seq,kind).kind,'ambiguousBases');
  assert.equal(analyseSequence({sequence:seq,kind,ref:{}}).skipped,'unresolved-alphabet');
 }
});
test('unsupported residues never produce exact full-length properties',()=>{
 for(const sequence of ['MKKXUOAA','XBZ','ACD!E']){
  const p=proteinProperties(sequence);
  assert.equal(p.total,sequence.length);assert.ok(p.covered<p.total);
  for(const prop of ['mass','pI','gravy','aromaticity'])assert.equal(p[prop],null,sequence+' '+prop);
 }
 assert.ok(Number.isFinite(proteinProperties('ACDEFG').mass));
});
test('unsupported selected protein has no lookup result and no fake miss',()=>{
 const r=analyseSequence({sequence:'MKKXUOAA',kind:'protein',ref:{}});
 assert.equal(r.match,null);assert.equal(r.skipped,'unsupported-residues');assert.equal(r.props.mass,null);
});
test('invalid Unicode is counted, and pasted multi-record input is not concatenated',()=>{
 assert.deepEqual(cleanSequence('ACßT'),{sequence:'ACT',dropped:1});
 const x=cleanSequence('>a\nACGT\n>b\nACGT');
 assert.equal(x.multiple,true);assert.equal(x.sequence,'');
});
test('one FASTA record may contain standard semicolon comments without treating prose as residues',()=>{
 assert.deepEqual(cleanSequence('>a\n; comment\nACGT\nACGT'),{sequence:'ACGTACGT',dropped:0});
});
test('ambiguous and malformed long sequence input stays in the local panel',()=>{
 const guess=runInNewContext(fn('sequenceGuess')+';sequenceGuess',{cleanSequence,detectKind});
 for(const raw of ['ACGTRYSWKMBDHVN'.repeat(2),'ACGTU'.repeat(5),'ACGT'.repeat(6)+'!','>a\nACGT\n>b\nTGCA']){
  assert.ok(guess(raw),raw);
 }
});
function analysisHarness(raw,readAs='auto',loader=async()=>{}){
 const seq={text:raw,readAs,phase:'idle',result:null,ref:{},meta:null};
 const ctx={seq,seqGeneration:0,document:{getElementById:()=>null},cleanSequence,looksLikeText,readKind,analyseSequence,proteinProperties,
   loadReference:async()=>{ctx.calls++;return loader();},calls:0,render(){}};
 runInNewContext(fn('runAnalysis'),ctx);
 return ctx;
}
test('invalid punctuation, mixed alphabet and explicit unresolved bases do not fetch reference',async()=>{
 for(const [s,k] of [['ACGT'.repeat(6)+'!', 'dna'],['ACGTU'.repeat(5),'auto'],['ACGTN'.repeat(5),'dna'],['>a\nACGTACGTACGTACGTACGT\n>b\nACGT','dna']]){
  const h=analysisHarness(s,k);await h.runAnalysis();assert.equal(h.calls,0,s);assert.equal(h.seq.result,null);
 }
});
test('partial protein reports coverage without reference fetch',async()=>{
 const h=analysisHarness('MKKXUOAA','protein');await h.runAnalysis();
 assert.equal(h.calls,0);assert.equal(h.seq.phase,'done');assert.equal(h.seq.result.props.mass,null);
});
test('late sequence reference fetch cannot repopulate a cleared result',async()=>{
 let resolve;const h=analysisHarness('ACDEFGHIKLMNPQRSTVWY','protein',()=>new Promise(r=>resolve=r));
 const pending=h.runAnalysis();
 h.seqGeneration++;h.seq.text='';h.seq.result=null;h.seq.phase='idle';
 resolve();await pending;
 assert.equal(h.seq.result,null);assert.equal(h.seq.phase,'idle');
});
test('explicit ambiguous protein letter J stays unsupported, not silently stripped',()=>{
 const r=proteinProperties('ACDJEF');assert.equal(r.covered,5);assert.equal(r.total,6);assert.equal(r.mass,null);
 assert.equal(readKind('ACDJEF','protein').kind,'protein');
});
test('oversize or malformed header refuses local reference fetch',async()=>{
 for(const raw of ['ACGT'.repeat(50001),'>\nACGT'.repeat(6)]){
  const h=analysisHarness(raw,'dna');await h.runAnalysis();assert.equal(h.calls,0);assert.equal(h.seq.result,null);
 }
});
test('all locales explicitly withhold full molecular totals and no longer say U was converted',async()=>{
 const {copy}=await import('../atlas-genopedia/locales.mjs');
 for(const [locale,v] of Object.entries(copy)){
  for(const key of ['seqMoleculeUncertain','seqAmbiguousBases','mixedNote','propsPartial','seqAnalysisNotRun','seqMultiplePasted','seqTooLarge','seqAssumed','seqKindInvalid'])assert.ok(v[key],locale+':'+key);
  assert.match(v.propsPartial,/\{n\}/);assert.match(v.propsPartial,/\{total\}/);
  assert.match(v.seqAmbiguousBases,/\{codes\}/);
 }
 assert.match(copy.en.propsPartial,/withheld/);
 assert.match(copy.en.mixedNote,/No conversion/);
 assert.match(copy.ar.mixedNote,/لم يتم التحويل/);
});

test('obvious short sequence-like input stays local instead of being implicitly sent to a provider',()=>{
 const guess=runInNewContext(fn('sequenceGuess')+';sequenceGuess',{cleanSequence,detectKind});
 for(const s of ['ACGTACGT','acguacguacgu','ACGT ACGT ACGT','NNNNACGTACGT','ACGTACGTACGTACGTACG','ACGTUACG']){
  assert.equal(guess(s),'localSequence',s);
 }
});
test('ordinary identifiers and short names still use the name route',()=>{
 const guess=runInNewContext(fn('sequenceGuess')+';sequenceGuess',{cleanSequence,detectKind});
 for(const s of ['CAT','TP53','P12345','insulin','collagen type I'])assert.equal(guess(s),null,s);
});
