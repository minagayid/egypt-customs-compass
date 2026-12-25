// The five failures dot found on top of the D1 move, each pinned by a test that fails on that
// commit. They are one family: a conditional write whose condition is not the whole condition, or
// a write that reports a state it did not produce.
import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost as signup } from '../functions/api/auth/signup.js';
import { onRequestPost as signin } from '../functions/api/auth/signin.js';
import { onRequestPost as signout } from '../functions/api/auth/signout.js';
import { onRequestPost as reset } from '../functions/api/auth/reset.js';
import { issueAccountReset, sessionFor } from '../functions/api/auth/_lib.mjs';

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
const env = () => ({ATLAS_ACCOUNTS_KV: memKV(), ATLAS_ACCOUNTS_DB: memDb(), ATLAS_SIGNUP_TENANTS: 'innovator,customs'});
const post = (path, body, cookie) => new Request(BASE + path, {
  method: 'POST', headers: {origin: BASE, 'content-type': 'application/json', ...(cookie ? {cookie} : {})}, body: JSON.stringify(body || {}),
});
const cookieOf = (r) => String(r.headers.get('set-cookie') || '').split(';')[0];
const person = {email: 'dots@example.test', name: 'Dot case', org: '', password};

async function signedIn(e, address = person.email) {
  const res = await signup({request: post('/api/auth/signup', {tenant: 'innovator', ...person, email: address}), env: e});
  assert.equal(res.status, 201);
  return cookieOf(res);
}
const resolves = (e, cookie, tenant = 'innovator') =>
  sessionFor(e, new Request(BASE + '/api/auth/me?tenant=' + tenant, {headers: {cookie}}), tenant);

test('two distinct reset links redeemed at the same moment: one wins and the other is refused', async () => {
  const e = env();
  await signedIn(e);
  const a = await issueAccountReset(e, {email: person.email, reason: 'first link for the race', issuedBy: 'test'});
  const b = await issueAccountReset(e, {email: person.email, reason: 'second link for the race', issuedBy: 'test'});
  const [ra, rb] = await Promise.all([
    reset({request: post('/api/auth/reset', {token: a.token, password: 'password-from-link-one'}), env: e}),
    reset({request: post('/api/auth/reset', {token: b.token, password: 'password-from-link-two'}), env: e}),
  ]);
  const answers = [ra.status, rb.status].sort();
  assert.deepEqual(answers, [200, 404], 'exactly one redemption may change the password');
  /* Whichever won, the account answers to exactly one of the two passwords, and the loser's
     password is not a way in. */
  const one = await signin({request: post('/api/auth/signin', {tenant: 'innovator', email: person.email, password: 'password-from-link-one'}), env: e});
  const two = await signin({request: post('/api/auth/signin', {tenant: 'innovator', email: person.email, password: 'password-from-link-two'}), env: e});
  assert.equal([one.status, two.status].filter((s) => s === 200).length, 1);
});

test('a reset whose password write fails hands the link back, and never leaves a live link on a changed password', async () => {
  const e = env();
  await signedIn(e);
  const a = await issueAccountReset(e, {email: person.email, reason: 'link for the rollback case', issuedBy: 'test'});
  const db = e.ATLAS_ACCOUNTS_DB, real = db.prepare.bind(db);
  db.prepare = (sql) => (/INSERT INTO users/.test(sql)
    ? {bind: () => ({run: async () => { throw new Error('store write failed'); }})}
    : real(sql));
  const failed = await reset({request: post('/api/auth/reset', {token: a.token, password: 'password-after-failure'}), env: e});
  assert.equal(failed.status, 500);
  db.prepare = real;
  assert.equal(db.raw.prepare('SELECT used_at FROM reset_tokens').get().used_at, null, 'the link is given back');
  const retry = await reset({request: post('/api/auth/reset', {token: a.token, password: 'password-after-failure'}), env: e});
  assert.equal(retry.status, 200, 'and it works on the next try');

  /* The dangerous half: a store that writes the password and then reports failure. The link must
     end spent, because a live link beside a changed password is worse than a lockout. */
  const e2 = env();
  await signedIn(e2);
  const b = await issueAccountReset(e2, {email: person.email, reason: 'link for the dangerous case', issuedBy: 'test'});
  const db2 = e2.ATLAS_ACCOUNTS_DB, real2 = db2.prepare.bind(db2);
  db2.prepare = (sql) => {
    if (!/INSERT INTO users/.test(sql)) return real2(sql);
    const st = real2(sql);
    return {bind: (...values) => ({run: async () => { await st.bind(...values).run(); throw new Error('reported failure after writing'); }})};
  };
  const muddled = await reset({request: post('/api/auth/reset', {token: b.token, password: 'password-written-then-failed'}), env: e2});
  assert.equal(muddled.status, 500);
  db2.prepare = real2;
  assert.ok(db2.raw.prepare('SELECT used_at FROM reset_tokens').get().used_at, 'the link stays spent when the password did change');
});

