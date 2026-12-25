import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { provisionAccount } from '../scripts/account-create.mjs';
import { confirmAddress, ASSERTION } from '../scripts/account-verify.mjs';
import { findUserByEmail } from '../functions/api/auth/_lib.mjs';
import { onRequestPost as signin } from '../functions/api/auth/signin.js';
import { onRequestPost as casePost } from '../functions/api/dentaloop/case.js';

const BASE = 'https://atlasworkbench.pages.dev';
const password = 'unit-only-secret-fixture';
function memKV() {
  const map = new Map();
  return {
    async get(k) { return map.has(k) ? map.get(k) : null; },
    async put(k, v) { map.set(k, String(v)); },
    async delete(k) { map.delete(k); },
    async list({prefix = '', limit = 1000} = {}) { return {keys: [...map.keys()].filter((k) => k.startsWith(prefix)).slice(0, limit).map((name) => ({name})), list_complete: true}; },
  };
}

test('a dry run says what it would set and writes nothing', async () => {
  const db = memDb();
  await provisionAccount({db}, {email:'owner@example.test', name:'Owner', tenant:'dentaloop', role:'clinic'}, password);
  const result = await confirmAddress({db}, {email:'owner@example.test', reason:'the owner\'s own address', by:'Mina'});
  assert.equal(result.changed, false);
  assert.equal(result.verified_at, null);
  assert.ok(result.wouldSet);
  assert.equal((await findUserByEmail({ATLAS_ACCOUNTS_DB: db}, 'owner@example.test')).verified_at, null);
});

test('applying it is read back through the product lookup, and it is what filing a case needs', async () => {
  const db = memDb(), env = {ATLAS_ACCOUNTS_DB: db, ATLAS_ACCOUNTS_KV: memKV()};
  await provisionAccount({db}, {email:'owner@example.test', name:'Owner', tenant:'dentaloop', role:'clinic'}, password);
  const result = await confirmAddress({db}, {email:'owner@example.test', reason:'the owner\'s own address', by:'Mina'}, {apply:true});
  assert.equal(result.changed, true);
  const user = await findUserByEmail(env, 'owner@example.test');
  assert.equal(user.verified_at, result.verified_at);

  /* The same account that was refused before now files a case, through the real routes. */
  const signIn = await signin({request: new Request(BASE + '/api/auth/signin', {
    method:'POST', headers:{origin:BASE,'content-type':'application/json'},
    body: JSON.stringify({tenant:'dentaloop', email:'owner@example.test', password}),
  }), env});
  assert.equal(signIn.status, 200);
  const cookie = String(signIn.headers.get('set-cookie') || '').split(';')[0];
  const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0,10);
  const order = (lab) => ({dentist:'Dr A', practice:'Clinic A', contact:'clinic@example.invalid', attested:true,
    lab, sent:day(0), due:day(14), appointment:'', urgency:'routine', indication:'crown',
    units:[{fdi:11, role:'unit'},{fdi:12, role:'unit'}], material:'zirconia', substitution:'ask_first',
    shade_system:'vita_classical', shade:'A2', stage:'final', enclosures:['scan'], delivery:'pickup',
    delivery_address:'', conditional:{margin:'1.0', thickness:'1.5', contacts:'light', occlusion:'even'},
    case_teeth:[11,12], versions:[]});
  const posted = await casePost({request: new Request(BASE + '/api/dentaloop/case', {
    method:'POST', headers:{origin:BASE,'content-type':'application/json', cookie},
    body: JSON.stringify({lab:{name:'Nile Dental Lab'}, order: order('Nile Dental Lab')}),
  }), env});
  assert.equal(posted.status, 200);
});

test('it refuses an address with no account, a missing reason, and a second run on a confirmed one', async () => {
  const db = memDb();
  await provisionAccount({db}, {email:'owner@example.test', name:'Owner', tenant:'dentaloop', role:'clinic'}, password);
  await assert.rejects(confirmAddress({db}, {email:'nobody@example.test', reason:'a long enough reason', by:'Mina'}), /No account with that address/);
  await assert.rejects(confirmAddress({db}, {email:'owner@example.test', reason:'short', by:'Mina'}), /--reason/);
  await confirmAddress({db}, {email:'owner@example.test', reason:'the owner\'s own address', by:'Mina'}, {apply:true});
  const again = await confirmAddress({db}, {email:'owner@example.test', reason:'the owner\'s own address', by:'Mina'}, {apply:true});
  assert.equal(again.changed, false);
  assert.ok(again.verified_at, 'the existing timestamp is reported rather than overwritten');
});

test('the assertion is written down, not implied', () => {
  assert.match(ASSERTION, /not a proof of ownership/);
  assert.match(ASSERTION, /owner's own address, where the owner has stated that address as their own, and never for a third party/);
});
