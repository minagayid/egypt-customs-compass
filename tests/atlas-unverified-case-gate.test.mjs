// A case is the one write that puts a row in front of another person, so it is the one write an
// account has to have a confirmed address for. Everything else an account does is its own
// business: the point of this file is that the gate is exactly one route wide, because a wider
// gate would refuse the owner his own product on the morning it ships.
import { markVerified, memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost as signup } from '../functions/api/auth/signup.js';
import { onRequestPost as signin } from '../functions/api/auth/signin.js';
import { onRequestGet as me } from '../functions/api/auth/me.js';
import { onRequestPost as event } from '../functions/api/auth/event.js';
import { onRequestPost as role } from '../functions/api/auth/role.js';
import { onRequestPost as del } from '../functions/api/auth/delete.js';
import { onRequestPost as casePost } from '../functions/api/dentaloop/case.js';

const BASE = 'https://atlasworkbench.pages.dev';
function memKV() {
  const map = new Map();
  return {
    async get(k) { return map.has(k) ? map.get(k) : null; },
    async put(k, v) { map.set(k, String(v)); },
    async delete(k) { map.delete(k); },
    async list({prefix = '', limit = 1000} = {}) { return {keys: [...map.keys()].filter((k) => k.startsWith(prefix)).slice(0, limit).map((name) => ({name})), list_complete: true}; },
  };
}
const env = () => ({ATLAS_ACCOUNTS_KV: memKV(), ATLAS_ACCOUNTS_DB: memDb(), ATLAS_SIGNUP_TENANTS: 'dentaloop'});
const post = (path, body, cookie) => new Request(BASE + path, {
  method: 'POST', headers: {origin: BASE, 'content-type': 'application/json', ...(cookie ? {cookie} : {})}, body: JSON.stringify(body || {}),
});
const cookieOf = (r) => String(r.headers.get('set-cookie') || '').split(';')[0];
const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const order = (lab) => ({
  dentist: 'Dr A', practice: 'Clinic A', contact: 'clinic@example.invalid', attested: true,
  lab, sent: day(0), due: day(14), appointment: '', urgency: 'routine', indication: 'crown',
  units: [{fdi: 11, role: 'unit'}, {fdi: 12, role: 'unit'}], material: 'zirconia',
  substitution: 'ask_first', shade_system: 'vita_classical', shade: 'A2', stage: 'final',
  enclosures: ['scan'], delivery: 'pickup', delivery_address: '',
  conditional: {margin: '1.0', thickness: '1.5', contacts: 'light', occlusion: 'even'},
  case_teeth: [11, 12], versions: [],
});

async function signUpClinic(e, address) {
  const res = await signup({request: post('/api/auth/signup', {tenant:'dentaloop', email:address, name:'Clinic', password:'a-long-password', role:'clinic'}), env: e});
  assert.equal(res.status, 201);
  return cookieOf(res);
}

test('an unconfirmed address cannot file a case, and the refusal says what would fix it', async () => {
  const e = env();
  const cookie = await signUpClinic(e, 'unconfirmed@clinic.test');
  const refused = await casePost({request: post('/api/dentaloop/case', {lab:{name:'Nile Dental Lab'}, order: order('Nile Dental Lab')}, cookie), env: e});
  assert.equal(refused.status, 403);
  const body = await refused.json();
  assert.equal(body.code, 'address_unconfirmed');
  assert.match(body.message, /not confirmed yet/);
  assert.match(body.message, /cannot send mail yet/, 'it says what confirming it would take');
  assert.equal(e.ATLAS_ACCOUNTS_DB.raw.prepare('SELECT count(*) AS c FROM users WHERE verified_at IS NOT NULL').get().c, 0);
});

test('a confirmed address files a case, and the queue names it', async () => {
  const e = env();
  const cookie = await signUpClinic(e, 'confirmed@clinic.test');
  assert.equal(markVerified(e.ATLAS_ACCOUNTS_DB, 'confirmed@clinic.test'), 1);
  const posted = await casePost({request: post('/api/dentaloop/case', {lab:{name:'Nile Dental Lab'}, order: order('Nile Dental Lab')}, cookie), env: e});
  assert.equal(posted.status, 200);
  const body = await posted.json();
  assert.equal(body.ok, true);
  assert.ok(body.invite && body.invite.token, 'the first case to a new lab mints its claim link');
});

test('the gate is one route wide: an unconfirmed account still uses everything else', async () => {
  const e = env();
  const cookie = await signUpClinic(e, 'owner@example.test');

  const who = await (await me({request: new Request(BASE + '/api/auth/me?tenant=dentaloop', {headers: {cookie}}), env: e})).json();
  assert.equal(who.signed_in, true, 'its own page');
  assert.equal(who.verified, false);

  const usage = await event({request: post('/api/auth/event', {tenant:'dentaloop', kind:'case'}, cookie), env: e});
  assert.equal(usage.status, 201, 'its usage events');

  const chosen = await role({request: post('/api/auth/role', {tenant:'dentaloop', role:'clinic'}, cookie), env: e});
  assert.ok([200, 409].includes(chosen.status), 'its own side: 200 when it changes, 409 when it already is that');

  const signInAgain = await signin({request: post('/api/auth/signin', {tenant:'dentaloop', email:'owner@example.test', password:'a-long-password'}), env: e});
  assert.equal(signInAgain.status, 200, 'signing in is not gated');

  const gone = await del({request: post('/api/auth/delete', {tenant:'dentaloop', confirm:'delete', password:'a-long-password'}, cookie), env: e});
  assert.equal(gone.status, 200, 'and it can still delete itself');
});

test('the owner\'s own confirmed address keeps every use, including filing a case', async () => {
  const e = env();
  const cookie = await signUpClinic(e, 'minagayid@gmail.com');
  markVerified(e.ATLAS_ACCOUNTS_DB, 'minagayid@gmail.com');
  const who = await (await me({request: new Request(BASE + '/api/auth/me?tenant=dentaloop', {headers: {cookie}}), env: e})).json();
  assert.equal(who.verified, true);
  const posted = await casePost({request: post('/api/dentaloop/case', {lab:{name:'Owner Lab'}, order: order('Owner Lab')}, cookie), env: e});
  assert.equal(posted.status, 200, 'nothing the owner does is refused');
});
