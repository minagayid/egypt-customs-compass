import assert from 'node:assert/strict';
import test from 'node:test';
import {verifiedProjectPage} from '../../lib/atlas-production/pages.mjs';
import {projectNames} from '../../lib/atlas-production/tenants.mjs';
const origin='https://atlasworkbench.pages.dev';
const tenants=Object.keys(projectNames), req=path=>new Request(origin+path);
const store=tenant=>({prepare(){return {all:async()=>({results:[{scope:'prod:'+tenant}]}),first:async()=>null};}});
const envFor=tenant=>{
 const tag=tenant.toUpperCase();
 return {ATLAS_SIGNUP_TENANTS:'off',ATLAS_PROD_FIREBASE_PROJECT_ID:'atlas-geno-live',
  ATLAS_PROD_FIREBASE_WEB_API_KEY:'s'.repeat(29),
  ['ATLAS_VERIFIED_PROD_'+tag]:'canary',
  ['ATLAS_PROD_'+tag+'_CANARY_EMAILS']:'fixture@example.test',
  ['ATLAS_PROD_AUTH_DB_'+tag]:store(tenant),
  ['ATLAS_PROD_FIREBASE_PROJECT_ID_'+tag]:'atlas-'+tenant+'-live',
  ['ATLAS_PROD_FIREBASE_WEB_API_KEY_'+tag]:'k'.repeat(29),
  ['ATLAS_PROD_SESSION_SEAL_'+tag]:'1'.repeat(64),
  ['ATLAS_PROD_RATE_SECRET_'+tag]:'2'.repeat(64)};
};
for(const tenant of tenants)test(tenant+' route has its own configured store, explicit rollout mode and account UI',async()=>{
 const tag=tenant.toUpperCase(), env=envFor(tenant), page='/'+tenant+'/verified-register/',api='/api/auth/verified/'+tenant;
 const run=verifiedProjectPage(tenant);
 const res=await run({request:req(page),env});
 assert.equal(res.status,200);
 assert.ok((await res.text()).includes(projectNames[tenant]));
 const ui=await (await run({request:req(page+'ui.mjs'),env})).text();
 assert.ok(ui.includes(api));
 assert.ok(ui.includes('const selected='));
 assert.ok(ui.includes(JSON.stringify({[tenant]:'/'+tenant+'/'})));
 assert.ok(!ui.includes('firebase-preview'));
 assert.equal((await run({request:req(api+'/me'),env})).status,200);
 assert.equal((await run({request:req(page),env:{...env,['ATLAS_VERIFIED_PROD_'+tag]:'off'}})).status,404);
 assert.equal((await run({request:req(page),env:{...env,['ATLAS_PROD_AUTH_DB_'+tag]:undefined}})).status,503);
 assert.equal((await run({request:req(page+'?tenant=genopedia'),env})).status,404);
 for(const other of tenants.filter(t=>t!==tenant))
   assert.equal((await run({request:req('/api/auth/verified/'+other+'/me'),env})).status,404);
});