test('sign-out refuses a cookie whose signature does not verify', async () => {
  const e = env();
  const cookie = await signedIn(e);
  const name = cookie.split('=')[0];
  const [payload, signature] = cookie.slice(name.length + 1).split('.');
  const forged = name + '=' + payload + '.' + '0'.repeat(signature.length);
  const out = await signout({request: post('/api/auth/signout?tenant=innovator', null, forged), env: e});
  assert.equal((await out.clone().json()).revoked, false);
  assert.ok(await resolves(e, cookie), 'the real session is untouched');
});

test('sign-out on one site cannot revoke a session on another', async () => {
  const e = env();
  const cookie = await signedIn(e);
  const payload = cookie.slice(cookie.indexOf('=') + 1);
  /* The same payload under the other site's cookie name: without the tenant in the condition this
     is the shape that revoked another site's session. */
  const renamed = 'atlas_customs=' + payload;
  const out = await signout({request: post('/api/auth/signout?tenant=customs', null, renamed), env: e});
  assert.equal((await out.clone().json()).revoked, false);
  assert.ok(await resolves(e, cookie), 'the innovator session is still the person\'s');
});

test('sign-out reports the state it produced, in every case', async () => {
  const e = env();
  const cookie = await signedIn(e);
  const first = await signout({request: post('/api/auth/signout?tenant=innovator', null, cookie), env: e});
  const firstBody = await first.clone().json();
  assert.equal(firstBody.revoked, true, 'a real revocation says so');
  assert.equal(await resolves(e, cookie), null, 'and the session is gone');

  const second = await signout({request: post('/api/auth/signout?tenant=innovator', null, cookie), env: e});
  assert.equal((await second.clone().json()).revoked, false, 'a second press says nothing was revoked');

  /* The invariant behind the whole test: the answer and the state agree. The route used to answer
     revoked:false while the session died, which is the class of defect this file exists for. */
  const e2 = env();
  const alive = await signedIn(e2, 'second@example.test');
  const payload = alive.slice(alive.indexOf('=') + 1);
  const foreign = await signout({request: post('/api/auth/signout?tenant=customs', null, 'atlas_customs=' + payload), env: e2});
  const foreignBody = await foreign.clone().json();
  assert.equal(foreignBody.revoked, false);
  assert.ok(await resolves(e2, alive), 'revoked:false means the session is still there');
});

test('a promoted legacy session cannot be promoted a second time once its row is deleted', async () => {
  const e = env();
  const cookie = await signedIn(e);
  const payload = cookie.slice(cookie.indexOf('=') + 1).split('.')[0];
  const claims = JSON.parse(Buffer.from(payload.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
  const user = e.ATLAS_ACCOUNTS_DB.raw.prepare('SELECT id FROM users').get();
  const key = 'session:innovator:' + claims.sid;
  /* The shape a pre-move session had: a KV record and no D1 row. */
  await e.ATLAS_ACCOUNTS_KV.put(key, JSON.stringify({user_id: user.id, created_at: new Date().toISOString(), last_seen: new Date().toISOString()}));
  e.ATLAS_ACCOUNTS_DB.raw.prepare('DELETE FROM sessions').run();

  assert.ok(await resolves(e, cookie), 'the migration path still lets a pre-move session in');
  assert.equal(await e.ATLAS_ACCOUNTS_KV.get(key), null, 'and the KV record is not left behind to be promoted again');

  /* Revoke by deleting the row, the way any cleanup would, and the session must stay dead. */
  e.ATLAS_ACCOUNTS_DB.raw.prepare('DELETE FROM sessions').run();
  assert.equal(await resolves(e, cookie), null, 'a deleted row is not a session that comes back');
});
