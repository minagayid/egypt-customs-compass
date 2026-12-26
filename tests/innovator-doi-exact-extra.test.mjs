import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {normalizeDoi,doiLookupParams,searchPapers} from '../functions/_lib/innovator-papers.mjs';
import {onRequestPost,onRequest} from '../functions/api/innovator/papers.js';
const DOI='10.1000/synthetic';
const json=(v,status=200)=>Response.json(v,{status});
const cross=(doi=DOI,date=[2024,6,5],extra={})=>json({status:'ok',message:{DOI:doi,title:['Synthetic public engineering paper'],type:'journal-article',issued:{'date-parts':[date]},abstract:'Fictional benchmark text '.repeat(8),...extra}});
const dc=(doi=DOI,year=2024,issued='2024-06-05',extra={})=>json({data:{id:doi,type:'dois',attributes:{doi,titles:[{title:'Synthetic public engineering paper'}],types:{resourceTypeGeneral:'JournalArticle'},publicationYear:year,dates:issued?[{dateType:'Issued',date:issued}]:[],descriptions:[{descriptionType:'Abstract',description:'Fictional metadata '.repeat(8)}],...extra}}});
const miss=()=>json({},404);
const run=(cr,datacite,from='',to='')=>searchPapers(doiLookupParams({query:DOI,from,to}),async url=>new URL(url).hostname==='api.crossref.org'?cr():datacite(),{patents:{status:'skipped',reason:'doi_lookup',rows:[]}});
test('DataCite exact endpoint forwards the actual JSON:API attributes and DOI',async()=>{
 const r=await run(miss,dc);
 assert.equal(r.rows.length,1);
 assert.equal(r.rows[0].source,'DataCite');
 assert.equal(r.rows[0].doi,DOI);
 assert.equal(r.rows[0].date,'2024-06-05');
 assert.equal(r.notFound,false);
 assert.equal(r.patents.status,'skipped');
});
test('both valid exact records merge their source identity and dates',async()=>{
 const r=await run(cross,dc);
 assert.equal(r.rows.length,1);
 assert.equal(r.duplicates,1);
 assert.deepEqual(r.rows[0].sources,['Crossref','DataCite']);
 assert.deepEqual(r.rows[0].dateSources,['Crossref','DataCite']);
});
test('direct DOI is identity-bound, returned different DOI cannot be shown',async()=>{
 const r=await run(()=>cross('10.1000/other'),()=>dc('10.1000/other'));
 assert.equal(r.rows.length,0);
 assert.equal(r.notFound,false);
 assert.equal(r.registersIncomplete,true);
 assert.ok(r.sources.every(s=>s.reason==='identity_mismatch'));
});
test('malformed 200 is not a definitive registry miss',async()=>{
 const r=await run(()=>json({status:'ok'}),()=>json({data:{}}));
 assert.equal(r.notFound,false);assert.equal(r.registersIncomplete,true);
 assert.ok(r.sources.every(s=>s.reason==='invalid_response'));
});
test('404 + 503 is incomplete, both 404 is absent, both 429 not absent',async()=>{
 const a=await run(miss,()=>json({},503));assert.equal(a.notFound,false);assert.equal(a.registersIncomplete,true);assert.equal(a.registersAnswered,1);
 const b=await run(miss,miss);assert.equal(b.notFound,true);assert.equal(b.registers,true);assert.equal(b.registersAnswered,2);
 const c=await run(()=>json({},429),()=>json({},429));assert.equal(c.notFound,false);assert.equal(c.registersAnswered,0);
});
test('exact lookup honors source-specific dates and only proven windows',async()=>{
 const a=await run(()=>cross(DOI,[2024]),miss,'','2024-06-01');
 assert.equal(a.rows[0].rangeStatus,'unverified');assert.equal(a.outsideRange,false);assert.equal(a.unverifiedRangeRows.length,1);
 const b=await run(cross,dc,'','2024-06-01');assert.equal(b.rows[0].rangeStatus,'outside');assert.equal(b.outsideRange,true);
 const c=await run(cross,dc,'2024','2024');assert.equal(c.rows[0].rangeStatus,'within');
});
test('conflicting publication dates never certify cutoff',async()=>{
 const r=await run(()=>cross(DOI,[2024,6,5]),()=>dc(DOI,2023,'2023-01-02'),'','2024');
 assert.equal(r.rows[0].dateStatus,'conflicting');assert.equal(r.rows[0].date,'');assert.equal(r.rows[0].rangeStatus,'unverified');
 assert.equal(r.rows[0].dateEvidence.length,2);
});
test('unknown date stays unknown with cutoff, not silently eligible',async()=>{
 const r=await run(()=>cross(DOI,[]),miss,'','2024');
 assert.equal(r.rows[0].rangeStatus,'unverified');assert.equal(r.unverifiedRangeRows.length,1);
});
test('unsupported record type is not a registry miss',async()=>{
 const r=await run(()=>cross(DOI,[2024],{type:'dataset'}),miss);
 assert.equal(r.notFound,false);assert.equal(r.registersIncomplete,true);assert.equal(r.sources[0].reason,'unsupported_record');
});
test('DOI validation normalizes encoded letters and rejects path dot segments',()=>{
 assert.equal(normalizeDoi('https://doi.org/10.1000/%53YNTHETIC'),DOI);
 for(const input of ['10.1000/a/../b','10.1000/../b','10.1000/a/%2e%2e/b','10.1000/a/./b'])assert.equal(normalizeDoi(input),'',input);
});
test('malformed cutoff, unknown fields, invalid page or type reject before network',async()=>{
 const saved=globalThis.fetch;let calls=0;globalThis.fetch=async()=>{calls++;return miss();};
 try{
  for(const bad of [{query:DOI,to:'2024-13-01'},{query:DOI,from:'2025',to:'2024'},{query:DOI,brief:'fictional'},{query:DOI,page:0},{query:DOI,type:'patent'}]){
   assert.equal(doiLookupParams(bad),null);
   const r=await onRequestPost({request:new Request('https://atlas.example.test/api/innovator/papers',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(bad)}),env:{}});
   assert.equal(r.status,400);
  }
  assert.equal(calls,0);
 }finally{globalThis.fetch=saved;}
});
const ui=readFileSync(new URL('../atlas-pages/innovator.js',import.meta.url),'utf8');
function fn(name){
 const start=ui.indexOf('  function '+name+'(');
 assert.ok(start>=0);const line=ui.indexOf('\n',start);
 if(ui.slice(start,line).trimEnd().endsWith('}'))return ui.slice(start,line);
 const end=ui.indexOf('\n  }\n',start);assert.ok(end>start);return ui.slice(start,end+4);
}
test('exact DOI outside/uncertain stays visible but cannot be selected as cutoff evidence',()=>{
 const ctx={TEXT_MIN:80};
 const usable=runInNewContext(['textState','readable','arxivIdOf','citeId','usable'].map(fn).join('\n')+';usable',ctx);
 const record={doi:DOI,abstract:'Synthetic readable text '.repeat(8)};
 assert.equal(usable({...record,rangeStatus:'within'}),true);
 for(const state of ['outside','unverified'])assert.equal(usable({...record,rangeStatus:state}),false);
 assert.equal(usable({...record,retracted:true}),false);
});
test('background patent fetch is not started from exact DOI response',()=>{
 assert.match(ui,/if \(nextPage === 1 && p\.q && !data\.doi\) loadPatents/);
});
function patentHarness(fetchImpl){
 const ctx={patentGeneration:1,patentCtrl:null,patents:[],patentSources:[],patentSearchedOn:'',patentIndexAt:'',patentPending:false,
 window:{AbortController},AbortController,fetch:fetchImpl,setTimeout:(fn)=>fn(),paintPatentSources(){},paintPatentState(){},renderSources(){}};
 runInNewContext(fn('resetPatentSearch')+'\n'+fn('loadPatents'),ctx);return ctx;
}
test('late old patent response cannot overwrite a later query or retry',async()=>{
 let resolve,calls=0;
 const h=patentHarness(()=>{calls++;return new Promise(r=>{resolve=r;});});
 const old=h.loadPatents('synthetic old',1);
 h.resetPatentSearch();
 h.patents=[{publicationNumber:'new',title:'new'}];
 resolve(json({patents:[{publicationNumber:'old',title:'old'}],indexPending:true}));
 assert.equal(await old,false);
 assert.equal(h.patents[0].publicationNumber,'new');assert.equal(calls,1);
});
test('empty or failed patent result does not blindly retry',async()=>{
 for(const status of [200,503]){
  let calls=0;const h=patentHarness(async()=>{calls++;return json({patents:[],indexPending:false},status);});
  await h.loadPatents('synthetic topic',1);assert.equal(calls,1);
 }
});
test('DataCite response with inconsistent id and attributes is refused',async()=>{
 const r=await run(miss,()=>dc(DOI,2024,'2024-06-05',{doi:'10.1000/other'}));
 assert.equal(r.rows.length,0);assert.equal(r.sources[1].reason,'identity_mismatch');assert.equal(r.notFound,false);
});

