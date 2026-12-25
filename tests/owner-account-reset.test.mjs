import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { provisionAccount } from '../scripts/account-create.mjs';
import { issueReset, resetLink } from '../scripts/account-reset.mjs';
import { onRequestPost as reset } from '../functions/api/auth/reset.js';
import { onRequestPost as signin } from '../functions/api/auth/signin.js';

const BASE = 'https://atlasworkbench.pages.dev';
const oldPassword = 'unit-only-secret-fixture';
const newPassword = 'another-unit-only-fixture';

function memKV() {
  const map = new Map();
  return {
    async get(k) { return map.has(k) ? map.get(k) : null; },
    async put(k, v) { map.set(k, String(v)); },
    async delete(k) { map.delete(k); },
    async list({prefix = '', limit = 1000} = {}) { return {keys: [...map.keys()].filter((k) => k.startsWith(prefix)).slice(0, limit).map((name) => ({name})), list_complete: true}; },
  };
}
const post = (path, body) => new Request(BASE + path, {
  method: 'POST', headers: {origin: BASE, 'content-type': 'application/json'}, body: JSON.stringify(body),
});

test('a link issued by the owner script is redeemed by the route, and the old password stops working', async () => {
  const db = memDb(), env = {ATLAS_ACCOUNTS_DB: db, ATLAS_ACCOUNTS_KV: memKV()};
  const created = await provisionAccount({db}, {email:'reset@example.test', name:'Locked out', tenant:'homzdoctor'}, oldPassword);

  const issued = await issueReset({db, kv: memKV()}, {email:'reset@example.test', tenant:'homzdoctor', reason:'asked by email', by:'Mina'});
  assert.equal(issued.userId, created.id);
  assert.match(resetLink('homzdoctor', issued.token), /^https:\/\/atlasworkbench\.pages\.dev\/homzdoctor\/account\/\?reset=/);
  assert.equal(db.raw.prepare('SELECT count(*) AS c FROM reset_tokens').get().c, 1, 'the token row is where the route looks for it');

  const redeemed = await reset({request: post('/api/auth/reset', {token: issued.token, password: newPassword}), env});
  assert.equal(redeemed.status, 200);
  assert.equal((await redeemed.json()).signed_out_everywhere, true);

  const old = await signin({request: post('/api/auth/signin', {tenant:'homzdoctor', email:'reset@example.test', password: oldPassword}), env});
  assert.equal(old.status, 401, 'the old password is gone');
  const fresh = await signin({request: post('/api/auth/signin', {tenant:'homzdoctor', email:'reset@example.test', password: newPassword}), env});
  assert.equal(fresh.status, 200, 'the new one works');

  const again = await reset({request: post('/api/auth/reset', {token: issued.token, password:'third-unit-only-fixture'}), env});
  assert.equal(again.status, 404, 'a link is single use');
});

test('no link is issued for an address with no account, or for a site the account has not joined', async () => {
  const db = memDb(), store = {db, kv: memKV()};
  await provisionAccount({db}, {email:'member@example.test', name:'A member', tenant:'homzdoctor'}, oldPassword);
  await assert.rejects(issueReset(store, {email:'nobody@example.test', tenant:'homzdoctor', reason:'asked by email', by:'Mina'}), /No account with that address/);
  await assert.rejects(issueReset(store, {email:'member@example.test', tenant:'procad', reason:'asked by email', by:'Mina'}), /not a member of procad/);
  await assert.rejects(issueReset(store, {email:'member@example.test', tenant:'homzdoctor', reason:'short', by:'Mina'}), /--reason/);
  await assert.rejects(issueReset(store, {email:'member@example.test', tenant:'homzdoctor', reason:'asked by email', by:'Mina', 'user-id':'not-the-id'}), /is not the id for/);
  assert.equal(db.raw.prepare('SELECT count(*) AS c FROM reset_tokens WHERE email = ?').get('member@example.test').c, 0);
  /* No namespace configured: the link is still issued from D1, and the run says the audit line was
     not written rather than refusing to unlock a person over a log line. */
  const issued = await issueReset({db}, {email:'member@example.test', tenant:'homzdoctor', reason:'asked by email', by:'Mina'});
  assert.equal(issued.auditSkipped, true);
  assert.equal(db.raw.prepare('SELECT count(*) AS c FROM reset_tokens').get().c, 1);
});
