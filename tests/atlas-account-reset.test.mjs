// The reset flow, for accounts. Same rules as the clinic's: one link, its hash stored, thirty
// minutes, single use, and every session everywhere stops when it is redeemed.
import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost as signup } from '../functions/api/auth/signup.js';
import { onRequestPost as signin } from '../functions/api/auth/signin.js';
import { onRequestGet as me } from '../functions/api/auth/me.js';
import { onRequestGet as resetGet, onRequestPost as resetPost } from '../functions/api/auth/reset.js';
import { issueAccountReset, sha256Hex } from '../functions/api/auth/_lib.mjs';

const BASE = 'https://atlasworkbench.pages.dev';
const person = { email: 'm@example.com', name: 'Mina', org: 'Atlas', password: 'a-long-password' };

function memKV() {
  const map = new Map();
  return {
    map,
    async get(k) { const e = map.get(k); if (!e) return null; if (e.exp && e.exp <= Date.now()) { map.delete(k); return null; } return e.value; },
    async put(k, v, o = {}) { map.set(k, { value: String(v), meta: o.metadata || null, exp: o.expirationTtl ? Date.now() + o.expirationTtl * 1000 : 0 }); },
    async delete(k) { map.delete(k); },
    async list({ prefix = '', limit = 1000 } = {}) { return { keys: [...map.keys()].filter((k) => k.startsWith(prefix)).slice(0, limit).map((name) => ({ name })), list_complete: true }; },
  };
}

