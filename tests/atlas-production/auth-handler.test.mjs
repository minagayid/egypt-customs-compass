import test from 'node:test';
import assert from 'node:assert/strict';
import {productionAccountHandler} from '../../lib/atlas-production/production-auth-handler.mjs';
const origin='https://atlasworkbench.pages.dev',scope={tenant:'genopedia',origin,project:'production-fixture'};
const base='/api/auth/verified/genopedia',email='test@example.invalid',password='private test fixture password';
const req=(action,overrides={},url=base)=>new Request(origin+url,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({tenant:'genopedia',email,password,action,...overrides})});
function setup(){
 let state='unverified'; const hits=[];
 const f=productionAccountHandler({
  sessions:{lookup:async()=>({tenant:'genopedia'}),logout:async()=>{hits.push('logout');return 'set';},
   issue:async x=>{assert.equal(x.refresh,'synthetic refresh');hits.push('issued');return '__Host-atlas-genopedia-v1=test-only; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=900';}},
  provider:{signIn:async()=>{hits.push('provider');return {status:'ok',idToken:'test',refreshToken:'synthetic refresh'};},
   lookup:async()=>state==='verified'?{status:state,identity:{email,projectId:scope.project,validSince:123}}:{status:state}},
  guard:async({email:address})=>address===email,
  accountKey:async()=>{hits.push('key');return 'synthetic-key';},
  verifyEmail:async()=>{hits.push('email requested');return {status:'ok'};},
  recovery:async()=>{hits.push('recovery requested');return {status:'ok'};},
 });
 return {f,hits,verified:()=>{state='verified';},outage:()=>{state='unavailable';}};
}
test('verified GenoPedia registration never issues a session before provider proof',async()=>{
 const {f,hits,verified}=setup();
 const create=await f(req('create'),scope);
 assert.equal(create.status,202);assert.equal(create.headers.get('set-cookie'),null);
 const unverified=await f(req('signin'),scope);
 assert.equal(unverified.status,403);assert.equal(unverified.headers.get('set-cookie'),null);assert.deepEqual(hits,['email requested','provider']);
 verified();
 assert.equal((await f(req('signin'),scope)).status,200);assert.deepEqual(hits,['email requested','provider','provider','key','issued']);
 const reset=await f(req('reset'),scope);assert.equal(reset.status,202);assert.equal(reset.headers.get('set-cookie'),null);
});
test('other projects, legacy route, provider outages and abuse limits cannot issue new accounts',async()=>{
 const {f,hits,outage}=setup();
 assert.equal((await f(req('signin',{tenant:'homzdoctor'}),scope)).status,400);
 assert.equal((await f(req('signin',{},'/api/auth/signup'),scope)).status,404);
 assert.equal((await f(req('signin',{email:'other@example.invalid'}),scope)).status,429);
 outage();
 assert.equal((await f(req('signin'),scope)).status,503);
 assert.deepEqual(hits,['provider']);
});
