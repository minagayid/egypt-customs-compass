import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {provisionAccount, cloudflareKV} from '../scripts/account-create.mjs';
import { findUserByEmail, getMembership, hashPassword, signupOpen } from '../functions/api/auth/_lib.mjs';

const sample = {email:'  REVIEWER@EXAMPLE.TEST ', name:'Technical reviewer', tenant:'dentaloop'};
const testPassword = 'unit-only-secret-fixture';
function fixture(failPrefix = null) {
  const map = new Map();
  const reads = [], writes = [];
  return {reads,writes,
    async has(key) {reads.push(key); return map.has(key);},
    async get(key) {reads.push(key); return map.get(key) ?? null;},
    async put(key, value) {
      if (failPrefix && key.startsWith(failPrefix)) throw new Error('fixture write failed');
      writes.push(key); map.set(key, value);
    },
    values: () => [...map.values()],
  };
}

test('owner-created account is discoverable by runtime email lookup, in one site only', async () => {
  const kv = fixture(), env = {ATLAS_ACCOUNTS_KV: kv, ATLAS_ACCOUNTS_DB: memDb()};
  const created = await provisionAccount(kv, sample, testPassword);
  assert.deepEqual(kv.writes.map(k => k.split(':')[0]), ['user','member','email']);
  const user = await findUserByEmail(env, 'reviewer@example.test');
  assert.equal(user.id, created.id);
  assert.equal(user.hash, await hashPassword(testPassword,user.salt,user.iterations));
  assert.ok(!kv.values().some(v => v.includes(testPassword)));
  assert.equal((await getMembership(env,'dentaloop',user.id)).role,'member');
  assert.equal(await getMembership(env,'customs',user.id),null);
  assert.equal(signupOpen(env),false);
});

test('an account with no password is written with no hash at all, and claims on Google', async () => {
  /* The claim rule reads an absent hash as "this account has no password". A hash of an empty
     password would be a real password and would refuse the claim, so the record must carry no
     hash field rather than an empty one. */
  const kv = fixture(), env = {ATLAS_ACCOUNTS_KV: kv, ATLAS_ACCOUNTS_DB: memDb()};
  const created = await provisionAccount(kv, {...sample, 'no-password':'true'}, undefined);
  const user = await findUserByEmail(env, 'reviewer@example.test');
  assert.equal(user.id, created.id);
  assert.equal('hash' in user, false);
  assert.equal('salt' in user, false);
  assert.deepEqual(kv.writes.map(k => k.split(':')[0]), ['user','member','email']);
});

test('duplicate address cannot change its account or silently create another membership', async () => {
  const kv=fixture();
  await provisionAccount(kv,sample,testPassword);
  await assert.rejects(provisionAccount(kv,{...sample,email:'reviewer@example.test',tenant:'customs'},testPassword),/already indexed/);
  assert.equal(kv.writes.length,3);
});

test('invalid tenant, overlong display label and invalid password fail before storage', async () => {
  const kv=fixture();
  await assert.rejects(provisionAccount(kv,{...sample,tenant:'unknown'},testPassword),/Invalid/);
  await assert.rejects(provisionAccount(kv,{...sample,name:'A'.repeat(121)},testPassword),/Invalid/);
  await assert.rejects(provisionAccount(kv,sample,'short'),/Password/);
  assert.equal(kv.writes.length + kv.reads.length,0);
});

test('interrupted member creation does not publish the email index', async () => {
  const kv=fixture('member:');
  await assert.rejects(provisionAccount(kv,sample,testPassword),/verify KV metadata/);
  assert.equal(kv.writes.length,1);
  assert.equal(await findUserByEmail({ATLAS_ACCOUNTS_KV: kv, ATLAS_ACCOUNTS_DB: memDb()},'reviewer@example.test'),null);
});

test('exact key listing distinguishes absence from incomplete or unauthorized storage', async () => {
  const auth={account:'a'.repeat(32),namespace:'b'.repeat(32),token:'unit-only'};
  const reply=(status,body)=>new Response(JSON.stringify(body),{status});
  const miss=cloudflareKV({...auth,request: async(url,opts)=>{
    assert.match(url,/\/keys\?limit=10&prefix=email%3Afixture$/);
    assert.equal(opts.method,'GET');
    return reply(200,{success:true,result:[],result_info:{cursor:''}});
  }});
  assert.equal(await miss.has('email:fixture'), false);
  const hit=cloudflareKV({...auth,request: async()=>reply(200,{success:true,result:[{name:'email:fixture'}]})});
  assert.equal(await hit.has('email:fixture'), true);
  const incomplete=cloudflareKV({...auth,request: async()=>reply(200,{success:true,result:[{name:'email:fixture-other'}],result_info:{cursor:'second-page'}})});
  await assert.rejects(incomplete.has('email:fixture'),/incomplete/);
  const wrong=cloudflareKV({...auth,request: async()=>reply(404,{errors:[{code:10009}]})});
  await assert.rejects(wrong.has('email:fixture'),/404/);
  const rejected=cloudflareKV({...auth,request: async () => reply(200,{success:false})});
  await assert.rejects(rejected.put('key','value'),/not confirmed/);
  const accepted=cloudflareKV({...auth,request: async (url, opts) => {
    assert.match(url,/\/values\/key%3Atest$/);
    assert.equal(opts.headers.Authorization,'Bearer unit-only');
    assert.equal(opts.redirect,'error');
    assert.equal(opts.body,'value');
    return reply(200,{success:true});
  }});
  await accepted.put('key:test','value');
});
