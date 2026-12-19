import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {recheckFirebaseSession,previewProviderSealer} from '../lib/atlas-verified/provider-session-check.mjs';
import {verifiedAccountKey} from '../lib/atlas-verified/pilot-policy.mjs';
import {previewSessions} from '../lib/atlas-verified/preview-sessions.mjs';
const rawA='synthetic-credential-for-account-A', rawB='synthetic-credential-for-account-B';
const testKey='test_project_api_key_fixture', projectId='fixture-project', tenant='genopedia';
const testSeal='a5'.repeat(32);
const account=subject=>verifiedAccountKey({provider:'firebase',projectId,subject},tenant);
test('server verifies scoped identity on the official endpoint and fails closed on provider outage',async()=>{
 const input={refresh:rawA,projectId,webApiKey:testKey,tenant,accountKey:await account('A')};
 for(const [http,json,status] of [
  [200,{project_id:projectId,user_id:'A',refresh_token:rawA},'valid'],
  [200,{project_id:projectId,user_id:'B',refresh_token:rawB},'revoked'],
  [200,{project_id:'unrelated-project',user_id:'A',refresh_token:rawA},'unavailable'],
  [400,{error:{message:'TOKEN_EXPIRED'}},'revoked'],[400,{error:{message:'API key not valid'}},'unavailable'],
  [429,{},'unavailable'],[302,{},'unavailable'],[503,{},'unavailable']
 ]){
  const hit=await recheckFirebaseSession({...input,providerFetch:async(url,init)=>{
   assert.equal(new URL(url).origin,'https://securetoken.googleapis.com');assert.equal(init.redirect,'manual');
   assert.equal(new URLSearchParams(init.body).get('refresh_token'),rawA);return Response.json(json,{status:http});
  }});
  assert.equal(hit.status,status);
 }
});
test('encrypted refresh capability is bound to a session and rollout refuses old cookies without provider proof',async()=>{
 const s=await previewProviderSealer(testSeal);
 const scope=[tenant,'f'.repeat(64),await account('A')];
 const sealed=await s.seal(rawA,scope);
 assert.ok(!sealed.includes(rawA));assert.equal(await s.open(sealed,scope),rawA);
 await assert.rejects(s.open(sealed,[tenant,'e'.repeat(64),scope[2]]));
 await assert.rejects(s.open(sealed,[tenant,scope[1],await account('B')]));
});
test('revoked A is denied before re-login; provider outage is not a success; B and token rotation survive',async()=>{
 const sql=new DatabaseSync(':memory:');
 sql.exec('PRAGMA foreign_keys=ON');
 for(const name of ['preview-sessions.sql','provider-session-check.sql'])sql.exec(readFileSync(new URL('../lib/atlas-verified/'+name,import.meta.url),'utf8'));
 const db={prepare:q=>({bind:(...v)=>({first:()=>sql.prepare(q).get(...v),run:()=>sql.prepare(q).run(...v)})}),async batch(xs){sql.exec('BEGIN');try{const r=xs.map(x=>x.run());sql.exec('COMMIT');return r;}catch(e){sql.exec('ROLLBACK');throw e;}}};
 const p=await previewProviderSealer(testSeal);
 const req=c=>new Request('https://atlas-verified-staging.atlasworkbench.pages.dev',{headers:{cookie:c.split(';')[0]}});
 const old=await previewSessions(db).issue({tenant,key:await account('old'),identity:{validSince:0}});
 let revoked=false,outage=false,rotate=false;
 const s=previewSessions(db,{provider:{sealer:p,async check({refresh}){
   if(outage)return {status:'unavailable'};if(refresh===rawA&&revoked)return {status:'revoked'};
   return {status:'valid',refresh:rotate&&refresh===rawB?'new-synthetic-credential-for-account-B':refresh};
 }}});
 assert.equal(await s.lookup(req(old),tenant),null);
 const A=await s.issue({tenant,key:await account('A'),identity:{validSince:0},refreshToken:rawA});
 const B=await s.issue({tenant,key:await account('B'),identity:{validSince:0},refreshToken:rawB});
 assert.ok(!A.includes(rawA)&&!B.includes(rawB));
 const snapshots=sql.prepare('SELECT sealed FROM preview_session_provider').all();
 assert.ok(snapshots.every(x=>!x.sealed.includes(rawA)&&!x.sealed.includes(rawB)));
 assert.equal((await s.lookup(req(A),tenant)).accountKey,await account('A'));
 outage=true;await assert.rejects(s.lookup(req(A),tenant));outage=false;
 revoked=true;assert.equal(await s.lookup(req(A),tenant),null);
 rotate=true;assert.equal((await s.lookup(req(B),tenant)).accountKey,await account('B'));
 assert.equal(sql.prepare('SELECT count(*) AS n FROM preview_session_provider').get().n,1);
 await s.logout(req(B),tenant);
 assert.equal(sql.prepare('SELECT count(*) AS n FROM preview_session_provider').get().n,0);
});
test('numeric Secure Token project number requires successful Firebase lookup for the configured project and user',async()=>{
 const epoch=Math.floor(Date.now()/1000);
 const claim={iss:'https://securetoken.google.com/'+projectId,aud:projectId,sub:'A',exp:epoch+600,auth_time:epoch,
  firebase:{sign_in_provider:'password'}};
 const proof=c=>'fixture.'+Buffer.from(JSON.stringify(c)).toString('base64url')+'.signature';
 const key=await account('A');
 for(const [c,current,status,expectedCalls] of [[claim,{localId:'A',email:'a@example.invalid',emailVerified:true,validSince:epoch},'valid',2],
  [{...claim,aud:'fixture-foreign'},null,'revoked',1],
  [claim,{localId:'B',email:'b@example.invalid',emailVerified:true,validSince:epoch},'revoked',2],
  [claim,{localId:'A',email:'a@example.invalid',emailVerified:true,validSince:epoch+10},'revoked',2]]){
  let calls=0;
  const r=await recheckFirebaseSession({refresh:rawA,projectId,webApiKey:testKey,tenant,accountKey:key,providerFetch:async(url)=>{
   calls++;
   if(new URL(url).hostname==='securetoken.googleapis.com')return Response.json({project_id:'1234567890',user_id:'A',refresh_token:rawA,id_token:proof(c)});
   assert.equal(new URL(url).hostname,'identitytoolkit.googleapis.com');
   return Response.json({users:[current]});
  }});
  assert.equal(r.status,status);assert.equal(calls,expectedCalls);
 }
});
