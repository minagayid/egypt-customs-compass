import test from 'node:test';
import assert from 'node:assert/strict';
import {issueSession} from '../functions/api/homz/_lib.mjs';
import {onRequest as middleware} from '../functions/api/homz/_middleware.js';
import {onRequestGet as list} from '../functions/api/homz/clinic/cases.js';
import {onRequestGet as detail} from '../functions/api/homz/clinic/case.js';
import {onRequestGet as photo} from '../functions/api/homz/clinic/image.js';
import {onRequestPost as setup} from '../functions/api/homz/clinic/setup.js';
import {onRequestGet as source,onRequestPost as review} from '../functions/api/homz/clinic/source-review.js';

const O='https://pilot.example.test';
const A='aaaaaaaa-0000-4000-8000-000000000001';
const B='bbbbbbbb-0000-4000-8000-000000000002';
const C='cccccccc-0000-4000-8000-000000000003';
const D='dddddddd-0000-4000-8000-000000000004';
const aid='alpha@example.test', bid='beta@example.test';
const grant=(email,clinicianId,tenant,cases)=>({email,clinicianId,tenant,cases});
const grants=(a=[A,D],b=[B])=>JSON.stringify({version:1,grants:[grant(aid,'doctor-a','tenant-a',a),grant(bid,'doctor-b','tenant-b',b)]});
const q={code:'718-7',operator:'<',value:12,unit:'g/dL'};
const record=(id,clinic_tenant)=>({id, clinic_tenant, revision:1, status:'waiting', intake:{main:'fictional'}, fixture_class:'operator_seeded_synthetic',
  fixture_extracted:[q], fixture_bundle:{resourceType:'Bundle',type:'collection',entry:[{resource:{resourceType:'Observation',status:'final',code:{coding:[{system:'http://loinc.org',code:q.code}]},valueQuantity:{system:'http://unitsofmeasure.org',code:q.unit,value:q.value,comparator:q.operator}}}]},
  assessment:{legacy:'withheld'},prescription:{legacy:'withheld'}});
