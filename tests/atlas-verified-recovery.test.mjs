import test from 'node:test';
import assert from 'node:assert/strict';
import { handlePreview } from '../lib/atlas-verified/preview-handler.mjs';
import { previewSessions } from '../lib/atlas-verified/preview-sessions.mjs';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

const host='https://atlas-verified-staging.atlasworkbench.pages.dev';
const address='holder@example.invalid';
const env={ATLAS_VERIFIED_LOGIN_STAGE:'isolated-preview',ATLAS_VERIFIED_LOGIN_TENANT:'genopedia',
 ATLAS_PREVIEW_ORIGIN:host,ATLAS_PREVIEW_ALLOWED_EMAILS:address,ATLAS_FIREBASE_WEB_API_KEY:'example_test_key_only'};
function reset(extra={},input={}) {
 const request=new Request(host+'/api/auth/firebase-preview',{method:'POST',
  headers:{Origin:host,'Content-Type':'application/json'},body:JSON.stringify({tenant:'genopedia',email:address,action:'reset',...input})});
 return handlePreview({request,env,readBody:req=>req.json(),reserveAttempt:async()=>true,
   beginScopedSession:async()=>{throw Error('Recovery never creates a session');},...extra});
}
test('recovery requests go only to the password reset provider endpoint and avoid account enumeration',async()=>{
 async function hit(status){
   const result=await reset({providerFetch:async(url,opts)=>{
    assert.equal(new URL(url).pathname,'/v1/accounts:sendOobCode');
    assert.deepEqual(JSON.parse(opts.body),{requestType:'PASSWORD_RESET',email:address});
    return Response.json(status===200?{email:address}:{error:{message:'EMAIL_NOT_FOUND'}},{status});
   }},{password:'should-not-leave-the-app'});
   assert.equal(result.status,202);
   assert.equal(result.headers.get('set-cookie'),null);
   return result.json();
 }
 assert.deepEqual(await hit(200), await hit(400));
 assert.deepEqual(await hit(400),{code:'reset_requested_if_eligible'});
});
test('recovery still rejects uninvited addresses and requests above the rate limit',async()=>{
 const providerFetch=async()=>{throw Error('must not run');};
 assert.equal((await reset({providerFetch},{email:'outside@example.invalid'})).status,403);
 assert.equal((await reset({providerFetch,reserveAttempt:async()=>false})).status,429);
});
test('verified sign-in after provider password change revokes only old sessions of that account and tenant',async()=>{
 const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');sql.exec(readFileSync(new URL('../lib/atlas-verified/preview-sessions.sql',import.meta.url),'utf8'));
 const db={prepare:q=>({bind:(...args)=>({first:()=>sql.prepare(q).get(...args),run:()=>sql.prepare(q).run(...args)})}),
 batch:xs=>{sql.exec('BEGIN');try{const r=xs.map(x=>x.run());sql.exec('COMMIT');return r;}catch(e){sql.exec('ROLLBACK');throw e;}}};
 let time=1800000000000;const session=previewSessions(db,{now:()=>time});
 const t='genopedia',k1='verified:'+'a'.repeat(64),k2='verified:'+'b'.repeat(64);
 const issue=(key,validSince=0)=>session.issue({tenant:t,key,identity:{validSince}});
 const a=(await issue(k1)).split(';')[0],b=(await issue(k2)).split(';')[0];time+=5000;
 // Regression: providers can omit the revocation time on the live path.
 const c=(await issue(k1,0)).split(';')[0];
 const req=cookie=>new Request(host,{headers:{cookie}});
 assert.equal(await session.lookup(req(a),t),null);
 assert.equal((await session.lookup(req(b),t)).accountKey,k2);
 assert.equal((await session.lookup(req(c),t)).accountKey,k1);
});