test('published endpoint exact DOI respects date window and calls only exact identifiers',async()=>{
 const saved=globalThis.fetch,calls=[];
 globalThis.fetch=async url=>{calls.push(String(url));const u=new URL(url);if(u.hostname==='api.crossref.org')return cross();if(u.hostname==='api.datacite.org')return dc();throw Error('Unexpected public source '+u.hostname);};
 try{
  const res=await onRequest({request:new Request('https://atlas.example.test/api/innovator/papers',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({query:'https://doi.org/'+DOI,from:'2020',to:'2022'})}),env:{USPTO_ODP_KEY:'unused-test-stand-in'}});
  assert.equal(res.status,200);const result=await res.json();
  assert.equal(result.rows.length,1);assert.equal(result.rows[0].doi,DOI);
  assert.equal(result.rows[0].rangeStatus,'outside');assert.equal(result.rows[0].rangeFrom,'2020');assert.equal(result.rows[0].rangeTo,'2022');
  assert.equal(result.rows[0].date,'2024-06-05');assert.equal(result.patents.status,'skipped');
  assert.deepEqual(calls.sort(),['https://api.crossref.org/works/'+DOI,'https://api.datacite.org/dois/'+DOI].sort());
 }finally{globalThis.fetch=saved;}
});

test('exact DOI endpoint refuses registry redirects without following Location or claiming absence',async()=>{
 const saved=globalThis.fetch;
 try{
  for(const status of [301,302,303,307,308]){
   const calls=[];
   globalThis.fetch=async(url,options)=>{
    calls.push([String(url),options.redirect]);
    return new Response(JSON.stringify({message:{DOI, title:['Fake redirected paper']}}),{status,headers:{'content-type':'application/json',location:'https://untrusted.example.test/redirect'}});
   };
   const r=await onRequestPost({request:new Request('https://atlas.example.test/api/innovator/papers',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({query:DOI})}),env:{}});
   assert.equal(r.status,200);const answer=await r.json();
   assert.equal(answer.notFound,false);assert.equal(answer.registersIncomplete,true);assert.equal(answer.rows.length,0);
   assert.ok(answer.sources.every(s=>s.reason==='redirect'));
   assert.equal(calls.length,2);
   assert.ok(calls.every(([url,mode])=>['api.crossref.org','api.datacite.org'].includes(new URL(url).hostname)&&mode==='manual'));
  }
 }finally{globalThis.fetch=saved;}
});
