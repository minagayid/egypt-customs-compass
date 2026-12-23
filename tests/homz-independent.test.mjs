// Offline tests. Requests stay in memory. No deployed credentials or network calls.
import test from 'node:test';
import assert from 'node:assert/strict';
import {issueSession,sha256Hex} from '../functions/api/homz/_lib.mjs';
import {onRequest as guard} from '../functions/api/homz/_middleware.js';
import {onRequestGet as queue} from '../functions/api/homz/clinic/cases.js';
import {onRequestGet as detail} from '../functions/api/homz/clinic/case.js';
import {onRequestGet as photo} from '../functions/api/homz/clinic/image.js';
import {onRequestGet as source} from '../functions/api/homz/clinic/source-review.js';
import {onRequestGet as health} from '../functions/api/homz/health.js';
import {onRequestGet as status, onRequestPost as assess, loadAuthorised} from '../functions/api/homz/assess.js';
import {onRequestPost as prescribe} from '../functions/api/homz/clinic/prescription.js';
const origin='https://isolation.example.test';
const a='11111111-0000-4000-8000-000000000001', b='22222222-0000-4000-8000-000000000002';
const token='local-fixture-only';
async function setup(){
 const entries=new Map(), events=[];
 const kv={
  async get(k){events.push(k);return entries.get(k)??null;},
  async put(k,v){events.push('write:'+k);entries.set(k,v);},
  async getWithMetadata(k){events.push(k);return {value:new Uint8Array([0]),metadata:{mime:'image/png'}};},
  async list(){events.push('scan');throw Error('Unexpected KV.list()');}
 };
 const grants=[];
 const env={HOMZ_MODE:'clinic',HOMZ_PILOT_MODE:'synthetic-only',HOMZ_PILOT_ORIGIN:origin,HOMZ_PILOT_KV:kv,
   HOMZ_KV:{get(){events.push('wrong-store');throw Error('wrong store');}}};
 const cookies={};
 for(const [name,id] of [['alpha',a],['beta',b],['retired',null]]){
  const email=name+'@example.test', person={email,name,epoch:1};
  entries.set('clinic:'+email,JSON.stringify(person));
  cookies[name]=(await issueSession(env,person)).split(';')[0];
  if(id){
   grants.push({email,clinicianId:name,tenant:'same-unit',cases:[id]});
   entries.set('case:'+id,JSON.stringify({id,clinic_tenant:'same-unit',fixture_class:'operator_seeded_synthetic',
    token_hash:await sha256Hex(token),intake:{main:'synthetic'},revision:1,status:'waiting'}));
  }
 }
 env.HOMZ_CLINIC_GRANTS=JSON.stringify({version:1,grants});
 events.length=0;
 const context=(path,user='alpha',method='GET')=>({env,request:new Request(origin+'/api/homz/'+path,
  {method,headers:{origin,...(cookies[user]?{cookie:cookies[user]}:{})}})});
 async function route(path,handler,user='alpha',method='GET'){
  const c=context(path,user,method);
  return guard({...c,next:()=>handler(c)});
 }
 return {env,events,entries,context,route};
}
for(const [name,id] of [['alpha',a],['beta',b]])test('same tenant queue is scoped to '+name, async()=>{
 const {route,events}=await setup();
 const r=await route('clinic/cases',queue,name);assert.equal(r.status,200);
 assert.deepEqual((await r.json()).cases.map(x=>x.id),[id]);
 assert.deepEqual(events.filter(k=>!k.startsWith('clinic:')&&!k.startsWith('meta:')),['case:'+id]);
});
for(const [path,handler] of [['case',detail],['image',photo],['source-review',source]])test('no cross-assignment read for '+path,async()=>{
 const {route,events}=await setup();
 for(const [name,id] of [['alpha',b],['beta',a]]){
  const r=await route('clinic/'+path+'?id='+id,handler,name);assert.equal(r.status,404);
  assert.equal((await r.json()).error,'not_found');assert.match(r.headers.get('cache-control'),/no-store/);
 }
 assert.ok(events.every(k=>k.startsWith('clinic:')||k.startsWith('meta:')));
});
for(const reason of ['no session','retired','reset','invalid grants'])test('queue refused after '+reason,async()=>{
 const {route,events,env,entries}=await setup();
 if(reason==='reset')entries.set('clinic:alpha@example.test',JSON.stringify({email:'alpha@example.test',epoch:2}));
 if(reason==='invalid grants')env.HOMZ_CLINIC_GRANTS='{';
 const r=await route('clinic/cases',queue,reason==='reset'||reason==='invalid grants'?'alpha':reason);
 assert.equal(r.status,401);assert.equal((await r.json()).error,'signed_out');
 assert.ok(events.every(k=>k.startsWith('clinic:')||k.startsWith('meta:')));
});
test('health reports isolated pilot without I/O',async()=>{
 const {route,events}=await setup();const r=await route('health',health,'anonymous');const x=await r.json();
 assert.deepEqual([r.status,x.mode,x.keeps_cases,x.kv_bound],[200,'fixture-pilot',false,true]);assert.deepEqual(events,[]);
});
test('GET /assess differs at middleware and handler boundaries',async()=>{
 const {route,context,events}=await setup();
 const direct=await status(context('assess','anonymous'));assert.equal(direct.status,200);
 assert.deepEqual(await direct.json(),{configured:false,clinical_release_disabled:true,clinician:null});
 const r=await route('assess',status,'anonymous');assert.equal(r.status,403);
 assert.equal((await r.json()).error,'clinical_release_disabled');assert.deepEqual(events,[]);
});
for(const [path,handler] of [['assess',assess],['clinic/prescription',prescribe]])test('release denied independently at both layers for '+path,async()=>{
 const {route,context,events}=await setup();let calls=0;
 const r=await route(path,c=>{calls++;return handler(c);},'alpha','POST');
 assert.equal(calls,0);
 for(const res of [r,await handler(context(path,'alpha','POST'))]){
  assert.equal(res.status,403);assert.equal((await res.json()).error,'clinical_release_disabled');
 }
 assert.deepEqual(events,[]);
});
test('loadAuthorised() refuses a retired grant even when a legacy credential is present',async()=>{
 const {context,events,env}=await setup();
 const result=await loadAuthorised(env,context('assess','retired').request,{id:a,token});
 assert.equal(result===null,true,'loadAuthorised() must deny access');
 assert.ok(events.every(k=>k.startsWith('clinic:')||k.startsWith('meta:')));
});
test('loadAuthorised() disallows legacy-only reads without a grant',async()=>{
 const {context,events,env}=await setup();
 const result=await loadAuthorised(env,context('assess','anonymous').request,{id:a,token});
 assert.equal(result===null,true,'loadAuthorised() must deny access');
 assert.deepEqual(events,[]);
});
