// #155's two missing halves: a limiter that answers 429 with a Retry-After on the routes a person
// can guess at, and a bounded sweep that deletes the rows those routes have already stopped using.
// The limiter's key is the part that matters most: it must throttle a client, not an address, or it
// becomes a way to test which addresses exist and to lock a person out on purpose.
import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost as signup } from '../functions/api/auth/signup.js';
import { onRequestPost as signin } from '../functions/api/auth/signin.js';
import { onRequestPost as reset } from '../functions/api/auth/reset.js';
import { onRequestPost as verifyEmail } from '../functions/api/auth/verify-email.js';
import { onRequestPost as sweep } from '../functions/api/auth/sweep.js';
import { issueAccountReset, AUTH_LIMITS } from '../functions/api/auth/_lib.mjs';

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
const env = () => ({ATLAS_ACCOUNTS_KV: memKV(), ATLAS_ACCOUNTS_DB: memDb(), ATLAS_SIGNUP_TENANTS: 'innovator', ATLAS_OWNER_TOKEN: 'owner-token-fixture'});
const post = (path, body, {cookie, ip = '203.0.113.7', owner} = {}) => new Request(BASE + path, {
  method: 'POST',
  headers: {
    origin: BASE, 'content-type': 'application/json', 'cf-connecting-ip': ip,
    ...(cookie ? {cookie} : {}), ...(owner ? {'x-owner-token': owner} : {}),
  },
  body: JSON.stringify(body || {}),
});

test('sign-in answers 429 with a Retry-After once the window is spent', async () => {
  const e = env();
  await signup({request: post('/api/auth/signup', {tenant: 'innovator', email: 'limit@example.test', name: 'Limit', org: '', password}), env: e});
  let last;
  for (let i = 0; i < AUTH_LIMITS.signin.limit; i += 1) {
    last = await signin({request: post('/api/auth/signin', {tenant: 'innovator', email: 'limit@example.test', password: 'wrong-password-here'}), env: e});
    assert.equal(last.status, 401, 'a wrong password inside the window is still a 401');
  }
  const blocked = await signin({request: post('/api/auth/signin', {tenant: 'innovator', email: 'limit@example.test', password}), env: e});
  assert.equal(blocked.status, 429);
  const body = await blocked.clone().json();
  assert.equal(body.error, 'rate_limited');
  assert.match(body.message, /Wait \d+ seconds/);
  const retryAfter = Number(blocked.headers.get('retry-after'));
  assert.ok(retryAfter > 0 && retryAfter <= 600, 'a Retry-After a person can act on');
  assert.equal(blocked.headers.get('cache-control'), 'no-store');
});

test('the limiter keys on the client, not on the address being tried', async () => {
  const e = env();
  await signup({request: post('/api/auth/signup', {tenant: 'innovator', email: 'one@example.test', name: 'One', org: '', password}), env: e});
  for (let i = 0; i < AUTH_LIMITS.signin.limit; i += 1) {
    await signin({request: post('/api/auth/signin', {tenant: 'innovator', email: 'one@example.test', password: 'wrong-password-here'}), env: e});
  }
  /* A different address from the same client is still throttled: the counter follows the client. */
  const otherAddress = await signin({request: post('/api/auth/signin', {tenant: 'innovator', email: 'two@example.test', password: 'wrong-password-here'}), env: e});
  assert.equal(otherAddress.status, 429, 'the counter is the client, not the address');

  /* The same address from another client is not throttled: a person is never locked out by someone
     else failing their address. */
  const otherClient = await signin({request: post('/api/auth/signin', {tenant: 'innovator', email: 'one@example.test', password: 'wrong-password-here'}, {ip: '198.51.100.9'}), env: e});
  assert.equal(otherClient.status, 401, 'another client starts with its own window');
});

