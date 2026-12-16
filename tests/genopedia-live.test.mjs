import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandler, cleanQuery, readGenbank, createNcbiGate} from '../lib/service.mjs';
import {NcbiGate} from '../ops/ncbi-gate/worker.mjs';
import {copy,languages} from '../atlas-genopedia/locales.mjs';
const r=q=>new Request(`https://local.invalid/api/genopedia?${q}`);
const json=(data,headers)=>Response.json(data,{headers});
const h=[{primaryAccession:'P02144',entryType:'UniProtKB reviewed (Swiss-Prot)',organism:{taxonId:9606,scientificName:'Homo sapiens'},genes:[{geneName:{value:'MB'}}]}];
const record=`LOCUS       NM_005368                6 bp    mRNA\nVERSION     NM_005368.3\nFEATURES             Location/Qualifiers\n     CDS             1..6\n                     /protein_id="NP_005359.1"\n                     /translation="M"\nORIGIN\n        1 atgtaa\n//`;
const xref=(database,id,properties={})=>({database,id,properties:Object.entries(properties).map(([key,value])=>({key,value}))});
const ref=xref('RefSeq','NP_005359.1',{NucleotideSequenceId:'NM_005368.3'});
const maneref=xref('MANE-Select','ENST00000397326.7',{RefSeqNucleotideId:'NM_005368.3',RefSeqProteinId:'NP_005359.1'});
test('copy has all keys in the eight supported locales',()=>{
  assert.deepEqual(Object.keys(copy),Object.keys(languages));
  assert.equal(Object.keys(copy).length,8);
  for(const locale of Object.values(copy))assert.deepEqual(Object.keys(locale),Object.keys(copy.en));
});
test('query normalization and injection rejection',()=>{
  assert.equal(cleanQuery(' ＭＢ   name  '),'MB name');
  for(const q of ['', 'reviewed:true', 'mb" OR organism_id', '*', '<strong>text</strong>','a'.repeat(101)])assert.equal(cleanQuery(q),null);
});
test('invalid or duplicate query is rejected before upstream fetch',async()=>{
  const fn=createHandler({fetcher:()=>assert.fail('upstream touched')});
  for(const q of ['q=','q=MB&x=1','q=MB&q=MB','id=unreviewed','q=org%3A1'])assert.equal((await fn(r(q))).status,400);
});
test('human scope is gated before full record or downstream fetch',async()=>{
  const seen=[];
  const fn=createHandler({fetcher:(url)=>{seen.push(new URL(url));return json({results:[{...h[0],primaryAccession:'P12345',organism:{taxonId:10090}}]});}});
  const result=await fn(r('id=P12345'));assert.equal(result.status,404);
  assert.equal((await result.json()).status,'outOfScope');assert.equal(seen.length,1);assert.match(seen[0].searchParams.get('query'),/reviewed:true AND organism_id:9606/);
});
test('lookup includes secondary accessions and discards incorrectly scoped rows',async()=>{
  const fn=createHandler({fetcher:(url)=>{assert.match(new URL(url).searchParams.get('query'),/sec_acc:Q52H51/);return json({results:[...h,{...h[0],entryType:'UniProtKB unreviewed (TrEMBL)',primaryAccession:'P12345'}]});}});
  assert.deepEqual((await (await fn(r('q=q52h51'))).json()).candidates.map(x=>x.id),['P02144']);
});
test('coverage reads the live total and marks daily cache',async()=>{
  const fn=createHandler({fetcher:()=>json({}, {'X-Total-Results':'20429'})});
  const res=await fn(r('coverage=1'));assert.deepEqual(await res.json(),{status:'ok',human:20429,examples:1});assert.match(res.headers.get('Cache-Control'),/86400/);
});
test('concurrent case variants share one pending fetch; cache stores a normalized key',async()=>{
  const cache=new Map();let calls=0;
  const fn=createHandler({fetcher:async()=>{calls++;await new Promise(r=>setTimeout(r,15));return json({results:h});},cache:{async match(k){return cache.get(k.url)?.clone();},async put(k,v){cache.set(k.url,v);}}});
  const [one,two]=await Promise.all([fn(r('q=MB')),fn(r('q=mb'))]);assert.equal(one.status,200);assert.equal(two.status,200);
  const three=await fn(r('q=%20Mb%20'));assert.equal(three.status,200);assert.equal(calls,1);
});
test('GenBank parsing is constrained to the single annotated CDS and does not expose RNA bases',()=>{
  assert.deepEqual(readGenbank(record),{id:'NM_005368.3',length:6,start:1,end:6,protein:'NP_005359.1',translation:'M'});
  for(const bad of [record.replace('1..6','join(1..3,4..6)'),record.replace('1..6','1..9'),record.replace('NP_','XP_')])assert.equal(readGenbank(bad),null);
});
function profileFixture(refs,overrides={}){
  return createHandler({fetcher:(url)=>{
    const u=new URL(url);
    if(u.hostname==='rest.uniprot.org')return u.pathname.endsWith('/search')?json({results:h}):json({...h[0],sequence:{value:'M',length:1,molWeight:149},uniProtKBCrossReferences:refs});
    if(u.hostname==='alphafold.ebi.ac.uk')return json([]);
    if(u.hostname==='eutils.ncbi.nlm.nih.gov')return overrides.efetch?.()??new Response(record);
    assert.fail('unexpected upstream '+u.hostname);
  }});
}
test('RefSeq disagreement stays unverified without exposing coordinates',async()=>{
  const fn=profileFixture([ref,xref('MANE-Select','ENST00000397326.7',{RefSeqNucleotideId:'NM_005368.3',RefSeqProteinId:'NP_005351.1'})],{efetch:()=>assert.fail('disagreeing identifiers should stop NCBI fetch')});
  const result=await (await fn(r('id=P02144'))).json();
  assert.equal(result.rna.status,'unverified');assert.equal('start' in result.rna,false);assert.equal(result.experimental.status,'noCrossRef');assert.equal(result.predicted.status,'missing');
});
test('dated RefSeq agreement shows the transcript/CDS bounds and link, not RNA text',async()=>{
  const fn=profileFixture([ref,maneref]);const result=await (await fn(r('id=P02144'))).json();
  assert.equal(result.rna.status,'ok');assert.equal(result.rna.ensembl,'ENST00000397326.7');assert.equal(result.rna.start,1);assert.equal('translation' in result.rna,false);
});
test('durable gate blocks rapid EFetch starts and carries a cooldown',async()=>{
  const map=new Map();const obj=new NcbiGate({storage:{transaction:f=>f({get:k=>map.get(k),put:(k,v)=>map.set(k,v)})}});
  const gate=createNcbiGate({getByName:()=>({fetch:(url,init)=>obj.fetch(new Request(url,init))})});
  await gate('admit');await assert.rejects(gate('admit'),{message:'limited'});
  await gate('cooldown',120);assert.ok(map.get('next')-Date.now()>110000);
  await assert.rejects(createNcbiGate(null)('admit'),{message:'unavailable'});
});
test('NCBI 429 is a panel limit, not an absent record, and is not cached',async()=>{
  const fn=profileFixture([ref],{efetch:()=>new Response(null,{status:429,headers:{'Retry-After':'45'}})});
  const res=await fn(r('id=P02144'));assert.equal(res.headers.get('Cache-Control'),'no-store');const result=await res.json();assert.equal(result.rna.status,'limited');assert.equal(result.rna.retryAfter,45);
});
test('UniProt 429 carries Retry-After and opens a circuit without retrying',async()=>{
  let n=0;const fn=createHandler({fetcher:()=>{n++;return new Response(null,{status:429,headers:{'Retry-After':'42'}});}});
  let res=await fn(r('q=MB'));assert.equal(res.status,429);assert.equal(res.headers.get('Retry-After'),'42');assert.equal(res.headers.get('Cache-Control'),'no-store');
  res=await fn(r('q=FTL'));assert.equal(res.status,429);assert.equal(n,1);
});
