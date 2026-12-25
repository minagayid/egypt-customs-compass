// A case bound to the account that filed it, and the link that still opens it.
//
// The rule this proves: turning ownership on ADDS an account-scoped way to read and list a
// case. It does not take the link away. A person holding a link they were sent yesterday sees
// exactly what they saw yesterday.
import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { issueSession } from '../functions/api/auth/_lib.mjs';
import { onRequestPost as createCase } from '../functions/api/homz/cases.js';
import { onRequestGet as getCase, onRequestDelete as deleteCaseRoute } from '../functions/api/homz/case.js';
import { getCase as readStored, putCase } from '../functions/api/homz/_lib.mjs';

const ORIGIN = 'https://pilot.example.test';

function memKV() {
  const map = new Map();
  const meta = new Map();
  return {
    map,
    async get(k) { return map.has(k) ? map.get(k) : null; },
    async getWithMetadata(k) { return { value: await this.get(k), metadata: meta.get(k) ?? null }; },
    async put(k, v, opts = {}) { map.set(k, v); meta.set(k, opts.metadata ?? null); },
    async delete(k) { map.delete(k); meta.delete(k); },
    async list({ prefix = '', limit = 1000 } = {}) {
      return { keys: [...map.keys()].filter((k) => k.startsWith(prefix)).slice(0, limit).map((name) => ({ name })), list_complete: true };
    },
  };
}

async function fixture({ ownership = null } = {}) {
  const cases = memKV();
  const accounts = memKV();
  const env = { HOMZ_MODE: 'clinic', HOMZ_KV: cases, ATLAS_ACCOUNTS_KV: accounts, ATLAS_ACCOUNTS_DB: memDb() };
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

/* Two answers that must be indistinguishable from outside.
 *
 * A signed-in person who asks for a case that is not theirs, and a signed-in person who asks for a
 * case id that does not exist, must get the same status, the same code and the same sentence. If
 * the first answered 403 and the second 404, the difference would confirm that a case with that id
 * exists and belongs to somebody else, which is a fact about another person. */
test('somebody else\'s case and a case that does not exist give one answer', async () => {
  const f = await fixture({ ownership: 'on' });
  const created = await fileCase(f.env, f.alice);
  assert.equal(created.status, 201);
  const aliceCase = await created.json();

  const theirs = await read(f.env, 'id=' + aliceCase.id, f.bob);
  const nothing = await read(f.env, 'id=00000000-0000-4000-8000-000000000000', f.bob);
  assert.equal(theirs.status, 404);
  assert.equal(nothing.status, 404);
  const theirsBody = await theirs.json();
  const nothingBody = await nothing.json();
  assert.deepEqual(theirsBody, nothingBody,
    'the two refusals must not be distinguishable: a different answer confirms the case exists');

  // And the same for a signed-out stranger, so the refusal does not depend on who is asking.
  const anon = await read(f.env, 'id=' + aliceCase.id);
  assert.equal(anon.status, 404);
  assert.deepEqual(await anon.json(), nothingBody);
});

test('the signed-in list is the caller\'s own cases, without the draft keys', async () => {
  const f = await fixture({ ownership: 'on' });
  const created = await fileCase(f.env, f.alice);
  const aliceCase = await created.json();

  const bobs = await (await read(f.env, 'mine=1', f.bob)).json();
  assert.equal(bobs.mine, 0, 'bob has filed nothing, so bob is shown nothing');
  const alices = await (await read(f.env, 'mine=1', f.alice)).json();
  assert.equal(alices.mine, 1);
  assert.equal(alices.cases[0].id, aliceCase.id);
  assert.equal(JSON.stringify(alices.cases[0]).includes('"draft"'), false,
    'an unreleased case must not carry the draft keys in a payload');

  // Signed out, the list is not a list at all.
  const anon = await read(f.env, 'mine=1');
  assert.equal(anon.status, 401);
});

/* The photograph route asks the same question as the case route, through the same function.
 *
 * Medical photographs are the thing on this site that most deserves the refusal contract, so the
 * three answers below are compared to each other and must be identical: somebody else's image, an
 * image id that does not exist, and a signed-out stranger asking for somebody else's image. A
 * different answer for the first would confirm that a case with that id exists and holds
 * photographs. */
import { onRequestGet as getImage } from '../functions/api/homz/image.js';

const image = (env, query, cookie) => getImage({
  request: new Request(ORIGIN + '/api/homz/image?' + query, { headers: cookie ? { cookie } : {} }),
  env,
});

test('an image the caller may not see is the same answer as an image that does not exist', async () => {
  const f = await fixture({ ownership: 'on' });
  const created = await fileCase(f.env, f.alice);
  assert.equal(created.status, 201);
  const aliceCase = await created.json();

  const theirs = await image(f.env, 'id=' + aliceCase.id + '&n=0', f.bob);
  const nothing = await image(f.env, 'id=00000000-0000-4000-8000-000000000000&n=0', f.bob);
  const anon = await image(f.env, 'id=' + aliceCase.id + '&n=0');
  assert.equal(theirs.status, 404);
  assert.equal(nothing.status, 404);
  assert.equal(anon.status, 404);
  const body = await theirs.json();
  assert.deepEqual(body, await nothing.json(), 'a different answer confirms the case exists');
  assert.deepEqual(body, await anon.json(), 'signed out must not be told more than signed in');
});

test('the link still opens a case and its photographs, and the account path is additive', async () => {
  const f = await fixture({ ownership: 'on' });
  const created = await fileCase(f.env, f.alice);
  const aliceCase = await created.json();

  // The link the person was given, with no account at all: unchanged, still works.
  const byLink = await read(f.env, 'id=' + aliceCase.id + '&token=' + encodeURIComponent(aliceCase.token));
  assert.equal(byLink.status, 200, 'the token path must keep working when ownership is on');
  const pixels = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));
  await f.cases.put('img:' + aliceCase.id + ':0', pixels.buffer, { metadata: { mime: 'image/png' } });
  const byImageLink = await image(f.env, 'id=' + aliceCase.id + '&n=0&token=' + encodeURIComponent(aliceCase.token));
  const ownImage = await image(f.env, 'id=' + aliceCase.id + '&n=0', f.alice);
  for (const response of [byImageLink, ownImage]) {
    assert.equal(response.status, 200, 'a link holder must still reach the photograph route');
    assert.match(response.headers.get('cache-control'), /no-store/);
    assert.equal(response.headers.get('content-type'), 'image/png');
    assert.deepEqual(new Uint8Array(await response.arrayBuffer()), pixels);
  }
  assert.equal((await image(f.env, 'id=' + aliceCase.id + '&n=0', f.bob)).status, 404);
  assert.equal((await image(f.env, 'id=' + aliceCase.id + '&n=0')).status, 404);

  // And the account that filed it opens it without a link.
  const byAccount = await read(f.env, 'id=' + aliceCase.id, f.alice);
  assert.equal(byAccount.status, 200, 'the account that filed the case opens it without the link');
});
