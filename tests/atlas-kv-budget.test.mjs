import assert from 'node:assert/strict';
import test from 'node:test';
import { memDb } from './helpers/d1.mjs';
import { TENANTS, hashPassword, newSalt, sha256Hex } from '../functions/api/auth/_lib.mjs';
import { onRequestGet as setup } from '../functions/api/auth/setup.js';
import { onRequestGet as me } from '../functions/api/auth/me.js';
import { onRequestPost as signin } from '../functions/api/auth/signin.js';
import { onRequestPost as logout } from '../functions/api/auth/signout.js';
import { ask } from '../functions/api/homz/model.mjs';

const root = 'https://atlas.example.invalid';
const sites = Object.keys(TENANTS);
function counted() {
  const map = new Map();
  const counts = { get: 0, put: 0, list: 0 };
  return {
    counts, map,
    async get(k) { counts.get++; return map.get(k) ?? null; },
    async put(k, v) { counts.put++; map.set(k, v); },
    async list() { counts.list++; throw new Error('LIST 429'); },
  };
}

test('all six config probes and signup-open entry requests have no KV or D1 operations', async () => {
  const kv = counted();
  let sql = 0;
  const env = { ATLAS_ACCOUNTS_KV: kv, ATLAS_ACCOUNTS_DB: { prepare() { sql++; throw Error(); } } };
  for (const tenant of sites) {
    const key = tenant.toUpperCase();
    env['ATLAS_PROD_GOOGLE_CLIENT_ID_' + key] = 'client-' + tenant;
    env['ATLAS_PROD_FIREBASE_PROJECT_ID_' + key] = 'project-' + tenant;
    env['ATLAS_PROD_FIREBASE_WEB_API_KEY_' + key] = 'fictional';
    for (const view of ['config', 'entry']) {
      env.ATLAS_SIGNUP_TENANTS = view === 'entry' ? tenant : '';
      const request = new Request(root + '/api/auth/setup?tenant=' + tenant + '&view=' + view);
      const r = await setup({ env, request });
      assert.match(r.headers.get('cache-control'), /no-store/);
      const data = await r.json();
      assert.equal(data.google_client_id, 'client-' + tenant);
      assert.equal(data.accounts, null);
      assert.equal(data.signup, view === 'entry');
      assert.equal(data.storage, true);
    }
  }
  assert.equal(sql, 0);
  assert.deepEqual(kv.counts, { get: 0, put: 0, list: 0 });
});

test('unknown account state cannot enable signup or falsely announce an empty store', async () => {
  const env = { ATLAS_ACCOUNTS_KV: counted(), ATLAS_ACCOUNTS_DB: memDb() };
  const request = new Request(root + '/api/auth/setup?tenant=customs&view=entry');
  const data = await (await setup({ request, env })).json();
  assert.equal(data.accounts, null);
  assert.equal(data.signup, false);
  assert.equal((await (await setup({ request, env: {} })).json()).storage, false);
});

test('LIST exhausted during migration: legacy sign-in, 30 tenant boundaries, rejection and logout', async () => {
  const kv = counted();
  const env = { ATLAS_ACCOUNTS_KV: kv, ATLAS_ACCOUNTS_DB: memDb() };
  const email = 'fixture@example.invalid', password = 'synthetic-secret-only', salt = newSalt();
  const user = { email, id: 'u-test', salt, hash: await hashPassword(password, salt), epoch: 0 };
  kv.map.set('email:' + await sha256Hex(email), user.id);
  kv.map.set('user:' + user.id, JSON.stringify(user));
  const send = (tenant, pw, address = email) => signin({ env, request: new Request(root + '/api/auth/signin', {
    method: 'POST', headers: { origin: root, 'content-type': 'application/json' },
    body: JSON.stringify({ email: address, tenant, password: pw }),
  }) });
  const read = async (t, cookie) => (await me({ env, request: new Request(root + '/api/auth/me?tenant=' + t, { headers: { cookie } }) })).json();
  for (const tenant of sites) {
    assert.equal((await send(tenant, 'wrong')).status, 401);
    const r = await send(tenant, password);
    assert.equal(r.status, 200);
    const cookie = r.headers.get('set-cookie').split(';')[0];
    assert.equal((await read(tenant, cookie)).email, email);
    for (const other of sites.filter(t => t !== tenant)) {
      const foreign = await read(other, cookie.replace('atlas_' + tenant + '=', 'atlas_' + other + '='));
      assert.equal(foreign.signed_in, false);
      assert.equal(foreign.email, undefined);
    }
    const request = new Request(root + '/api/auth/signout?tenant=' + tenant, { method: 'POST', headers: { cookie, origin: root } });
    assert.equal((await (await logout({ env, request })).json()).revoked, true);
    assert.equal((await read(tenant, cookie)).signed_in, false);
  }
  assert.equal(kv.counts.list, 0);
  const miss = await send('procad', password, 'absent@example.invalid');
  assert.equal(miss.status, 401);
  assert.equal(miss.headers.get('set-cookie'), null);
});