const post = (path, body, cookie) => new Request(BASE + path, {
  method: 'POST',
  headers: { origin: BASE, 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
  body: JSON.stringify(body),
});
const get = (path, cookie) => new Request(BASE + path, { headers: cookie ? { cookie } : {} });
const cookieOf = (r) => String(r.headers.get('set-cookie') || '').split(';')[0];

async function signedUp() {
  const env = { ATLAS_ACCOUNTS_KV: memKV(), ATLAS_ACCOUNTS_DB: memDb(), ATLAS_SIGNUP_TENANTS: 'customs' };
  const created = await signup({ request: post('/api/auth/signup', { tenant: 'customs', ...person }), env });
  return { env, cookie: cookieOf(created) };
}

test('a reset sets a new password, and the old one stops working', async () => {
  const { env } = await signedUp();
  const { token } = await issueAccountReset(env, { email: person.email, reason: 'asked by email', issuedBy: 'Mina' });
  const redeemed = await resetPost({ request: post('/api/auth/reset', { token, password: 'a-brand-new-password' }), env });
  assert.equal(redeemed.status, 200);
  assert.equal((await redeemed.json()).signed_out_everywhere, true);

  const oldOne = await signin({ request: post('/api/auth/signin', { tenant: 'customs', email: person.email, password: person.password }), env });
  assert.equal(oldOne.status, 401, 'the old password is gone');
  const newOne = await signin({ request: post('/api/auth/signin', { tenant: 'customs', email: person.email, password: 'a-brand-new-password' }), env });
  assert.equal(newOne.status, 200, 'the new password works');
});

test('redeeming signs the account out of every site it was signed in to', async () => {
  const { env, cookie } = await signedUp();
  await signin({ request: post('/api/auth/signin', { tenant: 'procad', email: person.email, password: person.password }), env });
  const before = await (await me({ request: get('/api/auth/me?tenant=customs', cookie), env })).json();
  assert.equal(before.signed_in, true);

  const { token } = await issueAccountReset(env, { email: person.email, reason: 'locked out', issuedBy: 'Mina' });
  await resetPost({ request: post('/api/auth/reset', { token, password: 'a-brand-new-password' }), env });

  const after = await (await me({ request: get('/api/auth/me?tenant=customs', cookie), env })).json();
  assert.equal(after.signed_in, false, 'the session that existed before the reset is refused');
});

test('a link works once, and an expired one is refused', async () => {
  const { env } = await signedUp();
  const { token } = await issueAccountReset(env, { email: person.email, reason: 'asked', issuedBy: 'Mina' });
  assert.equal((await resetPost({ request: post('/api/auth/reset', { token, password: 'a-brand-new-password' }), env })).status, 200);
  const again = await resetPost({ request: post('/api/auth/reset', { token, password: 'another-long-password' }), env });
  assert.equal(again.status, 404);
  assert.equal((await again.json()).error, 'token_not_usable');

  const stale = await issueAccountReset(env, { email: person.email, reason: 'asked', issuedBy: 'Mina', now: Date.now() - 31 * 60 * 1000 });
  const expired = await resetPost({ request: post('/api/auth/reset', { token: stale.token, password: 'another-long-password' }), env });
  assert.equal(expired.status, 404);
  assert.equal((await expired.json()).error, 'token_expired');
});

test('a weak password does not burn the link', async () => {
  const { env } = await signedUp();
  const { token, hash } = await issueAccountReset(env, { email: person.email, reason: 'asked', issuedBy: 'Mina' });
  const weak = await resetPost({ request: post('/api/auth/reset', { token, password: 'short' }), env });
  assert.equal(weak.status, 400);
  assert.equal((await weak.json()).error, 'weak_password');
  const row = env.ATLAS_ACCOUNTS_DB.raw.prepare('SELECT used_at FROM reset_tokens WHERE token_hash = ?').get(hash);
  assert.ok(row && !row.used_at, 'the link still works: a weak password is refused before the token is spent');
  assert.equal((await resetPost({ request: post('/api/auth/reset', { token, password: 'a-brand-new-password' }), env })).status, 200);
});

test('a second outstanding link for the same account is cancelled', async () => {
  const { env } = await signedUp();
  const first = await issueAccountReset(env, { email: person.email, reason: 'asked', issuedBy: 'Mina' });
  const second = await issueAccountReset(env, { email: person.email, reason: 'asked again', issuedBy: 'Mina' });
  await resetPost({ request: post('/api/auth/reset', { token: second.token, password: 'a-brand-new-password' }), env });
  const stale = await resetPost({ request: post('/api/auth/reset', { token: first.token, password: 'another-long-password' }), env });
  assert.equal(stale.status, 404);
});

test('the token is never stored, and a GET cannot consume it', async () => {
  const { env } = await signedUp();
  const { token, hash } = await issueAccountReset(env, { email: person.email, reason: 'asked', issuedBy: 'Mina' });
  for (const [key, entry] of env.ATLAS_ACCOUNTS_KV.map) {
    assert.ok(!key.includes(token), 'a key holds the raw token');
    assert.ok(!String(entry.value).includes(token), 'a value holds the raw token');
  }
  assert.equal(hash, await sha256Hex(token));
  const scanned = await resetGet();
  assert.equal(scanned.status, 405);
  assert.equal((await scanned.json()).error, 'post_only');
});

test('an address with no account cannot be issued a link', async () => {
  const { env } = await signedUp();
  await assert.rejects(
    () => issueAccountReset(env, { email: 'nobody@example.com', reason: 'asked', issuedBy: 'Mina' }),
    /no account with that address/
  );
});

test('the owner link names a site, because there is no root account route', async () => {
  const { resetLink } = await import('../scripts/account-reset.mjs');
  assert.equal(resetLink('customs', 'tok'), 'https://atlasworkbench.pages.dev/customs/account/?reset=tok');
  assert.equal(resetLink('dentaloop', 'tok'), 'https://atlasworkbench.pages.dev/dentaloop/account/?reset=tok');
  assert.ok(!/^https:\/\/atlasworkbench\.pages\.dev\/account\//.test(resetLink('homzdoctor', 'tok')));
});

for (const failAudit of [false, true]) {
  test(`reset HTTP remains truthful when audit storage ${failAudit ? 'fails' : 'succeeds'}`, async () => {
    const { env, cookie } = await signedUp();
    const args = { email: person.email, reason: 'synthetic test', issuedBy: 'fixture' };
    const first = await issueAccountReset(env, args);
    const sibling = await issueAccountReset(env, args);
    const kv = env.ATLAS_ACCOUNTS_KV;
    const put = kv.put.bind(kv);
    kv.put = async (key, value, options) => {
      if (failAudit && key.includes(':reset.redeem:')) throw Error('synthetic audit quota');
      return put(key, value, options);
    };
    const password = 'fixture-brand-new-password';
    const result = await resetPost({ request: post('/api/auth/reset', { token: first.token, password }), env });
    assert.equal(result.status, 200);
    assert.equal(result.headers.get('set-cookie'), null);
    assert.deepEqual(await result.json(), { reset: true, email: person.email, signed_out_everywhere: true, audit_recorded: !failAudit });
    assert.equal((await resetPost({ request: post('/api/auth/reset', { token: sibling.token, password }), env })).status, 404);
    assert.equal((await (await me({ request: get('/api/auth/me?tenant=customs', cookie), env })).json()).signed_in, false);
    const login = (p) => signin({ request: post('/api/auth/signin', { tenant: 'customs', email: person.email, password: p }), env });
    assert.equal((await login(person.password)).status, 401);
    assert.equal((await login(password)).status, 200);
    assert.equal([...kv.map.keys()].filter((key) => key.includes(':reset.redeem:')).length, Number(!failAudit));
  });
}
