import { memDb } from './helpers/d1.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { randomBytes } from 'node:crypto';
import { onRequestPost as signup } from '../functions/api/auth/signup.js';
import { onRequestPost as signin } from '../functions/api/auth/signin.js';
import { onRequestGet as me } from '../functions/api/auth/me.js';
import { onRequestPost as logout } from '../functions/api/auth/signout.js';
import { onRequestGet as setup } from '../functions/api/auth/setup.js';
import { SIGNUP_ROLES } from '../functions/api/auth/_lib.mjs';

const origin = 'https://atlas-pilot.example.invalid';
const sites = ['customs','dentaloop','procad','homzdoctor','innovator','genopedia'];
function memory() {
  const records = new Map();
  return { records, async get(k){ return records.get(k) ?? null; },
    async put(k,v){ records.set(k,v); }, async delete(k){ records.delete(k); },
    async list({prefix='',limit=1000}={}){return {keys:[...records.keys()].filter(k=>k.startsWith(prefix)).slice(0,limit).map(name=>({name})),list_complete:true};} };
}
function req(endpoint,tenant,{body,cookie}={}) {
  return new Request(origin+'/api/auth/'+endpoint+'?tenant='+tenant, {
    method:body?'POST':'GET',headers:{origin,'content-type':'application/json',...(cookie?{cookie}:{})},
    ...(body?{body:JSON.stringify(body)}:{})
  });
}
const cookie = r => (r.headers.get('set-cookie')||'').split(';')[0];
for (const id of sites) test(id+' signup, sign-in, all five session boundaries and logout', async () => {
  const kv=memory(), env={ATLAS_ACCOUNTS_KV: kv, ATLAS_ACCOUNTS_DB: memDb(),ATLAS_SIGNUP_TENANTS:id};
  const address=id+'@atlas-pilot.example.invalid', password=randomBytes(20).toString('hex');
  // A site that offers more than one kind of account has to be told which one this is; a site that
  // offers one does not. Both answers come from the route's own table, so a site that grows a second
  // role is covered here without anyone remembering this line.
  const offered=SIGNUP_ROLES[id]||[];
  const body={tenant:id,email:address,password,name:'Atlas QA',...(offered.length>1?{role:offered[0]}:{})};
  for(const t of sites) assert.equal((await (await setup({env,request:req('setup',t)})).json()).signup,t===id);
  for(const t of sites.filter(t=>t!==id)) assert.equal((await signup({env,request:req('signup',t,{body:{...body,tenant:t}})})).status,403);
  assert.equal(kv.records.size,0);
  const created=await signup({env,request:req('signup',id,{body})});
  assert.equal(created.status,201);
  assert.match(created.headers.get('set-cookie'),/HttpOnly; Secure; SameSite=Lax/i);
  assert.equal((await signin({env,request:req('signin',id,{body:{...body,password:'bad-test-password'}})})).status,401);
  const signed=await signin({env,request:req('signin',id,{body})});
  assert.equal(signed.status,200);
  const c=cookie(signed);
  for(const t of sites) {
    const data=await (await me({env,request:req('me',t,{cookie:c})})).json();
    assert.equal(data.signed_in,t===id);
    assert.equal(data.email,t===id?address:undefined);
  }
  for (const t of sites.filter(t=>t!==id)) {
    const elsewhere=await signin({env,request:req('signin',t,{body:{...body,tenant:t}})});
    /* The password is right on every site, so every site signs the account in. What differs is
       the membership: a site that has not been joined says so in the body, and joining it is the
       person's own next action. The session is that site's own cookie. */
    assert.equal(elsewhere.status,200);
    const said=await elsewhere.json();
    assert.equal(said.signed_in,true);
    assert.equal(said.member,false);
    assert.match(cookie(elsewhere),new RegExp('^atlas_'+t+'='));
  }
  /* Only the two sites with roles carry a row; the four single-role sites carry none, so this
     asserts the account exists once and no second one was made. */
  assert.equal(env.ATLAS_ACCOUNTS_DB.raw.prepare('SELECT COUNT(*) AS n FROM users').get().n,1);
  assert.equal([...kv.records.values()].some(x=>String(x).includes(password)),false);
  assert.equal((await logout({env,request:req('signout',id,{body:{},cookie:c})})).status,200);
  assert.equal((await (await me({env,request:req('me',id,{cookie:c})})).json()).signed_in,false);
});
