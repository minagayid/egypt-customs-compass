import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHandler,filterQuery} from '../lib/service.mjs';
const r=q=>new Request('https://local.invalid/api/genopedia?'+q);
const row=id=>({primaryAccession:id,entryType:'UniProtKB reviewed (Swiss-Prot)',organism:{taxonId:9606,scientificName:'Homo sapiens'},genes:[]});
const json=(data,headers)=>Response.json(data,{headers});
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r});return {promise,resolve};};
function fixture({badLink=false,empty=false,delay=0}={}){
 const calls=[],keys=[],map=new Map();
 const cache={async match(k){keys.push(k.url);return map.get(k.url)?.clone()},async put(k,v){map.set(k.url,v.clone())}};
 const fetcher=async url=>{
  const u=new URL(url),c=u.searchParams.get('cursor');
  calls.push(c);if(delay)await new Promise(r=>setTimeout(r,delay));
  if(c==='page2')return json({results:empty?[]:[row('P12345')]},{'X-Total-Results':'2'});
  u.searchParams.set('cursor','page2');
  if(badLink)u.searchParams.append('cursor','shadow');
  return json({results:[row('P02144')]},{'X-Total-Results':'2',Link:`<${u.href}>; rel="next"`});
 };
 return {calls,keys,map,fn:createHandler({fetcher,cache})};
}
test('warm cache returns distinct first and second pages; old-key version not reused',async()=>{
 const {fn,calls,keys}=fixture();
 const a=await (await fn(r('lengthMin=100'))).json();
 const b=await (await fn(r('lengthMin=100&cursor='+a.nextCursor))).json();
 assert.deepEqual(a.candidates.map(x=>x.id),['P02144']);
 assert.deepEqual(b.candidates.map(x=>x.id),['P12345']);assert.equal(b.nextCursor,null);
 const c=await (await fn(r('cursor=page2&lengthMin=100'))).json();assert.deepEqual(c,b);
 assert.deepEqual(calls,[null,'page2']);assert.ok(keys.every(k=>new URL(k).searchParams.get('_v')==='5'));
});
test('equivalent filter order and numeric spelling use one cache/inflight key',async()=>{
 const {fn,calls}=fixture({delay:10});
 await Promise.all([fn(r('lengthMin=0100&massMax=1000')),fn(r('massMax=1000&lengthMin=100'))]);
 assert.equal(calls.length,1);
 const a=filterQuery('property',[['location','  Nucleus '],['property','  kinase   activity '],['cursor','p2']], 'kinase activity');
 const b=filterQuery('property',[['cursor','p2'],['property','kinase activity'],['location','Nucleus']], 'kinase activity');
 assert.equal(a.toString(),b.toString());assert.equal(a.get('cursor'),'p2');
});
test('different cursor requests do not coalesce even while inflight',async()=>{
 const {fn,calls}=fixture({delay:10});
 const [a,b]=await Promise.all([fn(r('lengthMin=100')),fn(r('lengthMin=100&cursor=page2'))]);
 assert.deepEqual((await a.json()).candidates.map(x=>x.id),['P02144']);assert.deepEqual((await b.json()).candidates.map(x=>x.id),['P12345']);
 assert.deepEqual(calls.sort(),[null,'page2'].sort());
});
test('duplicate provider cursor is refused; malformed input no cache or provider',async()=>{
 const {fn,calls,keys}=fixture({badLink:true});
 assert.equal((await (await fn(r('lengthMin=100'))).json()).nextCursor,null);
 const before=keys.length;
 for(const q of ['lengthMin=100&cursor=','lengthMin=100&cursor=a&cursor=b','lengthMin=100&cursor=%2Fbad'])
  assert.equal((await fn(r(q))).status,400);
 assert.equal(keys.length,before);assert.equal(calls.length,1);
});
test('valid exhausted cursor is terminal rather than a no-result search or retry loop',async()=>{
 const {fn}=fixture({empty:true});
 const res=await fn(r('lengthMin=100&cursor=page2')),b=await res.json();
 assert.equal(b.status,'ok');assert.deepEqual(b.candidates,[]);assert.equal(b.nextCursor,null);assert.equal(res.headers.get('Cache-Control'),'no-store');
});
const source=readFileSync(new URL('../atlas-genopedia/profile.mjs',import.meta.url),'utf8');
const methods=source.slice(source.indexOf('async function retryProperty()'),source.indexOf('function filterPanel()'));
const run=source.slice(source.indexOf('async function runFilter()'),source.indexOf('function render(focus)'));
function harness(req){
 const factory=new Function('request',`
 let generation=0,propertyGeneration=0,seqGeneration=0,property={phase:'ok',data:{candidates:[{id:'P02144'}],nextCursor:'page2'},params:{lengthMin:'100'}},propMore='idle';
 let filter={phrase:'',lengthMin:'100',lengthMax:'',massMin:'',massMax:'',location:'',phase:'idle'},phase='idle',result=null,profile=null,selected='',query='';
 const document={getElementById:()=>null},render=()=>{},updateURL=()=>{};
 ${methods}
 ${run}
 return {retryProperty,showMoreProperty,runFilter,setFilter:(v)=>Object.assign(filter,v),state:()=>({property,propMore,filter,phase,generation}),nextSearch:()=>{generation++;propertyGeneration++;property={phase:'idle',data:null,params:null};propMore='idle';}};
 `);
 return factory(req);
}
test('late previous page cannot overwrite new query and dedups within page',async()=>{
 const old=deferred(),h=harness(()=>old.promise);
 const pending=h.showMoreProperty();h.nextSearch();old.resolve({status:'ok',candidates:[{id:'P12345'}],nextCursor:null});await pending;
 assert.equal(h.state().property.phase,'idle');assert.equal(h.state().property.data,null);
 const current=harness(async()=>({status:'ok',candidates:[{id:'P12345'},{id:'P12345'}],nextCursor:'page2'}));
 await current.showMoreProperty();assert.deepEqual(current.state().property.data.candidates.map(c=>c.id),['P02144','P12345']);assert.equal(current.state().property.data.nextCursor,null);
});
test('filter A slow and B fast: B remains displayed',async()=>{
 const old=deferred(),fresh=deferred(),h=harness(params=>params.lengthMin==='100'?old.promise:fresh.promise);
 const a=h.runFilter();h.setFilter({lengthMin:'200'});const b=h.runFilter();
 fresh.resolve({status:'ok',candidates:[{id:'P12345'}]});await b;
 old.resolve({status:'ok',candidates:[{id:'P02144'}]});await a;
 assert.deepEqual(h.state().property.data.candidates.map(c=>c.id),['P12345']);assert.equal(h.state().property.params.lengthMin,'200');
});
test('invalid new criteria never resurrect a pending property retry',async()=>{
 const d=deferred(),h=harness(()=>d.promise);
 const a=h.retryProperty();h.setFilter({lengthMin:'200',lengthMax:'100'});await h.runFilter();
 d.resolve({status:'ok',candidates:[{id:'P12345'}]});await a;
 assert.equal(h.state().filter.phase,'bounds');assert.equal(h.state().property.data,null);
});
test('pagination stops if a provider returns a prior cursor, not only the same cursor',async()=>{
 let i=0;
 const h=harness(async()=>++i===1?{status:'ok',candidates:[{id:'P12345'}],nextCursor:'page3'}:{status:'ok',candidates:[],nextCursor:'page2'});
 await h.showMoreProperty();assert.equal(h.state().property.data.nextCursor,'page3');
 await h.showMoreProperty();assert.equal(h.state().property.data.nextCursor,null);
});
const nameSearch=source.slice(source.indexOf('async function search(q'),source.indexOf('async function showMore()'));
const publicAccession=source.match(/const PUBLIC_ACCESSION=.*?;/)?.[0];
function searchHarness(req){
 return new Function('request',`
 let query='',selected='',profile=null,result=null,unreviewedStatus=null,morePhase='idle',scope='reviewed',phase='idle',mapping=null,generation=0,propertyGeneration=0,seqGeneration=0,property={phase:'idle',data:null,params:null},propMore='idle',filter={phase:'idle'},seq={};
 ${publicAccession}
 const sequenceGuess=()=>null,resolveLookup=x=>({source:x}),updateURL=()=>{},render=()=>{},searchFocusGuard=()=>()=>false,select=()=>{};
 ${nameSearch}
 return {search,state:()=>({property,phase}),invalidate:()=>{propertyGeneration++;property={phase:'idle',data:null,params:null}}};
 `)(req)
}
test('exact accession and explicitly forced name mode do not automatically use property provider',async()=>{
 const calls=[],h=searchHarness(async args=>{calls.push(args);return {status:'outOfScope'}});
 await h.search('P02144');await h.search('example',false,true);
 assert.deepEqual(calls,[{q:'P02144',scope:'reviewed'},{q:'example',scope:'reviewed'}]);
});
test('old automatic property response cannot overwrite a newly selected filter',async()=>{
 const d=deferred(),h=searchHarness(args=>args.property?d.promise:Promise.resolve({status:'outOfScope'}));
 await h.search('myoglobin');h.invalidate();d.resolve({status:'ok',candidates:[row('P02144')]});
 await Promise.resolve();await Promise.resolve();
 assert.equal(h.state().property.data,null);
});
