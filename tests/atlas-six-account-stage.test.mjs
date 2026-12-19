import test from 'node:test';
import assert from 'node:assert/strict';
import {stagedEnv,stageGuard} from '../lib/atlas-verified/pages.mjs';
import {eligibility,verifiedAccountKey} from '../lib/atlas-verified/pilot-policy.mjs';
const slugs=['genopedia','innovator','customs','dentaloop','procad','homzdoctor'];
const origin='https://atlas-verified-staging.atlasworkbench.pages.dev';
const dbs=Object.fromEntries(slugs.map(t=>[t,{prepare(){throw Error('not used');}}]));
const config={ATLAS_PAGES_VERIFIED_STAGE:'atlas-invite-only',ATLAS_PAGES_VERIFIED_TENANTS:slugs.join(','),
 ATLAS_PAGES_VERIFIED_ORIGIN:origin,ATLAS_PAGES_VERIFIED_LIMIT_SECRET:'test-only-separate-secret-012345678900',
 ATLAS_ACCOUNTS_KV:{never:true}};
for(const slug of slugs){
 config['ATLAS_PREVIEW_DB_'+slug.toUpperCase()]=dbs[slug];
 config['ATLAS_PREVIEW_TESTERS_'+slug.toUpperCase()]=slug+'@example.invalid';
}
test('each of six account routes uses its own bindings and ignores the legacy database',async()=>{
 for(const slug of slugs){
  const env=stagedEnv(config,slug);
  assert.equal(env.PREVIEW_AUTH_DB,dbs[slug]);
  assert.equal(env.ATLAS_PREVIEW_ALLOWED_EMAILS,slug+'@example.invalid');
  assert.equal(env.ATLAS_ACCOUNTS_KV,undefined);
  assert.equal(eligibility(env,slug),true);
  assert.equal(eligibility(env,slugs.find(x=>x!==slug)),false);
  const router=stageGuard();
  const get=path=>router({request:new Request(origin+path),env:config});
  const settings=await get('/api/auth/firebase-preview?tenant='+slug);
  assert.deepEqual(await settings.json(),{tenant:slug,enabled:true});
  const page=await get('/preview-auth/?tenant='+slug);
  assert.equal(page.status,200);
  assert.match(await page.text(),new RegExp('preview-ui.mjs\\?tenant='+slug));
  const account=await get('/'+slug+'/verified-account/');
  assert.equal(account.status,401);
  assert.equal(account.headers.get('cache-control'),'no-store');
 }
 const keys=await Promise.all(slugs.map(t=>verifiedAccountKey({provider:'firebase',projectId:'fixture-project',subject:'same-user-on-all-tools'},t)));
 assert.equal(new Set(keys).size,6);
});
test('no fallback to another tenant, no accidental live activation, and individual disable works',async()=>{
 const router=stageGuard();
 const tests=[
  [origin+'/homzdoctor/verified-account/',{...config,ATLAS_PAGES_VERIFIED_TENANTS:'genopedia'}],
  [origin+'/homzdoctor/verified-account/?tenant=genopedia',config],
  [origin+'/preview-auth/?tenant=genopedia&tenant=innovator',config],
  [origin+'/api/auth/firebase-preview?tenant=not-a-tool',config],
  [origin+'/api/auth/firebase-preview?tenant=customs',{...config,ATLAS_PREVIEW_DB_CUSTOMS:undefined}],
  [origin+'/api/auth/firebase-preview?tenant=customs',{...config,ATLAS_PREVIEW_TESTERS_CUSTOMS:''}],
  ['https://atlasworkbench.pages.dev/preview-auth/?tenant=genopedia',config],
  ['https://atlasworkbench.pages.dev/preview-auth/?tenant=genopedia',{...config,ATLAS_PAGES_VERIFIED_ORIGIN:'https://atlasworkbench.pages.dev'}],
 ];
 for(const [url,env] of tests)assert.equal((await router({request:new Request(url),env})).status,404,url);
});
test('server accepts each tool’s own test session and rejects the same browser session on all other tools',async()=>{
 const tokens=Object.fromEntries(slugs.map((t,i)=>[t,String(i+1).repeat(64)]));
 const hashes=Object.fromEntries(await Promise.all(slugs.map(async t=>[t,Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(tokens[t]))).toString('hex')])));
 const env={...config};
 for(const slug of slugs)env['ATLAS_PREVIEW_DB_'+slug.toUpperCase()]={prepare(){return {bind(tenant,hash){return {first:async()=>tenant===slug&&hash===hashes[slug]?{account_key:'fixture-never-printed'}:null};}};}};
 const router=stageGuard();
 for(const session of slugs)for(const destination of slugs){
  const request=new Request(origin+'/'+destination+'/verified-account/',{headers:{Cookie:'atlas_verified_'+session+'='+tokens[session]}});
  const r=await router({request,env});
  assert.equal(r.status,session===destination?200:401);
  const body=await r.text();
  assert.doesNotMatch(body,/fixture-never-printed/);
  if(['dentaloop','homzdoctor','procad'].includes(destination))assert.doesNotMatch(body,new RegExp('href="/'+destination+'/'));
 }
});
