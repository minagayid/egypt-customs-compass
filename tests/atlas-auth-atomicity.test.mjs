// One winner, every time.
//
// KV could not do this: two redemptions of one reset link both read an unused token and both
// succeeded, and a refresh in flight could write over a logout. Both are single conditional writes
// in D1 now, and the row count is the answer. These tests fire the operations at each other; the
// store's conditional write is what makes the outcome the same whatever the interleaving is, which
// is why the assertion is on the outcome rather than on the order.
import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost as signup } from '../functions/api/auth/signup.js';
import { issueAccountReset, redeemAccountReset } from '../functions/api/auth/_lib.mjs';

const BASE = 'https://atlasworkbench.pages.dev';

function memKV() {
  const map = new Map();
  return {
    map,
    async get(k) { const e = map.get(k); if (!e) return null; if (e.exp && e.exp <= Date.now()) { map.delete(k); return null; } return e.value; },
    async put(k, v, o = {}) { map.set(k, { value: String(v), exp: o.expirationTtl ? Date.now() + o.expirationTtl * 1000 : 0 }); },
    async delete(k) { map.delete(k); },
    async list({ prefix = '', limit = 1000 } = {}) { return { keys: [...map.keys()].filter((k) => k.startsWith(prefix)).slice(0, limit).map((name) => ({ name })), list_complete: true }; },
  };
}

const env = () => ({ ATLAS_ACCOUNTS_KV: memKV(), ATLAS_ACCOUNTS_DB: memDb(), ATLAS_SIGNUP_TENANTS: 'customs' });
const post = (path, body) => new Request(BASE + path, {
  method: 'POST', headers: { origin: BASE, 'content-type': 'application/json' }, body: JSON.stringify(body),
});
const person = { email: 'mina@example.com', name: 'Mina', password: 'a-long-password' };

async function withReset() {
  const e = env();
  const created = await signup({ request: post('/api/auth/signup', { tenant: 'customs', ...person }), env: e });
  assert.equal(created.status, 201);
  const issued = await issueAccountReset(e, { email: person.email, reason: 'asked', by: 'Mina', issuedBy: 'Mina' });
  return { e, token: issued.token };
}

test('two redemptions of one link: exactly one wins, and the loser is told the link cannot be used', async () => {
  const { e, token } = await withReset();
  const [a, b] = await Promise.all([
    redeemAccountReset(e, { token, password: 'first-new-password' }),
    redeemAccountReset(e, { token, password: 'second-new-password' }),
  ]);
  const winners = [a, b].filter((r) => r.ok);
  assert.equal(winners.length, 1, 'one redemption, not two');
  const loser = [a, b].find((r) => !r.ok);
  assert.equal(loser.code, 'token_not_usable');
});

test('replaying the same link afterwards is refused', async () => {
  const { e, token } = await withReset();
  assert.equal((await redeemAccountReset(e, { token, password: 'a-brand-new-password' })).ok, true);
  const replay = await redeemAccountReset(e, { token, password: 'another-long-password' });
  assert.equal(replay.ok, false);
  assert.equal(replay.code, 'token_not_usable');
});

test('an expired link is refused as expired, not as used', async () => {
  const { e, token } = await withReset();
  const later = Date.now() + 31 * 60 * 1000;
  const result = await redeemAccountReset(e, { token, password: 'a-brand-new-password', now: later });
  assert.equal(result.ok, false);
  assert.equal(result.code, 'token_expired');
});

test('redeeming one link spends every other link the account has outstanding', async () => {
  const { e, token } = await withReset();
  const second = await issueAccountReset(e, { email: person.email, reason: 'asked again', issuedBy: 'Mina' });
  const redeemed = await redeemAccountReset(e, { token, password: 'a-brand-new-password' });
  assert.equal(redeemed.ok, true);
  assert.equal(redeemed.tokensCancelled, 1);
  const after = await redeemAccountReset(e, { token: second.token, password: 'another-long-password' });
  assert.equal(after.ok, false, 'the other link cannot be used afterwards');
});
