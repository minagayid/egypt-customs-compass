// "Ask the site owner" ended in a sentence and nothing else. The request is now a record: the site,
// the address that asked and the time. The answer must be identical for every address, because
// this route is reachable without a password.
import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost as ask } from '../functions/api/auth/access-request.js';
import { onRequestGet as list } from '../functions/api/auth/access-requests.js';
import { onRequestPost as signup } from '../functions/api/auth/signup.js';

const BASE = 'https://atlasworkbench.pages.dev';
const OWNER = 'owner-token-for-tests';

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

const env = () => ({ ATLAS_ACCOUNTS_KV: memKV(), ATLAS_SIGNUP_TENANTS: 'homzdoctor,innovator', ATLAS_OWNER_TOKEN: OWNER });
const post = (path, body) => new Request(BASE + path, {
  method: 'POST', headers: { origin: BASE, 'content-type': 'application/json' }, body: JSON.stringify(body),
});
const get = (path, headers = {}) => new Request(BASE + path, { method: 'GET', headers });
const person = { email: 'mina@example.com', name: 'Mina', password: 'a-long-password' };

test('a request from an address with no account is recorded, with the site and the time', async () => {
  const e = env();
  const response = await ask({ request: post('/api/auth/access-request', { tenant: 'innovator', email: 'new@example.com' }), env: e });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.recorded, true);
  const record = JSON.parse(e.ATLAS_ACCOUNTS_KV.map.get('access_request:innovator:new@example.com').value);
  assert.equal(record.tenant, 'innovator');
  assert.equal(record.email, 'new@example.com');
  assert.match(record.at, /^\d{4}-\d{2}-\d{2}T/, 'a time the owner can sort by');
  assert.equal(Object.keys(record).sort().join(','), 'at,email,tenant', 'nothing else is kept about the person');
});

test('the same address asking again does not queue a second request', async () => {
  const e = env();
  const once = await (await ask({ request: post('/api/auth/access-request', { tenant: 'innovator', email: 'new@example.com' }), env: e })).json();
  const first = e.ATLAS_ACCOUNTS_KV.map.get('access_request:innovator:new@example.com').value;
  const twice = await (await ask({ request: post('/api/auth/access-request', { tenant: 'innovator', email: 'NEW@example.com ' }), env: e })).json();
  assert.equal(twice.message, once.message, 'and answers the same way');
  assert.equal(e.ATLAS_ACCOUNTS_KV.map.get('access_request:innovator:new@example.com').value, first, 'the record is unchanged');
  assert.equal([...e.ATLAS_ACCOUNTS_KV.map.keys()].filter((k) => k.startsWith('access_request:')).length, 1);
});

test('an address that has an account gets the identical answer, and nothing is created', async () => {
  const e = env();
  const made = await signup({ request: post('/api/auth/signup', { tenant: 'homzdoctor', role: 'patient', ...person }), env: e });
  assert.equal(made.status, 201);
  const known = await (await ask({ request: post('/api/auth/access-request', { tenant: 'innovator', email: person.email }), env: e })).json();
  const unknown = await (await ask({ request: post('/api/auth/access-request', { tenant: 'innovator', email: 'nobody@example.com' }), env: e })).json();
  assert.equal(known.message, unknown.message, 'this route cannot be used to find out who has an account');
  assert.equal([...e.ATLAS_ACCOUNTS_KV.map.keys()].filter((k) => k.startsWith('user:')).length, 1, 'asking is not signing up');
});

test('a malformed address is refused and writes nothing', async () => {
  const e = env();
  const response = await ask({ request: post('/api/auth/access-request', { tenant: 'innovator', email: 'not-an-address' }), env: e });
  assert.equal(response.status, 400);
  assert.equal([...e.ATLAS_ACCOUNTS_KV.map.keys()].filter((k) => k.startsWith('access_request:')).length, 0);
});

test('the list is the owner\'s, and it says which site each request is for', async () => {
  const e = env();
  await ask({ request: post('/api/auth/access-request', { tenant: 'innovator', email: 'one@example.com' }), env: e });
  await ask({ request: post('/api/auth/access-request', { tenant: 'genopedia', email: 'two@example.com' }), env: e });
  const refused = await list({ request: get('/api/auth/access-requests'), env: e });
  assert.equal(refused.status, 403);
  assert.equal((await refused.json()).error, 'owner_only');
  const allowed = await list({ request: get('/api/auth/access-requests', { 'x-owner-token': OWNER }), env: e });
  assert.equal(allowed.status, 200);
  const body = await allowed.json();
  assert.equal(body.total, 2);
  const innovator = body.sites.find((site) => site.tenant === 'innovator');
  const genopedia = body.sites.find((site) => site.tenant === 'genopedia');
  assert.deepEqual(innovator.requests.map((r) => r.email), ['one@example.com']);
  assert.deepEqual(genopedia.requests.map((r) => r.email), ['two@example.com']);
  const one = await list({ request: get('/api/auth/access-requests?tenant=innovator', { 'x-owner-token': OWNER }), env: e });
  assert.equal((await one.json()).total, 1, 'and one site can be read on its own');
});
