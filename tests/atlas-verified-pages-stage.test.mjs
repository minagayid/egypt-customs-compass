import test from 'node:test';
import assert from 'node:assert/strict';
import { stageGuard, stagedEnv } from '../lib/atlas-verified/pages.mjs';
const origin='https://atlas-verified-staging.atlasworkbench.pages.dev';
const base={ATLAS_PAGES_VERIFIED_STAGE:'genopedia-invite-only',ATLAS_PAGES_VERIFIED_ORIGIN:origin,ATLAS_ACCOUNTS_KV:{production:true},
 ATLAS_PAGES_ISOLATED_AUTH_DB:{preview:true}};
test('production cannot be enabled via this adapter or via legacy flags',async()=>{
 for(const v of [{ATLAS_SIGNUP_TENANTS:'genopedia'},{...base,ATLAS_PAGES_VERIFIED_ORIGIN:'https://atlasworkbench.pages.dev'}]) {
  assert.equal(stagedEnv(v),null);
  const r=await stageGuard()({request:new Request('https://atlasworkbench.pages.dev/api/auth/firebase-preview'),env:v});
  assert.equal(r.status,404);
 }
});
test('only exact preview host is accepted; production KV is never forwarded',async()=>{
 let n=0;const bridge=stageGuard({fetch:(r,e)=>{n++;assert.equal(e.ATLAS_ACCOUNTS_KV,undefined);assert.deepEqual(e.PREVIEW_AUTH_DB,{preview:true});
 assert.equal(new URL(r.url).pathname,'/preview-auth/preview-ui.mjs');return new Response('OK');}});
 assert.equal((await bridge({request:new Request(origin+'/preview-auth/preview-ui.mjs'),env:base})).status,200);
 assert.equal((await bridge({request:new Request('https://atlasworkbench.pages.dev/preview-auth/preview-ui.mjs'),env:base})).status,404);
 assert.equal(n,1);
});
test('stage serves the real form and relative script/style on same origin',async()=>{
 const env={...base,ATLAS_PAGES_ISOLATED_AUTH_DB:{prepare(){}},ATLAS_PAGES_VERIFIED_LIMIT_SECRET:'not-a-production-secret-012345678900'};
 const router=stageGuard();
 const page=await router({request:new Request(origin+'/preview-auth/'),env});
 assert.equal(page.status,200);assert.match(await page.text(),/\.\/atlas-preview\.css/);
 const js=await router({request:new Request(origin+'/preview-auth/preview-ui.mjs'),env});
 assert.equal(js.status,200);assert.match(js.headers.get('content-type'),/javascript/);
 const h=await router({request:new Request(origin+'/api/auth/firebase-preview/me'),env});
 assert.deepEqual(await h.json(),{tenant:'genopedia',signed_in:false});
});
test('GenoPedia preview account requires its exact scoped session and never opens in production',async()=>{
 const good='a'.repeat(64), bad='b'.repeat(64);
 const hash=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(good))).toString('hex');
 const db={prepare(s){assert.match(s,/WHERE tenant=\? AND session_hash=\? AND expires>\?/);return {bind(tenant,digest,now){
  assert.ok(Number.isInteger(now));return {first:async()=>tenant==='genopedia'&&digest===hash?{account_key:'synthetic-account-never-disclosed'}:null};}};}};
 const env={...base,ATLAS_PAGES_ISOLATED_AUTH_DB:db,ATLAS_PAGES_VERIFIED_LIMIT_SECRET:'not-a-production-secret-012345678900'};
 const router=stageGuard();
 const path='/genopedia/verified-account/';
 for(const [host,method,cookie,status] of [[origin,'GET','',401],[origin,'GET','atlas_verified_innovator='+good,401],
  [origin,'GET','atlas_verified_genopedia='+bad,401],[origin,'GET','atlas_verified_genopedia='+good,200],
  [origin,'POST','atlas_verified_genopedia='+good,404],['https://atlasworkbench.pages.dev','GET','atlas_verified_genopedia='+good,404]]) {
   const r=await router({request:new Request(host+path,{method,headers:{Cookie:cookie}}),env});assert.equal(r.status,status);
   assert.equal(r.headers.get('cache-control'),'no-store');const body=await r.text();
   assert.doesNotMatch(body,/synthetic-account-never-disclosed/);
   assert.equal(body.includes('Signed in to GenoPedia'),status===200);
 }
});

test('static preview is inspectable when its backend is unavailable; no session action passes',async()=>{
 const env={...base,ATLAS_PAGES_ISOLATED_AUTH_DB:undefined};
 const f=stageGuard();
 const form=await f({request:new Request(origin+'/preview-auth/'),env});
 assert.equal(form.status,200);assert.match(await form.text(),/Atlas account preview/);
 const configuration=await f({request:new Request(origin+'/api/auth/firebase-preview'),env});
 assert.equal(configuration.status,503);assert.deepEqual(await configuration.json(),{code:'preview_storage_unavailable'});
 const noLimit=await f({request:new Request(origin+'/api/auth/firebase-preview'),env:{...base,ATLAS_PAGES_ISOLATED_AUTH_DB:{prepare(){}}}});
 assert.equal(noLimit.status,503);assert.deepEqual(await noLimit.json(),{code:'preview_limiter_unavailable'});
 const outside=await f({request:new Request('https://atlasworkbench.pages.dev/preview-auth/'),env});
 assert.equal(outside.status,404);assert.equal(await outside.text(),'');
});
