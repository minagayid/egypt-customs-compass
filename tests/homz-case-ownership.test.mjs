// A case bound to the account that filed it, and the link that still opens it.
//
// The rule this proves: turning ownership on ADDS an account-scoped way to read and list a
// case. It does not take the link away. A person holding a link they were sent yesterday sees
// exactly what they saw yesterday.
import test from 'node:test';
import assert from 'node:assert/strict';
import { issueSession } from '../functions/api/auth/_lib.mjs';
import { onRequestPost as createCase } from '../functions/api/homz/cases.js';
import { onRequestGet as getCase, onRequestDelete as deleteCaseRoute } from '../functions/api/homz/case.js';
import { getCase as readStored, putCase } from '../functions/api/homz/_lib.mjs';

const ORIGIN = 'https://pilot.example.test';

function memKV() {
  const map = new Map();
  return {
    map,
    async get(k) { return map.has(k) ? map.get(k) : null; },
    async put(k, v) { map.set(k, String(v)); },
    async delete(k) { map.delete(k); },
    async list({ prefix = '', limit = 1000 } = {}) {
      return { keys: [...map.keys()].filter((k) => k.startsWith(prefix)).slice(0, limit).map((name) => ({ name })), list_complete: true };
    },
  };
}

async function fixture({ ownership = null } = {}) {
  const cases = memKV();
  const accounts = memKV();
  const env = { HOMZ_MODE: 'clinic', HOMZ_KV: cases, ATLAS_ACCOUNTS_KV: accounts };
  if (ownership) env.HOMZ_CASE_OWNERSHIP = ownership;

  const makeAccount = async (email, id) => {
    const user = { id, email, name: email.split('@')[0], org: '', salt: 'x', iterations: 1, hash: 'x', epoch: 0, created_at: '2026-12-20T00:00:00.000Z', verified_at: null };
    await accounts.put('user:' + id, JSON.stringify(user));
    await accounts.put('member:homzdoctor:' + id, JSON.stringify({ tenant: 'homzdoctor', user_id: id, role: 'member', joined_at: '2026-12-20T00:00:00.000Z' }));
    return (await issueSession(env, user, 'homzdoctor')).split(';')[0];
  };
  const alice = await makeAccount('alice@example.test', 'user-alice');
  const bob = await makeAccount('bob@example.test', 'user-bob');
  return { env, cases, accounts, alice, bob };
}

const fileCase = (env, cookie) => createCase({
  request: new Request(ORIGIN + '/api/homz/cases', {
    method: 'POST',
    headers: { origin: ORIGIN, 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
    body: JSON.stringify({ consent: { acknowledged: true, wording: 'store-note-120d', lang: 'en' }, intake: { main: 'fictional knee pain for two weeks', age: '18-64', duration: 'd2', severity: 4 } }),
  }),
  env,
  waitUntil: () => {},
});

const read = (env, query, cookie) => getCase({
  request: new Request(ORIGIN + '/api/homz/case?' + query, { headers: cookie ? { cookie } : {} }),
  env,
});

test('a signed-in person filing a case has their account written on it', async () => {
  const f = await fixture();
  const created = await fileCase(f.env, f.alice);
  assert.equal(created.status, 201);
  const body = await created.json();
  const stored = await readStored(f.env, body.id);
  assert.equal(stored.by_user, 'user-alice');
});

test('with ownership off, the account alone cannot open a case: the link is still the key', async () => {
  const f = await fixture();
  const body = await (await fileCase(f.env, f.alice)).json();
  const withSession = await read(f.env, 'id=' + body.id, f.alice);
  assert.equal(withSession.status, 404, 'today, the session alone is not enough');
  const withLink = await read(f.env, 'id=' + body.id + '&token=' + body.token);
  assert.equal(withLink.status, 200, 'the link opens it, as it always did');
  const mine = await read(f.env, 'mine=1', f.alice);
  assert.equal(mine.status, 404, 'and there is no account-scoped list');
});

test('with ownership on, the account opens its own case and nobody else\'s', async () => {
  const f = await fixture({ ownership: 'on' });
  const body = await (await fileCase(f.env, f.alice)).json();

  const own = await read(f.env, 'id=' + body.id, f.alice);
  assert.equal(own.status, 200, 'the account that filed it can open it without the link');

  const other = await read(f.env, 'id=' + body.id, f.bob);
  assert.equal(other.status, 404, 'another account cannot');

  const nobody = await read(f.env, 'id=' + body.id);
  assert.equal(nobody.status, 404, 'and neither can a stranger');

  const mine = await (await read(f.env, 'mine=1', f.alice)).json();
  assert.equal(mine.mine, 1);
  assert.equal(mine.cases[0].id, body.id);
  const bobsList = await (await read(f.env, 'mine=1', f.bob)).json();
  assert.equal(bobsList.mine, 0, 'an account with no cases sees an empty list');
});

test('an old link-only case keeps working for whoever holds the link, and belongs to nobody', async () => {
  const f = await fixture({ ownership: 'on' });
  // A case written before ownership existed: no by_user at all.
  const legacy = { id: 'eeeeeeee-0000-4000-8000-00000000000e', token_hash: 'x', created_at: '2026-12-01T00:00:00.000Z', status: 'waiting', intake: { main: 'older case' }, revision: 1 };
  await putCase(f.env, legacy);
  const token = 'legacy-token-value';
  const { sha256Hex } = await import('../functions/api/homz/_lib.mjs');
  await putCase(f.env, { ...legacy, token_hash: await sha256Hex(token) });

  const withLink = await read(f.env, 'id=' + legacy.id + '&token=' + token);
  assert.equal(withLink.status, 200, 'the old link still opens the old case');

  const withSession = await read(f.env, 'id=' + legacy.id, f.alice);
  assert.equal(withSession.status, 404, 'and no account claims it, because none filed it');

  const mine = await (await read(f.env, 'mine=1', f.alice)).json();
  assert.equal(mine.mine, 0, 'so it is in nobody\'s account-scoped list');
});

test('the owner of a case can delete it with the session, and a stranger cannot', async () => {
  const f = await fixture({ ownership: 'on' });
  const body = await (await fileCase(f.env, f.alice)).json();

  const stranger = await deleteCaseRoute({ request: new Request(ORIGIN + '/api/homz/case?id=' + body.id, { method: 'DELETE', headers: { cookie: f.bob } }), env: f.env });
  assert.equal(stranger.status, 404);

  const owner = await deleteCaseRoute({ request: new Request(ORIGIN + '/api/homz/case?id=' + body.id, { method: 'DELETE', headers: { cookie: f.alice } }), env: f.env });
  assert.equal(owner.status, 200);
  assert.equal(await readStored(f.env, body.id), null);
});