/* Two reads now, not one, and the second one is the point: one read for whether this provider has
 * refused today, one for the reservation. The single read this used to assert was the estimate
 * standing in for the refusal, which is the bug that emptied the ladder on 25 December. */
test('model success reads the refusal and the counter once each, and reserves once, before calling', async () => {
  const kv = counted();
  const env = { GROQ_API_KEY: 'fixture-unreached', OPENROUTER_API_KEY: 'fixture-unreached',
    AI: { run: async () => { assert.equal(kv.counts.put, 1); return { response: 'ok' }; } } };
  const result = await ask(env, [], { kv });
  assert.equal(result.provider, 'workers-ai');
  assert.deepEqual(kv.counts, { get: 2, put: 1, list: 0 });
});

test('measurement limit, failed counter reads and failed reservations never call a provider', async () => {
  let calls = 0;
  const env = { AI: { run: async () => { calls++; return { response: 'ok' }; } } };
  for (const failure of ['spent', 'invalid', 'get', 'put']) {
    const kv = counted();
    if (failure === 'spent') kv.get = async () => '1980';
    if (failure === 'invalid') kv.get = async () => 'broken';
    if (failure === 'get' || failure === 'put') kv[failure] = async () => { throw Error('429'); };
    await assert.rejects(ask(env, [], { kv, purpose: 'measurement' }), e => e.kind === 'quota');
  }
  assert.equal(calls, 0);
});

/* Changed on 26 December, deliberately, because the rule changed.
 *
 * The old test asserted that a rung whose *own* counter read 10,000 was not called at all. That
 * counter is a reservation at an estimated cost per call, not the provider's meter: on 25 December
 * it read 10,000 of 10,000 while Cloudflare's analytics said 6,968.96 of 10,000, and pages stepped
 * down to the next provider with about 3,000 neurons unspent, telling visitors in two languages
 * that the allowance was gone. The provider's own refusal is now the authority, and an estimate is
 * not a refusal.
 *
 * So this test now asserts both halves: an estimate at the ceiling does NOT take the provider
 * away, and a recorded refusal does. */
test('an estimated-spent provider is still asked, and a refused one is skipped', async (t) => {
  const day = new Date().toISOString().slice(0, 10);
  t.mock.method(globalThis, 'fetch', async () => Response.json({ choices: [{ message: { content: 'ok' } }] }));

  /* Half one: our counter says the ceiling, the provider has never refused. It must be asked. */
  const spentByEstimate = counted();
  spentByEstimate.map.set('model_use:workers-ai:' + day, '10000');
  let asked = 0;
  const envAsked = {
    AI: { run: async () => { asked += 1; return { response: { reply: 'ok', missing: [], ready: true, brief: null } }; } },
    GROQ_API_KEY: 'fictional-key-for-tests', OPENROUTER_API_KEY: 'fixture-unreached',
  };
  const first = await ask(envAsked, [], { kv: spentByEstimate });
  assert.equal(first.provider, 'workers-ai');
  assert.equal(asked, 1, 'an estimate is not a refusal');

  /* Half two: the provider refused today. That rung is skipped and the next one answers. */
  const refused = counted();
  refused.map.set('model_refused:workers-ai:' + day, '1');
  const envRefused = {
    AI: { run: async () => assert.fail('a refused provider must not be asked again') },
    GROQ_API_KEY: 'fictional-key-for-tests', OPENROUTER_API_KEY: 'fixture-unreached',
  };
  assert.equal((await ask(envRefused, [], { kv: refused })).provider, 'groq');
  assert.equal(refused.map.get('model_use:groq:' + day), '1');
});