test('reset and verification answer 429 too', async () => {
  const e = env();
  const made = await signup({request: post('/api/auth/signup', {tenant: 'innovator', email: 'r@example.test', name: 'Reset', org: '', password}), env: e});
  assert.equal(made.status, 201, 'the account exists before the window is spent');
  const issued = await issueAccountReset(e, {email: 'r@example.test', reason: 'a link to spend in the test', issuedBy: 'test'});
  let last;
  for (let i = 0; i < AUTH_LIMITS.reset.limit; i += 1) {
    last = await reset({request: post('/api/auth/reset', {token: 'not-a-real-token', password: 'another-long-password'}), env: e});
    assert.equal(last.status, 404, 'a bad token inside the window is a 404');
  }
  const blocked = await reset({request: post('/api/auth/reset', {token: issued.token, password: 'another-long-password'}), env: e});
  assert.equal(blocked.status, 429, 'and the real link cannot be spent past the window');
  assert.ok(Number(blocked.headers.get('retry-after')) > 0);

  for (let i = 0; i < AUTH_LIMITS.verify.limit; i += 1) {
    await verifyEmail({request: post('/api/auth/verify-email', {token: 'not-a-real-token'}, {ip: '192.0.2.44'}), env: e});
  }
  const blockedVerify = await verifyEmail({request: post('/api/auth/verify-email', {token: 'not-a-real-token'}, {ip: '192.0.2.44'}), env: e});
  assert.equal(blockedVerify.status, 429);
  assert.ok(Number(blockedVerify.headers.get('retry-after')) > 0);
});

test('the sweep deletes only expired rows, and only for the owner', async () => {
  const e = env();
  const db = e.ATLAS_ACCOUNTS_DB;
  const past = new Date(Date.now() - 3600_000).toISOString();
  const future = new Date(Date.now() + 3600_000).toISOString();
  db.raw.prepare('INSERT INTO sessions (sid_hash,tenant,user_id,epoch,created_at,last_seen,revoked_at,expires_at) VALUES (?,?,?,?,?,?,?,?)').run('gone', 'innovator', 'u1', 0, past, past, null, past);
  db.raw.prepare('INSERT INTO sessions (sid_hash,tenant,user_id,epoch,created_at,last_seen,revoked_at,expires_at) VALUES (?,?,?,?,?,?,?,?)').run('live', 'innovator', 'u1', 0, future, future, null, future);
  db.raw.prepare('INSERT INTO reset_tokens (token_hash,user_id,email,issued_by,reason,issued_at,expires_at,used_at) VALUES (?,?,?,?,?,?,?,NULL)').run('oldtoken', 'u1', 'x@example.test', 'test', 'expired on purpose', past, past);
  db.raw.prepare('INSERT INTO auth_limits (key_hash,window_start,count) VALUES (?,?,?)').run('spent', past, 9);

  const refused = await sweep({request: post('/api/auth/sweep', {}), env: e});
  assert.equal(refused.status, 403, 'no owner token, no sweep');

  const done = await sweep({request: post('/api/auth/sweep', {}, {owner: 'owner-token-fixture'}), env: e});
  assert.equal(done.status, 200);
  const body = await done.json();
  assert.equal(body.deleted.sessions, 1);
  assert.equal(body.deleted.resetTokens, 1);
  assert.equal(body.deleted.attempts, 1);
  assert.equal(body.done, true);
  assert.equal(db.raw.prepare('SELECT count(*) AS c FROM sessions').get().c, 1, 'the live session stays');
  assert.equal(db.raw.prepare('SELECT count(*) AS c FROM reset_tokens').get().c, 0);
});

test('the sweep is bounded: a backlog drains over calls instead of in one unbounded delete', async () => {
  const e = env();
  const db = e.ATLAS_ACCOUNTS_DB;
  const past = new Date(Date.now() - 3600_000).toISOString();
  const insert = db.raw.prepare('INSERT INTO sessions (sid_hash,tenant,user_id,epoch,created_at,last_seen,revoked_at,expires_at) VALUES (?,?,?,?,?,?,?,?)');
  /* Twenty batches of five hundred is the ceiling for one call, so a backlog of ten thousand and
     one drains in two calls rather than in one unbounded delete. */
  for (let i = 0; i < 10001; i += 1) insert.run('s' + i, 'innovator', 'u1', 0, past, past, null, past);
  const first = await (await sweep({request: post('/api/auth/sweep', {}, {owner: 'owner-token-fixture'}), env: e})).json();
  assert.equal(first.deleted.sessions, 10000, 'one call deletes at most its ceiling');
  assert.equal(first.done, false, 'and says there is more');
  const second = await (await sweep({request: post('/api/auth/sweep', {}, {owner: 'owner-token-fixture'}), env: e})).json();
  assert.equal(second.deleted.sessions, 1);
  assert.equal(second.done, true);
});
