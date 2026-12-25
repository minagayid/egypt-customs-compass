import test from 'node:test';
import assert from 'node:assert/strict';
import { cloudflareD1, storeFromEnv } from '../scripts/owner-store.mjs';

const ACCOUNT = 'a'.repeat(32), DATABASE = 'b'.repeat(32);
/* The form the API issues and takes: a dashed UUID. The bare 32-hex form is accepted too and is
 * written back into this one, because the endpoint answers 400 to the undashed id. */
const DASHED = 'f17a4cde-dbc7-4b70-af40-2a3b998fccc1';
const DATABASE_DASHED = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

function responder(body, {ok = true, status = 200} = {}) {
  const calls = [];
  const request = async (url, init) => { calls.push({url, init}); return {ok, status, async json() { return body; }}; };
  return {calls, request};
}

test('the D1 adapter speaks the REST query shape and returns rows', async () => {
  const {calls, request} = responder({success:true, result:[{results:[{id:'u1'}], success:true, meta:{changes:0}}]});
  const db = cloudflareD1({account:ACCOUNT, database:DATABASE, token:'t', request});
  const row = await db.prepare('SELECT id FROM users WHERE id = ?').bind('u1').first();
  assert.equal(row.id, 'u1');
  assert.match(calls[0].url, new RegExp(`/accounts/${ACCOUNT}/d1/database/${DATABASE_DASHED}/query$`), 'a bare 32-hex id goes out in the dashed form the endpoint takes');
  assert.deepEqual(JSON.parse(calls[0].init.body), {sql:'SELECT id FROM users WHERE id = ?', params:['u1']});
  assert.equal(calls[0].init.method, 'POST');
});

test('an empty result is null, and a failed or unconfirmed response is an error', async () => {
  const empty = cloudflareD1({account:ACCOUNT, database:DATABASE, token:'t', request:responder({success:true, result:[{results:[]}]}).request});
  assert.equal(await empty.prepare('SELECT 1').first(), null);

  const refused = cloudflareD1({account:ACCOUNT, database:DATABASE, token:'t', request:responder({success:false, errors:[{code:1}]}).request});
  await assert.rejects(refused.prepare('SELECT 1').first(), /not confirmed/);

  const broken = cloudflareD1({account:ACCOUNT, database:DATABASE, token:'t', request:responder(null, {ok:false, status:500}).request});
  await assert.rejects(broken.prepare('SELECT 1').first(), /failed \(500\)/);
});

test('a database id is required, and the adapter says batch is not atomic', () => {
  assert.throws(() => cloudflareD1({account:ACCOUNT, database:'', token:'t'}), /D1 database ID/);
  assert.throws(() => cloudflareD1({account:ACCOUNT, database:DATABASE, token:''}), /D1 database ID/);
  const db = cloudflareD1({account:ACCOUNT, database:DATABASE, token:'t', request:responder({success:true, result:[{}]}).request});
  assert.equal(db.atomic, false);
});

test('storeFromEnv refuses a run with no database, and keeps the mirror optional', () => {
  assert.throws(() => storeFromEnv({CLOUDFLARE_ACCOUNT_ID:ACCOUNT, CLOUDFLARE_API_TOKEN:'t'}), /ATLAS_ACCOUNTS_D1_ID/);
  const plain = storeFromEnv({CLOUDFLARE_ACCOUNT_ID:ACCOUNT, ATLAS_ACCOUNTS_D1_ID:DATABASE, CLOUDFLARE_API_TOKEN:'t'});
  assert.equal(plain.kv, null);
  const mirrored = storeFromEnv({CLOUDFLARE_ACCOUNT_ID:ACCOUNT, ATLAS_ACCOUNTS_D1_ID:DATABASE, CLOUDFLARE_API_TOKEN:'t', ATLAS_ACCOUNTS_NAMESPACE:'c'.repeat(32)});
  assert.ok(mirrored.kv);
});

test('a D1 database id is accepted in the dashed form the API issues and takes', async () => {
  const {calls, request} = responder({success:true, result:[{results:[{n:1}], success:true, meta:{changes:0}}]});
  const db = cloudflareD1({account:ACCOUNT, database:DASHED, token:'t', request});
  await db.prepare('SELECT 1 AS n').first();
  assert.match(calls[0].url, new RegExp(`/d1/database/${DASHED}/query$`), 'the dashed id is the one the endpoint takes');
  const undashed = cloudflareD1({account:ACCOUNT, database:DASHED.replace(/-/g, ''), token:'t', request});
  await undashed.prepare('SELECT 1 AS n').first();
  assert.match(calls[1].url, new RegExp(`/d1/database/${DASHED}/query$`), 'a bare 32-hex id is written back into the dashed form');
});
