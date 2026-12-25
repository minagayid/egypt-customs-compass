// Public registration is closed unless the deployment opens it. This is the switch Mina
// asked for: sign-in works, creating an account does not, and one variable decides.
import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { onRequestPost as signup } from '../functions/api/auth/signup.js';
import { onRequestPost as signin } from '../functions/api/auth/signin.js';
import { onRequestGet as setup } from '../functions/api/auth/setup.js';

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

const post = (path, body) => new Request(BASE + path, {
  method: 'POST', headers: { origin: BASE, 'content-type': 'application/json' }, body: JSON.stringify(body),
});
const cookieOf = (r) => String(r.headers.get('set-cookie') || '').split(';')[0];

test('with nothing set, creating an account is refused and nothing is written', async () => {
  const env = { ATLAS_ACCOUNTS_KV: memKV(), ATLAS_ACCOUNTS_DB: memDb() };
  const response = await signup({ request: post('/api/auth/signup', { tenant: 'customs', ...person }), env });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error, 'signup_closed');
  assert.equal(env.ATLAS_ACCOUNTS_KV.map.size, 0, 'no account, no membership, no session');
});

test('the setup endpoint tells the page the door is shut, without needing a session', async () => {
  const env = { ATLAS_ACCOUNTS_KV: memKV(), ATLAS_ACCOUNTS_DB: memDb() };
  const closed = await (await setup({ env })).json();
  /* A bare read answers for the deployment: no site is configured here, so every site's entry is
     false and the top-level flag is false with it. The shape carries tenant_required and the
     per-site map so a bare read can never be mistaken for one site's answer. */
  assert.equal(closed.tenant_required, true);
  assert.equal(closed.signup, false);
  assert.equal(closed.google, false);
  assert.equal(closed.google_client_id, null);
  assert.ok(Object.values(closed.tenants).every((t) => t.google === false && t.signup === false), 'no site is configured');
  const open = await (await setup({ request: new Request(BASE + '/api/auth/setup?tenant=customs'), env: { ...env, ATLAS_SIGNUP_TENANTS: 'customs' } })).json();
  assert.deepEqual(open, { signup: true, storage: true, accounts: false, google: false, google_client_id: null });
});

test('an empty store is a different answer from a wrong password', async () => {
  const kv = memKV();
  const env = { ATLAS_ACCOUNTS_KV: kv, ATLAS_ACCOUNTS_DB: memDb() };
  const empty = await signin({ request: post('/api/auth/signin', { tenant: 'customs', email: person.email, password: person.password }), env });
  assert.equal(empty.status, 409, 'nothing to sign in to');
  assert.equal((await empty.json()).error, 'no_accounts');

  await signup({ request: post('/api/auth/signup', { tenant: 'customs', ...person }), env: { ...env, ATLAS_SIGNUP_TENANTS: 'customs' } });
  assert.equal((await (await setup({ env })).json()).accounts, true, 'the answer follows the store');
  const wrong = await signin({ request: post('/api/auth/signin', { tenant: 'customs', email: person.email, password: 'not-the-password' }), env });
  assert.equal(wrong.status, 401, 'now a wrong password is a wrong password');
  assert.equal((await wrong.json()).error, 'bad_credentials');
});

test('opening the switch opens exactly the create path, and sign-in works either way', async () => {
  const kv = memKV();
  const db = memDb();   // the same store in both, because the account outlives the switch
  const open = { ATLAS_ACCOUNTS_KV: kv, ATLAS_ACCOUNTS_DB: db, ATLAS_SIGNUP_TENANTS: 'customs' };
  const created = await signup({ request: post('/api/auth/signup', { tenant: 'customs', ...person }), env: open });
  assert.equal(created.status, 201);
  assert.ok(cookieOf(created).startsWith('atlas_customs='));

  // Same store, switch now closed: the existing account still signs in, a new one cannot.
  const closed = { ATLAS_ACCOUNTS_KV: kv, ATLAS_ACCOUNTS_DB: db };
  const signedIn = await signin({ request: post('/api/auth/signin', { tenant: 'customs', email: person.email, password: person.password }), env: closed });
  assert.equal(signedIn.status, 200, 'sign-in is not gated');
  const blocked = await signup({ request: post('/api/auth/signup', { tenant: 'customs', email: 'other@example.com', name: 'Other', password: 'a-long-password' }), env: closed });
  assert.equal(blocked.status, 403);
});

test('the header chip ships hidden, and only a bound store reveals it', async () => {
  const gen = readFileSync(new URL('../scripts/build-atlas-pages.py', import.meta.url), 'utf8');
  const chip = readFileSync(new URL('../atlas-pages/signin.js', import.meta.url), 'utf8');
  assert.match(gen, /id="nav-signin"[^>]*hidden/, 'the chip is hidden in the markup');
  assert.match(gen, /signin\.js/, 'the page loads the script that decides');
  assert.match(chip, /data\.storage !== true/, 'the chip needs a bound store, not just an answer');
  assert.match(chip, /data\.accounts === true \|\| data\.signup === true/, 'and a door that can open: an account, or registration');
  assert.match(chip, /chip\.hidden = false/, 'and it is the only thing that reveals it');
});

test('with no store the account page says so instead of offering a dead button', async () => {
  const js = readFileSync(new URL('../atlas-pages/account.js', import.meta.url), 'utf8');
  assert.match(js, /data\.storage === false/);
  assert.match(js, /Accounts are not available on this deployment yet/);
});

test('the page ships with the create-account door shut, and only the setup answer opens it', async () => {
  const pages = readFileSync(new URL('../scripts/account_pages.py', import.meta.url), 'utf8');
  const js = readFileSync(new URL('../atlas-pages/account.js', import.meta.url), 'utf8');
  assert.match(pages, /class="acc-tabs"[^>]*hidden/, 'the tab row is hidden in the markup: one tab is not a tab row');
  assert.match(pages, /id="acc-tab-up"[^>]*hidden/, 'the create tab is hidden in the markup');
  assert.match(pages, /id="acc-switch-up" hidden/, 'the "create one" line is hidden in the markup');
  assert.match(js, /'\/api\/auth\/setup'/);
  assert.match(js, /data\.signup === true/);
  assert.match(js, /tabs\.hidden = !open/, 'the row only comes back when the second tab exists');
});

test('opening Customs does not offer or accept registration in other sites', async () => {
  const kv = memKV();
  const env = { ATLAS_ACCOUNTS_KV: kv, ATLAS_ACCOUNTS_DB: memDb(), ATLAS_SIGNUP_TENANTS: 'customs', ATLAS_SIGNUP: 'on' };
  for (const tenant of ['homzdoctor', 'dentaloop', 'genopedia', 'innovator', 'procad']) {
    const result = await setup({ request: new Request(BASE + '/api/auth/setup?tenant=' + tenant), env });
    assert.equal((await result.json()).signup, false);
    assert.equal((await signup({ request: post('/api/auth/signup', { tenant, ...person }), env })).status, 403);
  }
  assert.equal(kv.map.size, 0);
  assert.equal((await (await setup({ request: new Request(BASE + '/api/auth/setup?tenant=customs'), env: { ATLAS_SIGNUP: 'on', ATLAS_ACCOUNTS_KV: kv, ATLAS_ACCOUNTS_DB: memDb() } })).json()).signup, false);
});
