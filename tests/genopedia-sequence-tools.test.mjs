import test from 'node:test';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {fastqQuality,fastaQuality,parseBlastTsv,parseEbiJson,parseNcbiXml,readBoundedFile,referenceLinks,providerLinks,MAX_BYTES} from '../atlas-genopedia/sequence-tools.mjs';
const fq='@synthetic\nACGTN\n+\n!5I?I\n';
test('FASTQ computes Phred+33 and GC of known bases only',()=>{
 const r=fastqQuality(fq);assert.equal(r.reads,1);assert.equal(r.total,5);assert.equal(r.known,4);assert.equal(r.ambiguous,1);assert.equal(r.gcPercent,50);assert.equal(r.meanPhred,26);assert.equal(r.q20Percent,80);assert.equal(r.q30Percent,60);
});
test('rejects malformed FASTQ, quality mismatch, wrong alphabet and wrapped file',()=>{
 for(const v of ['@x\nACGT\n+\nIII','@x\nACUT\n+\nIIII','@x\nACGT\n+other\nIIII','@x\nAC\nGT\n+\nIIII','@x\nACGT\n+\nI I!'])assert.throws(()=>fastqQuality(v));
});
test('FASTA quality separates records, supports IUPAC and rejects mixed type',()=>{
 const r=fastaQuality('>x\nACGTNN\n>y\nGC\n','DNA');assert.equal(r.records,2);assert.equal(r.totalResidues,8);assert.equal(r.known,6);assert.equal(r.ambiguous,2);assert.equal(r.gcPercent,66.7);assert.equal(r.minLength,2);assert.equal(r.maxLength,6);
 assert.throws(()=>fastaQuality('>x\nACGU','DNA'));assert.throws(()=>fastaQuality('ACGU\n>x\nACGU','RNA'));assert.throws(()=>fastaQuality('>x\n>y\nACGU','RNA'));
 assert.equal(fastaQuality('>x\nMVKX','protein').ambiguous,1);
});
test('BLAST standard tabular reports percent identity, coordinates and unknown coverage',()=>{
 const r=parseBlastTsv('q\tP69905\t80\t50\t10\t0\t1\t50\t6\t55\t1e-9\t33.1');assert.equal(r.rows[0].identityPercent,80);assert.equal(r.rows[0].queryCoveragePercent,null);
 assert.throws(()=>parseBlastTsv('q\tP69905\t120\t50\t10\t0\t1\t50\t6\t55\t1e-9\t33.1'));
 assert.throws(()=>parseBlastTsv('q\tP69905\t80\t50\t10\t0\t1\t150\t6\t55\t1e-9\t33.1'));
 assert.throws(()=>parseBlastTsv('q\tP69905\t80\t50\t10\t0\t1\t50\t6\t55\t1e-9\t33.1\nr\tP68871\t80\t50\t10\t0\t1\t50\t6\t55\t1e-9\t33.1'));
});
const ebi={query_len:100,hits:[{hit_acc:'P69905',hit_desc:'public synthetic alignment',hit_hsps:[{hsp_align_len:50,hsp_query_from:1,hsp_query_to:50,hsp_hit_from:10,hsp_hit_to:59,hsp_identity:80,hsp_expect:1e-5,hsp_bit_score:55}]}]};
test('EBI percent not divided again, validated coverage, no-hit explicit',()=>{
 const r=parseEbiJson(JSON.stringify(ebi));assert.equal(r.rows[0].identityPercent,80);assert.equal(r.rows[0].queryCoveragePercent,50);
 assert.deepEqual(parseEbiJson(JSON.stringify({query_len:100,hits:[]})).rows,[]);
 const bad=structuredClone(ebi);bad.hits[0].hit_hsps[0].hsp_identity=110;assert.throws(()=>parseEbiJson(JSON.stringify(bad)));
 assert.throws(()=>parseEbiJson(JSON.stringify({hits:[]})));
});
test('NCBI XML count is not a percentage even if <=100 (selector stub); DTD rejected before parsing',()=>{
 let calls=0;
 const tagMap=(data)=>({querySelector:k=>Object.hasOwn(data,k)?{textContent:data[k]}:null});
 const h=tagMap({'Hsp_identity':'40','Hsp_align-len':'50','Hsp_query-from':'1','Hsp_query-to':'50','Hsp_hit-from':'1','Hsp_hit-to':'50','Hsp_evalue':'1e-8','Hsp_bit-score':'50'});
 const hit={...tagMap({Hit_accession:'P68871',Hit_def:'Synthetic'}),querySelectorAll:k=>k==='Hsp'?[h]:[]};
 const iteration={...tagMap({'Iteration_query-len':'100'}),querySelectorAll:k=>k==='Hit'?[hit]:[]};
 class Parser{parseFromString(){calls++;return {documentElement:{tagName:'BlastOutput'},querySelector:()=>null,querySelectorAll:k=>k==='Iteration'?[iteration]:[]};}}
 const out=parseNcbiXml('<BlastOutput/>',Parser);assert.equal(out.rows[0].identityPercent,80);assert.equal(out.rows[0].queryCoveragePercent,50);
 assert.throws(()=>parseNcbiXml('<!DOCTYPE x [<!ENTITY x "test">]><BlastOutput/>',Parser));assert.equal(calls,1);
});
test('bounded file reader validates gzip magic and uncompressed bounds',async()=>{
 const b=gzipSync(fq);const file=new Blob([b]);assert.equal(await readBoundedFile(file),fq);
 await assert.rejects(readBoundedFile(new Blob(['A'.repeat(MAX_BYTES+1)])));
 await assert.rejects(readBoundedFile(new Blob([gzipSync('A'.repeat(MAX_BYTES+1))])));
 await assert.rejects(readBoundedFile(new Blob([Uint8Array.from([255,255])])));
});
test('related references and provider links never embed user sequences',()=>{
 assert.equal(referenceLinks('P69905').length,4);assert.equal(referenceLinks('P69905?private=secret').length,0);assert.ok(providerLinks.every(([,u])=>new URL(u).protocol==='https:'));
});
test('very small nonzero E-values retain the original lexeme rather than display as literal zero',()=>{
 const v=parseBlastTsv('q\tP69905\t80\t50\t10\t0\t1\t50\t6\t55\t1e-500\t33.1');assert.equal(v.rows[0].evalueText,'1e-500');assert.equal(v.rows[0].evalue,null);
 const json=JSON.stringify(ebi).replace('0.00001','1e-500');assert.ok(json.includes('1e-500'));
 assert.equal(parseEbiJson(json).rows[0].evalueText,'1e-500');
});
