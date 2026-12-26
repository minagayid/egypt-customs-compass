// The three failures that survived the first four fixes, each pinned by a test that fails without
// them. Two are about a fact that has to outlive the thing it is written on - a session's identity,
// and a revocation - and one is about an answer that must not contradict what the store did.
import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost as signup } from '../functions/api/auth/signup.js';
import { onRequestPost as signin } from '../functions/api/auth/signin.js';
import { onRequestPost as signout } from '../functions/api/auth/signout.js';
import { onRequestPost as reset } from '../functions/api/auth/reset.js';
import { onRequestPost as del } from '../functions/api/auth/delete.js';
import { issueAccountReset, sessionFor, sha256Hex } from '../functions/api/auth/_lib.mjs';

const BASE = 'https://atlasworkbench.pages.dev';
const password = 'a-long-password-fixture';

function memKV() {
  const map = new Map();
  return {
    map,
    async get(k) { return map.has(k) ? map.get(k) : null; },
    async put(k, v) { map.set(k, String(v)); },
    async delete(k) { map.delete(k); },
    async list({prefix = '', limit = 1000} = {}) { return {keys: [...map.keys()].filter((k) => k.startsWith(prefix)).slice(0, limit).map((name) => ({name})), list_complete: true}; },
  };
}
const env = () => ({ATLAS_ACCOUNTS_KV: memKV(), ATLAS_ACCOUNTS_DB: memDb(), ATLAS_SIGNUP_TENANTS: 'innovator'});
const post = (path, body, cookie) => new Request(BASE + path, {
  method: 'POST', headers: {origin: BASE, 'content-type': 'application/json', ...(cookie ? {cookie} : {})}, body: JSON.stringify(body || {}),
});
const cookieOf = (r) => String(r.headers.get('set-cookie') || '').split(';')[0];
const claimsOf = (cookie) => {
  const payload = cookie.slice(cookie.indexOf('=') + 1).split('.')[0];
  return JSON.parse(Buffer.from(payload.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
};
const resolves = (e, cookie) => sessionFor(e, new Request(BASE + '/api/auth/me?tenant=innovator', {headers: {cookie}}), 'innovator');
async function signedIn(e, address) {
  const res = await signup({request: post('/api/auth/signup', {tenant: 'innovator', email: address, name: address, org: '', password}), env: e});
  assert.equal(res.status, 201);
  return {cookie: cookieOf(res), id: e.ATLAS_ACCOUNTS_DB.raw.prepare('SELECT id FROM users WHERE email = ?').get(address).id};
}

test('a session whose row names one account and whose cookie names another is refused, and deleting the first account leaves the second person\'s session alone', async () => {
  const e = env();
  const a = await signedIn(e, 'first@example.test');
  /* A second session for the same account, so the first can be broken without signing A out. */
  const again = await signin({request: post('/api/auth/signin', {tenant: 'innovator', email: 'first@example.test', password}), env: e});
  assert.equal(again.status, 200);
  const aSecond = cookieOf(again);
  const b = await signedIn(e, 'second@example.test');

  /* The shape the promotion path used to accept: a pre-move KV record naming account B, presented
     with a cookie whose subject is account A. */
  const claims = claimsOf(a.cookie);
  e.ATLAS_ACCOUNTS_DB.raw.prepare('DELETE FROM sessions WHERE sid_hash = ?').run(await sha256Hex(claims.sid));
  await e.ATLAS_ACCOUNTS_KV.put('session:innovator:' + claims.sid, JSON.stringify({user_id: b.id, created_at: new Date().toISOString(), last_seen: new Date().toISOString()}));
  assert.equal(await resolves(e, a.cookie), null, 'a session that cannot say whose it is is not a session');

  /* The harm, tested as the harm: B's session must survive A's deletion. Mina's rule is that one
     account's action never reaches another account's data. */
  assert.ok(await resolves(e, b.cookie), 'B is signed in before the deletion');
  assert.ok(await resolves(e, aSecond), 'and A still has their own session');
  const gone = await del({request: post('/api/auth/delete', {tenant: 'innovator', confirm: 'delete', password}, aSecond), env: e});
  assert.equal(gone.status, 200);
  assert.ok(await resolves(e, b.cookie), 'B is still signed in after A deleted their account');
  assert.equal(e.ATLAS_ACCOUNTS_DB.raw.prepare('SELECT count(*) AS c FROM sessions WHERE user_id = ?').get(b.id).c, 1, 'and B\'s session row is untouched');
  assert.equal(e.ATLAS_ACCOUNTS_DB.raw.prepare('SELECT count(*) AS c FROM users WHERE id = ?').get(a.id).c, 0);
});

test('signing out a pre-move session writes a tombstone, so the revocation outlives the key it revokes', async () => {
  const e = env();
  const a = await signedIn(e, 'premove@example.test');
  const claims = claimsOf(a.cookie);
  e.ATLAS_ACCOUNTS_DB.raw.prepare('DELETE FROM sessions').run();
  await e.ATLAS_ACCOUNTS_KV.put('session:innovator:' + claims.sid, JSON.stringify({user_id: a.id, created_at: new Date().toISOString(), last_seen: new Date().toISOString()}));
  /* KV down, so the key cannot be deleted: before the tombstone, that left the session alive. */
  const realDelete = e.ATLAS_ACCOUNTS_KV.delete.bind(e.ATLAS_ACCOUNTS_KV);
  e.ATLAS_ACCOUNTS_KV.delete = async () => { throw new Error('KV unavailable'); };
  const out = await signout({request: post('/api/auth/signout?tenant=innovator', null, a.cookie), env: e});
  assert.equal((await out.clone().json()).revoked, true, 'the sign-out says it revoked, because it did');
  e.ATLAS_ACCOUNTS_KV.delete = realDelete;

  assert.equal(await resolves(e, a.cookie), null, 'and the session stays dead even though the key is still there');
  assert.equal(await e.ATLAS_ACCOUNTS_KV.get('session:innovator:' + claims.sid) !== null, true, 'the key really is still there');
  const row = e.ATLAS_ACCOUNTS_DB.raw.prepare('SELECT revoked_at FROM sessions WHERE sid_hash IS NOT NULL').get();
  assert.ok(row && row.revoked_at, 'the tombstone is the row that outlives it');
});

test('a reset whose audit write fails still answers that the reset succeeded', async () => {
  const e = env();
  await signedIn(e, 'audit@example.test');
  const a = await issueAccountReset(e, {email: 'audit@example.test', reason: 'link for the audit failure case', issuedBy: 'test'});
  e.ATLAS_ACCOUNTS_KV.put = async () => { throw new Error('KV unavailable'); };
  const out = await reset({request: post('/api/auth/reset', {token: a.token, password: 'password-changed-anyway'}), env: e});
  assert.equal(out.status, 200, 'the answer matches what the store did');
  const body = await out.clone().json();
  assert.equal(body.reset, true);
  assert.equal(body.signed_out_everywhere, true);
  assert.ok(e.ATLAS_ACCOUNTS_DB.raw.prepare('SELECT reset_at FROM users').get().reset_at, 'the password really did change');
});
