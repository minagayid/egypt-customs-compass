import assert from 'node:assert/strict';
import test from 'node:test';
import {routeVerifiedGenoPediaProduction} from '../../lib/atlas-production/production-release.mjs';
const origin='https://atlasworkbench.pages.dev',path='/api/auth/verified/genopedia';
const store={prepare:()=>({all:async()=>({results:[{scope:'prod:genopedia'}]})})};
const base={ATLAS_VERIFIED_PROD_GENOPEDIA:'enabled',ATLAS_SIGNUP_TENANTS:'off',
 ATLAS_PROD_AUTH_DB_GENOPEDIA:store,ATLAS_PROD_FIREBASE_PROJECT_ID:'fixture-production',
 ATLAS_PROD_FIREBASE_WEB_API_KEY:'fixture_key_test_only_01234',ATLAS_PROD_SESSION_SEAL_GENOPEDIA:'a0'.repeat(32)};
test('disabled by default; no legacy signage, alias, cross-tenant routes or cross-origin mutations',async()=>{
 let hit=0;
 const run=routeVerifiedGenoPediaProduction({serve:()=>{hit++;return new Response();},checkReadiness:()=>true});
 for(const [url,opts,env] of [
 [origin+path,{},{}],[origin+path,{}, {...base,ATLAS_VERIFIED_PROD_GENOPEDIA:'off'}],
 [origin+path,{}, {...base,ATLAS_SIGNUP_TENANTS:'genopedia'}],
 ['https://atlas-verified-staging.atlasworkbench.pages.dev'+path,{},base],
 [origin+path+'?tenant=innovator',{},base],[origin+path.replace('genopedia','homzdoctor'),{},base],
 [origin+path,{method:'POST',headers:{Origin:'https://other.example.invalid'}},base]]){
  assert.equal((await run({request:new Request(url,opts),env})).status,404);
 }
 assert.equal(hit,0);
});
test('only exact production binding reaches account service after readiness; provider outage is not login',async()=>{
 let hit=0;
 const serve=(_request,env)=>{hit++;assert.deepEqual(Object.keys(env).sort(),['allow','apiKey','database','origin','project','rateSecret','seal','tenant']);assert.equal(env.database,store);return Response.json({code:'route_wired_only'});};
 const ready=routeVerifiedGenoPediaProduction({serve,checkReadiness:()=>true});
 const blocked=routeVerifiedGenoPediaProduction({serve,checkReadiness:()=>false});
 const req=new Request(origin+path);
 for(const e of [{...base,ATLAS_PAGES_ISOLATED_AUTH_DB:store},{...base,ATLAS_FIREBASE_PROJECT_ID:'fixture-production'},
  {...base,ATLAS_PAGES_PREVIEW_PROVIDER_SEAL:base.ATLAS_PROD_SESSION_SEAL_GENOPEDIA}])
  assert.equal((await ready({request:req,env:e})).status,503);
 assert.equal((await blocked({request:req,env:base})).status,503);
 assert.equal((await ready({request:req,env:base})).status,200);
 assert.equal(hit,1);
});
