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
 assert.equal(new URL(r.url).pathname,'/preview-ui.mjs');return new Response('OK');}});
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
