// The narrower half of dot's row-identity finding: not the promotion path, but a D1 session row
// that already exists and whose user_id is not the cookie's subject. The harm is the same one the
// whole night has been about - one account's action reaching another account's session - so the
// test is about the other person, not about the mismatch.
import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost as signup } from '../functions/api/auth/signup.js';
import { onRequestPost as del } from '../functions/api/auth/delete.js';
import { sessionFor, sha256Hex } from '../functions/api/auth/_lib.mjs';

const BASE = 'https://atlasworkbench.pages.dev';
const password = 'a-long-password-fixture';

function memKV() {
  const map = new Map();
  return {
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

test('a D1 row whose user_id is not the cookie\'s subject is refused, and the other person\'s session survives a deletion', async () => {
  const e = env();
  const a = await signedIn(e, 'rowa@example.test');
  const b = await signedIn(e, 'rowb@example.test');
  const claims = claimsOf(a.cookie);
  /* An existing row, repointed at the other account: the shape any write that gets the identity
     wrong would leave behind. */
  e.ATLAS_ACCOUNTS_DB.raw.prepare('UPDATE sessions SET user_id = ? WHERE sid_hash = ?')
    .run(b.id, await sha256Hex(claims.sid));
  assert.equal(await resolves(e, a.cookie), null, 'a session that cannot say whose it is is not a session');

  /* The harm: B must be untouched by anything A does. */
  assert.ok(await resolves(e, b.cookie), 'B is signed in');
  const gone = await del({request: post('/api/auth/delete', {tenant: 'innovator', confirm: 'delete', password}, b.cookie), env: e});
  assert.equal(gone.status, 200, 'and B can delete their own account');
  assert.equal(e.ATLAS_ACCOUNTS_DB.raw.prepare('SELECT count(*) AS c FROM users WHERE id = ?').get(a.id).c, 1, 'A still exists, untouched by B\'s deletion');
  assert.ok(await resolves(e, a.cookie) === null, 'and the repointed session still resolves to nobody');
});
