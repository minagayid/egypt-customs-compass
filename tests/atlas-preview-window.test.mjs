import test from 'node:test';
import assert from 'node:assert/strict';
import {handlePreview,isOpenGenoPediaTest} from '../lib/atlas-verified/preview-handler.mjs';
import {stagedEnv} from '../lib/atlas-verified/pages.mjs';
const origin='https://atlas-verified-staging.atlasworkbench.pages.dev';
const base={ATLAS_VERIFIED_LOGIN_STAGE:'isolated-preview',ATLAS_VERIFIED_LOGIN_TENANT:'genopedia',
 ATLAS_PREVIEW_ORIGIN:origin, ATLAS_PREVIEW_ALLOWED_EMAILS:'invited@example.invalid'};
const date=t=>new Date(t).toISOString().replace(/\.\d{3}Z$/,'Z');
test('temporary open mode closes at deadline and cannot be long-lived or used for production or other projects',()=>{
 const now=Date.now(), future=date(now+60000);
 assert.equal(isOpenGenoPediaTest({...base,ATLAS_PAGES_OPEN_TEST_UNTIL:future},now),true);
 for(const env of [base,{...base,ATLAS_PAGES_OPEN_TEST_UNTIL:date(now-60000)},
  {...base,ATLAS_PAGES_OPEN_TEST_UNTIL:date(now+86400000)},
  {...base,ATLAS_PAGES_OPEN_TEST_UNTIL:future,ATLAS_PREVIEW_ORIGIN:'https://atlasworkbench.pages.dev'},
  {...base,ATLAS_PAGES_OPEN_TEST_UNTIL:future,ATLAS_VERIFIED_LOGIN_TENANT:'innovator'}])
  assert.equal(isOpenGenoPediaTest(env,now),false);
 const futureEnv={ATLAS_PAGES_VERIFIED_STAGE:'genopedia-invite-only',ATLAS_PAGES_VERIFIED_ORIGIN:origin,
  ATLAS_PAGES_OPEN_TEST_UNTIL:future};
 assert.equal(stagedEnv(futureEnv).ATLAS_PAGES_OPEN_TEST_UNTIL,future);
 assert.equal(stagedEnv({...futureEnv,ATLAS_PAGES_VERIFIED_ORIGIN:'https://atlasworkbench.pages.dev'}),null);
});
test('outside invite list reaches the abuse guard only while open and denial creates no email or session',async()=>{
 let checks=0, calls=0, sessions=0;
 for(const [expiry,expected] of [[date(Date.now()+60000),429],[date(Date.now()-60000),403]]){
  const env={...base,ATLAS_PAGES_OPEN_TEST_UNTIL:expiry};
  const request=new Request(origin+'/api/auth/firebase-preview',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},
   body:JSON.stringify({tenant:'genopedia',action:'create',email:'new@example.invalid',password:'synthetic testing fixture'})});
  const r=await handlePreview({request,env,readBody:r=>r.json(),reserveAttempt:async()=>{checks++;return false;},
   providerFetch:async()=>{calls++;throw Error('unreachable');},beginScopedSession:async()=>{sessions++;}});
  assert.equal(r.status,expected);assert.equal(r.headers.get('set-cookie'),null);
 }
 assert.deepEqual([checks,calls,sessions],[1,0,0]);
});