async function fixture(){
  const map=new Map([['clinic:'+aid,JSON.stringify({email:aid,name:'Fictional A'})],['clinic:'+bid,JSON.stringify({email:bid,name:'Fictional B'})]]);
  for(const [id,t] of [[A,'tenant-a'],[B,'tenant-b'],[C,'tenant-a'],[D,'tenant-b']])map.set('case:'+id,JSON.stringify(record(id,t)));
  const events=[];
  const env={HOMZ_MODE:'clinic',HOMZ_PILOT_MODE:'synthetic-only',HOMZ_PILOT_ORIGIN:O,HOMZ_CLINIC_GRANTS:grants(),
    HOMZ_PILOT_KV:{get:async k=>{events.push(['get',k]);return map.get(k)??null;},put:async(k,v)=>{events.push(['put',k]);map.set(k,v);},
      list:async()=>{events.push(['list']);throw Error('Global queue is not allowed');},
      getWithMetadata:async k=>{events.push(['image',k]);return {value:new Uint8Array([1,2,3]),metadata:{mime:'image/png'}};}}};
  const cookie=(await issueSession(env,{email:aid,name:'Fictional A'})).split(';')[0];
  const cookieB=(await issueSession(env,{email:bid,name:'Fictional B'})).split(';')[0];
  events.length=0;
  return {env,map,events,cookie,cookieB};
}
const call=(handler,{env,cookie,body,origin=O,url=O},path)=>{
 const request=new Request(url+'/api/homz/'+path,{method:body===undefined?'GET':'POST',headers:{...(cookie?{cookie}:{}),...(body===undefined?{}:{'content-type':'application/json',origin})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 return handler({env,request,next:()=>new Response('delegate',{status:200})});
};
const match=[{index:1,code:true,operator:true,value:true,unit:true}];
test('clinic mode requires a separate exact HTTPS pilot origin, even if enabled accidentally',async()=>{
 const p=await fixture();
 assert.equal((await call(middleware,{...p,url:'https://atlasworkbench.pages.dev'},'clinic/cases')).status,403);
 assert.equal((await call(middleware,{...p,env:{...p.env,HOMZ_PILOT_ORIGIN:undefined}},'clinic/cases')).status,403);
 assert.equal((await call(middleware,{...p,env:{...p.env,HOMZ_KV:p.env.HOMZ_PILOT_KV}},'clinic/cases')).status,403);
 assert.equal((await call(middleware,p,'clinic/cases')).status,200);
 assert.deepEqual(p.events,[]);
});
test('pilot network route contract blocks clinical assessment, prescription, intake and credential enrollment',async()=>{
 const p=await fixture();
 for(const path of ['assess','cases','image','clinic/prescription','clinic/review','clinic/setup']){
  assert.equal((await call(middleware,{...p,body:{}},path)).status,403,path);
 }
 assert.equal((await call(setup,{...p,body:{}},'clinic/setup')).status,403);
 assert.deepEqual(p.events,[]);
});
test('queue lists only assigned, correctly tenant-tagged fictional cases with no global scan',async()=>{
 const p=await fixture();
 const a=await call(list,p,'clinic/cases');
 assert.equal(a.status,200);
 const av=await a.json();assert.deepEqual(av.cases.map(x=>x.id),[A]);assert.deepEqual(av.clinician,{name:'Fictional A'});
 const b=await call(list,{...p,cookie:p.cookieB},'clinic/cases');assert.deepEqual((await b.json()).cases.map(x=>x.id),[B]);
 assert.ok(!p.events.some(e=>e[0]==='list'||e[1]==='case:'+C));
});
test('assigned case response excludes internal scope, original file, and legacy clinical drafts',async()=>{
 const p=await fixture();
 const r=await call(detail,p,'clinic/case?id='+A);assert.equal(r.status,200);
 assert.match(r.headers.get('cache-control'),/no-store/);
 const v=(await r.json()).case;
 for(const field of ['fixture_bundle','clinic_tenant','prescription','assessment','fixture_extracted','token_hash'])assert.ok(!(field in v));
 assert.ok(!p.events.some(e=>e[0]==='put'));
});
test('an unassigned valid login cannot read the record or any photograph',async()=>{
 const p=await fixture();
 for(const path of [B,C,D]){
  const r=await call(detail,p,'clinic/case?id='+path);assert.equal(r.status,404);
  assert.equal((await call(photo,p,'clinic/image?id='+path+'&n=0')).status,404);
 }
 assert.ok(!p.events.some(e=>e[0]==='image'||e[1]==='case:'+B||e[1]==='case:'+C));
 const img=await call(photo,{...p,cookie:p.cookieB},'clinic/image?id='+B+'&n=0');assert.equal(img.status,200);
 assert.match(img.headers.get('cache-control'),/no-store/);
});
test('a real-looking or legacy case without the server fixture marker is not eligible',async()=>{
 const p=await fixture();const v=record(A,'tenant-a');delete v.fixture_class;p.map.set('case:'+A,JSON.stringify(v));
 assert.equal((await call(detail,p,'clinic/case?id='+A)).status,404);
 assert.equal((await call(source,p,'clinic/source-review?id='+A)).status,404);
});
test('revoked or conflicting grants fail current authorization even with an existing session',async()=>{
 const p=await fixture();p.env.HOMZ_CLINIC_GRANTS=grants([], [B]);
 assert.equal((await call(detail,p,'clinic/case?id='+A)).status,404);
 p.env.HOMZ_CLINIC_GRANTS=grants([A],[A]);
 assert.equal((await call(detail,p,'clinic/case?id='+A)).status,401);
 assert.ok(!p.events.some(e=>e[1]==='case:'+A));
});
test('untrusted cookie cannot initialize storage; no grant or record access if signing key absent',async()=>{
 const p=await fixture();p.map.delete('meta:session_key');
 assert.equal((await call(detail,p,'clinic/case?id='+A)).status,401);
 assert.deepEqual(p.events,[['get','meta:session_key']]);
});
test('side-by-side review requires exact origin, every field, and records a nonclinical receipt only',async()=>{
 const p=await fixture();const path='clinic/source-review?id='+A;
 const r=await call(source,p,path);assert.equal(r.status,200);const d=await r.json();
 assert.deepEqual(d.rows,[{index:1,source:q,extracted:q}]);assert.equal(JSON.parse(d.original_json).entry[0].resource.valueQuantity.value,12);
 assert.equal((await call(review,{...p,origin:'http://pilot.example.test',body:{digest:d.digest,confirmed:match}},path)).status,403);
 assert.equal((await call(review,{...p,body:{digest:d.digest,confirmed:[{...match[0],unit:false}]}},path)).status,422);
 assert.ok(!p.events.some(e=>e[0]==='put'));
 const valid=await call(review,{...p,body:{digest:d.digest,confirmed:match}},path);
 assert.equal(valid.status,200);assert.deepEqual(await valid.json(),{source_reviewed:true,clinical_release:false,revision:1});
 assert.equal(p.events.filter(e=>e[0]==='put').length,1);
 const receipt=JSON.parse([...p.map].find(([k])=>k.startsWith('source-review:'))[1]);
 assert.equal(receipt.clinicianId,'doctor-a');assert.ok(!('rows' in receipt));assert.ok(!('source' in receipt));
});
test('source changes and plausible but incorrect extracted numbers cannot be confirmed',async()=>{
 const p=await fixture();const path='clinic/source-review?id='+A;
 const d=await (await call(source,p,path)).json();
 const v=record(A,'tenant-a');v.revision++;v.fixture_extracted=[{...q,value:120}];p.map.set('case:'+A,JSON.stringify(v));
 assert.equal((await call(review,{...p,body:{digest:d.digest,confirmed:match}},path)).status,409);
 const changed=await (await call(source,p,path)).json();assert.notEqual(changed.digest,d.digest);
 const mismatch=await call(review,{...p,body:{digest:changed.digest,confirmed:match}},path);
 assert.equal((await mismatch.json()).error,'source_mismatch');assert.ok(!p.events.some(e=>e[0]==='put'));
});
test('the localhost fixture never leaves its authorization boundary',async()=>{
 const p=await fixture();const path='clinic/source-review?id='+A;
 assert.equal((await call(source,{...p,cookie:p.cookieB},path)).status,404);
 assert.equal((await call(source,{...p,env:{...p.env,HOMZ_MODE:'demo'}},path)).status,403);
 assert.equal((await call(source,{...p,url:'https://atlasworkbench.pages.dev'},path)).status,403);
});

test('public health does not read or write KV and does not promise patient intake',async()=>{
 const {onRequestGet:health}=await import('../functions/api/homz/health.js');
 const p=await fixture();
 const r=await health({env:{...p.env,HOMZ_MODE:'demo'}});
 assert.equal((await r.json()).keeps_cases,false);
 assert.deepEqual(p.events,[]);
});
