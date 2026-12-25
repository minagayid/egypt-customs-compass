// The free plan's KV List allowance, measured rather than intended.
//
// On 25 Dec the account system's own paths took List operations to 747 of 1,000 for the day,
// because a delete and a per-site count each listed the namespace. This test counts the calls a
// delete and a count actually make, so the number in the report is a measurement.
import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost as signup } from '../functions/api/auth/signup.js';
import { onRequestPost as signin } from '../functions/api/auth/signin.js';
import { onRequestPost as del } from '../functions/api/auth/delete.js';
import { onRequestPost as event } from '../functions/api/auth/event.js';
import { tenantCounts } from '../functions/api/auth/_lib.mjs';

const BASE = 'https://atlasworkbench.pages.dev';

function countingKV() {
  const map = new Map();
  const calls = { list: 0, get: 0, put: 0, delete: 0 };
  return {
    map,
    calls,
    reset() { calls.list = 0; calls.get = 0; calls.put = 0; calls.delete = 0; },
    async get(k) { calls.get += 1; const e = map.get(k); if (!e) return null; if (e.exp && e.exp <= Date.now()) { map.delete(k); return null; } return e.value; },
    async put(k, v, o = {}) { calls.put += 1; map.set(k, { value: String(v), exp: o.expirationTtl ? Date.now() + o.expirationTtl * 1000 : 0 }); },
    async delete(k) { calls.delete += 1; map.delete(k); },
    async list({ prefix = '', limit = 1000 } = {}) { calls.list += 1; return { keys: [...map.keys()].filter((k) => k.startsWith(prefix)).slice(0, limit).map((name) => ({ name })), list_complete: true }; },
  };
}

const env = () => {
  const kv = countingKV();
  return { kv, env: { ATLAS_ACCOUNTS_KV: kv, ATLAS_ACCOUNTS_DB: memDb(), ATLAS_SIGNUP_TENANTS: 'customs,homzdoctor' } };
};
const post = (path, body, cookie) => new Request(BASE + path, {
  method: 'POST', headers: { origin: BASE, 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
  body: JSON.stringify(body),
});
const cookieOf = (response) => String(response.headers.get('set-cookie') || '').split(';')[0];
const person = { email: 'mina@example.com', name: 'Mina', password: 'a-long-password' };

test('deleting an account makes no KV list calls at all', async () => {
  const { kv, env: e } = env();
  const created = await signup({ request: post('/api/auth/signup', { tenant: 'homzdoctor', role: 'doctor', licence_no: 'EG-1', ...person }), env: e });
  const homz = cookieOf(created);
  const customs = cookieOf(await signin({ request: post('/api/auth/signin', { tenant: 'customs', email: person.email, password: person.password }), env: e }));
  await event({ request: post('/api/auth/event', { tenant: 'customs', kind: 'estimate' }, customs), env: e });

  kv.reset();
  const removed = await del({ request: post('/api/auth/delete', { tenant: 'homzdoctor', confirm: 'delete', password: person.password }, homz), env: e });
  assert.equal(removed.status, 200);
  const body = await removed.json();
  assert.equal(kv.calls.list, 0, 'no listing on the delete path');
  assert.equal(body.removed.swept, false, 'and it says the indexed path was used');
  assert.equal(body.removed.sessions, 2);
  assert.equal(body.removed.events, 1);
  assert.equal(body.removed.resetTokens, 0);
});

test('an account with no index rows falls back to the sweep, and says so', async () => {
  const { kv, env: e } = env();
  const created = await signup({ request: post('/api/auth/signup', { tenant: 'customs', ...person }), env: e });
  const cookie = cookieOf(created);
  /* An account created before the index existed: the rows are removed, the KV keys remain. */
  e.ATLAS_ACCOUNTS_DB.raw.prepare('DELETE FROM account_keys').run();
  kv.reset();
  const removed = await del({ request: post('/api/auth/delete', { tenant: 'customs', confirm: 'delete', password: person.password }, cookie), env: e });
  assert.equal(removed.status, 200);
  const body = await removed.json();
  assert.equal(body.removed.swept, true, 'the fallback is named in the answer');
  assert.ok(kv.calls.list > 0, 'and it is the only path that lists');
});

test('counting a site makes no KV list calls either', async () => {
  const { kv, env: e } = env();
  const cookie = cookieOf(await signup({ request: post('/api/auth/signup', { tenant: 'customs', ...person }), env: e }));
  await event({ request: post('/api/auth/event', { tenant: 'customs', kind: 'estimate' }, cookie), env: e });
  await event({ request: post('/api/auth/event', { tenant: 'customs', kind: 'worksheet' }, cookie), env: e });
  kv.reset();
  const counts = await tenantCounts(e, 'customs');
  assert.equal(kv.calls.list, 0, 'the count comes from the index');
  assert.equal(counts.members, 1);
  assert.deepEqual(counts.events, { estimate: 1, worksheet: 1 });
});
