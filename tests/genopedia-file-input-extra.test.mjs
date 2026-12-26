import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFasta, parseVcf, readFileBytes, readSequenceFile, wireFileInput, LIMITS } from '../lib/genopedia/file-input.mjs';
const header='##fileformat=VCFv4.2\n#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO';
const row=(ref,alt,pos=1)=>['synthetic',pos,'.',ref,alt,'.','PASS','.'].join('\t');
test('reject a malformed #CHROM header instead of reading the rows as VCF',()=>{
 assert.equal(parseVcf('#CHROM\tX\n'+row('A','C')).reason,'vcf_bad_header');
});
test('reject mismatched number of fields, including absent genotype column',()=>{
 const s=header+'\tFORMAT\tsample-1\n'+row('A','C');
 assert.equal(parseVcf(s).reason,'vcf_bad');
});
test('reference-identical and duplicate sequence alternate alleles are rejected',()=>{
 assert.equal(parseVcf(header+'\n'+row('A','A')).reason,'vcf_bad_alt');
 assert.equal(parseVcf(header+'\n'+row('A','C,C')).reason,'vcf_bad_alt');
});
test('same-length multi-base substitution is not an insertion/deletion',()=>{
 const got=parseVcf(header+'\n'+row('AC','GT')+'\n'+row('A','AC',2));
 assert.equal(got.ok,true);assert.equal(got.mnv,1);assert.equal(got.indel,1);assert.equal(got.alleles,2);
});
test('lower-case literal bases are accepted without treating identical ALT as distinct',()=>{
 assert.equal(parseVcf(header+'\n'+row('a','c')).snv,1);
 assert.equal(parseVcf(header+'\n'+row('a','A')).reason,'vcf_bad_alt');
});
test('valid empty VCF and no alternate record report zero variants without fabricating a hit',()=>{
 const empty=parseVcf(header+'\n');assert.equal(empty.ok,true);assert.equal(empty.alleles,0);
 const ref=parseVcf(header+'\n'+row('A','.'));assert.equal(ref.ok,true);assert.equal(ref.alleles,0);assert.equal(ref.loci,0);assert.equal(ref.referenceOnlyLines,1);
 assert.equal(parseVcf(header+'\n'+row('A','.,C')).reason,'vcf_bad_alt');
});
test('standard FASTA semicolon comment does not become sequence content',()=>{
 assert.equal(parseFasta('>synthetic\n; comment\nACGT\n').sequence,'ACGT');
});
test('multi-line FASTA cannot bypass the per-record bound',()=>{
 const chunk='A'.repeat(110000);
 const r=parseFasta('>synthetic\n'+chunk+'\n'+chunk);
 assert.equal(r.ok,false);assert.equal(r.reason,'fasta_limit');
});
test('plain byte reader and direct text reader enforce size limits',async()=>{
 const bytes=new Uint8Array(LIMITS.textBytes+1).fill(65);
 assert.equal((await readFileBytes({bytes,name:'x.txt'})).reason,'too_large');
 assert.equal(readSequenceFile({name:'x.txt',text:'A'.repeat(LIMITS.textBytes+1)}).reason,'too_large');
});
test('a slow older file does not replace newer file or message',async()=>{
 let listener,release;
 const slow=new Promise(r=>release=r);
 const input={files:[{name:'old.fa',type:'text/plain',arrayBuffer:()=>slow}],addEventListener(_t,fn){listener=fn;}};
 const loaded=[],messages=[];
 wireFileInput({input,document:null,onSequence:g=>loaded.push(g.sequence),onMessage:m=>messages.push(m)});
 const first=listener();
 input.files=[{name:'new.fa',type:'text/plain',arrayBuffer:async()=>new TextEncoder().encode('>new\nCCCC').buffer}];
 await listener();
 release(new TextEncoder().encode('>old\nAAAA').buffer);
 await first;
 assert.deepEqual(loaded,['CCCC']);assert.equal(messages.length,1);
});
test('oversize file is refused before asking for arrayBuffer',async()=>{
 let listener,reads=0;const messages=[];
 const input={files:[{name:'large.fa',size:LIMITS.textBytes+1,arrayBuffer:async()=>{reads++;return new Uint8Array([65]).buffer;}}],addEventListener(_t,fn){listener=fn;}};
 wireFileInput({input,document:null,onMessage:m=>messages.push(m)});
 await listener();assert.equal(reads,0);assert.equal(messages.length,1);
});

test('VCF header requires a recognized fileformat version before metadata',()=>{
 assert.equal(parseVcf(header.split('\n')[1]+'\n'+row('A','C')).reason,'vcf_bad_header');
 assert.equal(parseVcf('##source=test\n'+header+'\n'+row('A','C')).reason,'vcf_bad_header');
});
test('a bare sequence shares the same per-record bound as FASTA',()=>{
 assert.equal(readSequenceFile({name:'too-long.txt',text:'A'.repeat(LIMITS.recordResidues+1)}).reason,'fasta_limit');
});
test('file parser rejects non-ASCII letters before uppercase substitutions',()=>{
 for(const bad of ['ß','ı','ſ','K']){
   const raw='ACDEFG'+bad+'HIKLM';
   assert.equal(parseFasta('>synthetic\n'+raw).reason,'fasta_bad');
   assert.equal(readSequenceFile({name:'synthetic.txt',text:raw}).reason,'fasta_bad');
 }
 assert.equal(parseFasta('>synthetic\nacdefg').sequence,'ACDEFG');
});
test('truncated FASTA last visible status includes truncation in all supported locales',async()=>{
 for(const lang of ['en','ar','fr','es','de','ru','hi','zh-hans']){
  let listener;const messages=[];const txt=Array.from({length:201},(_,i)=>'>rec'+i+'\nAAAA').join('\n');
  const input={files:[{name:'cap.fa',type:'text/plain',size:txt.length,arrayBuffer:async()=>new TextEncoder().encode(txt).buffer}],addEventListener(_t,fn){listener=fn;}};
  const {fileCopy}=await import('../lib/genopedia/file-input.mjs');
  wireFileInput({input,lang,onMessage:m=>messages.push(m)});await listener();
  assert.match(messages.at(-1),new RegExp(fileCopy(lang,'fastaBounded',{n:200}).replace(/[.*+?^$${}()|[\]\\]/g,'\\$&')));
 }
});
