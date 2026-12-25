import test from 'node:test';
import assert from 'node:assert/strict';
import {onVerifiedProductionRequest as run} from '../../lib/atlas-production/pages.mjs';
const origin='https://atlasworkbench.pages.dev';
const d={prepare(s){return {all:async()=>({results:s.includes('auth_meta')?[{scope:'prod:genopedia'}]:[]}),first:async()=>({n:0})};}};
const env={ATLAS_VERIFIED_PROD_GENOPEDIA:'canary',ATLAS_SIGNUP_TENANTS:'off',ATLAS_PROD_AUTH_DB_GENOPEDIA:d,
 ATLAS_PROD_FIREBASE_PROJECT_ID:'fixture-production',ATLAS_PROD_FIREBASE_WEB_API_KEY:'test_fixture_nothing_secure_01',
 ATLAS_PROD_GENOPEDIA_CANARY_EMAILS:'controlled@example.invalid',
 ATLAS_PROD_SESSION_SEAL_GENOPEDIA:'d1'.repeat(32),ATLAS_PROD_RATE_SECRET_GENOPEDIA:'b0'.repeat(32)};
test('production router serves its own private-canary config, script, form and scoped session controls',async()=>{
 const get=(path,e=env)=>run({request:new Request(origin+path),env:e});
 const main=await get('/genopedia/verified-register/');
 assert.equal(main.status,200);assert.match(await main.text(),/GenoPedia account/);
 const js=await get('/genopedia/verified-register/ui.mjs');
 const source=await js.text();assert.match(source,/\/api\/auth\/verified\/genopedia/);assert.doesNotMatch(source,/firebase-preview/);
 assert.equal((await get('/api/auth/verified/genopedia/me')).status,200);
 assert.deepEqual(await (await get('/api/auth/verified/genopedia/me')).json(),{tenant:'genopedia',signed_in:false});
 for(const e of [{...env,ATLAS_VERIFIED_PROD_GENOPEDIA:'off'},{...env,ATLAS_SIGNUP_TENANTS:'genopedia'}])
  assert.equal((await get('/api/auth/verified/genopedia',e)).status,404);
 assert.equal((await get('/api/auth/verified/genopedia',{...env,ATLAS_PROD_GENOPEDIA_CANARY_EMAILS:''})).status,503);
});

test('a dark register page answers as a decision, and its API paths keep the bare 404',async()=>{
 const get=(path,e)=>run({request:new Request(origin+path),env:e});
 // The route is dark whenever sign-up is open, which is the state the six are in now.
 const darkEnv={...env,ATLAS_SIGNUP_TENANTS:'genopedia'};
 const page=await get('/genopedia/verified-register/',darkEnv);
 assert.equal(page.status,404,'still a 404: dark means dark');
 const body=await page.text();
 assert.match(body,/This page is not open/);
 assert.match(body,/href="\/genopedia\/account\/"/,'and the way to the page that does work');
 assert.match(body,/noindex/);
 assert.match(page.headers.get('content-type'),/text\/html/);
 const api=await get('/api/auth/verified/genopedia',darkEnv);
 assert.equal(api.status,404);
 assert.equal(await api.text(),'','an API path answers with no body, because the client reads the status');
});
