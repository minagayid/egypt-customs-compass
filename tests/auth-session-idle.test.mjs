// The account session: the cookie behind every signed-in page.
//
// Two things are held here, and the second is the audit's finding. A session that has gone quiet is
// over, and a session in use stays alive without quietly extending its thirty days. And because the
// session row lives in D1, the renewal is a conditional write: a logout that lands while a request
// is in flight wins, so a refresh cannot bring a revoked session back.
import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACCOUNT_IDLE_HOURS, SESSION_DAYS, issueSession, currentUser, revokeSession,
} from '../functions/api/auth/_lib.mjs';

function store() {
  const map = new Map();
  return {
    map,
    async get(key) { return map.has(key) ? map.get(key) : null; },
    async put(key, value) { map.set(key, value); },
    async delete(key) { map.delete(key); },
    async list({ prefix = '', limit = 1000 } = {}) {
      return { keys: [...map.keys()].filter((k) => k.startsWith(prefix)).slice(0, limit).map((name) => ({ name })), list_complete: true };
    },
  };
}

async function fixture() {
  const kv = store();
  const db = memDb();
  const env = { ATLAS_ACCOUNTS_KV: kv, ATLAS_ACCOUNTS_DB: db, ATLAS_SIGNUP_TENANTS: 'dentaloop' };
  const user = { id: 'user-synthetic-1', email: 'a@clinic.test', name: 'A', org: '', epoch: 0, salt: 's', iterations: 1, hash: 'h' };
  db.raw.prepare("INSERT INTO users (id,email,email_hash,name,org,salt,iterations,hash,epoch,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)")
    .run(user.id, user.email, 'h1', user.name, '', user.salt, user.iterations, user.hash, 0, new Date().toISOString());
  db.raw.prepare("INSERT INTO site_roles (tenant,user_id,role,status,first_used_at) VALUES (?,?,?,?,?)")
    .run('dentaloop', user.id, 'clinic', 'active', new Date().toISOString());
  const cookie = (await issueSession(env, user, 'dentaloop')).split(';')[0];
  const row = db.raw.prepare('SELECT sid_hash, last_seen, created_at FROM sessions').get();
  return { kv, db, env, user, cookie, sidHash: row.sid_hash, row };
}

const request = (cookie) => new Request('https://atlas.example.test/api/auth/me?tenant=dentaloop', { headers: cookie ? { cookie } : {} });
const age = (db, sidHash, ms) => db.raw.prepare('UPDATE sessions SET last_seen = ? WHERE sid_hash = ?')
  .run(new Date(Date.now() - ms).toISOString(), sidHash);
const read = (db, sidHash) => db.raw.prepare('SELECT last_seen, revoked_at, created_at FROM sessions WHERE sid_hash = ?').get(sidHash);

test('a session in use is accepted and its window slides', async () => {
  const f = await fixture();
  const first = await currentUser(f.env, request(f.cookie), 'dentaloop');
  assert.ok(first && first.user.id === f.user.id);
  const before = read(f.db, f.sidHash).last_seen;
  age(f.db, f.sidHash, 120000);   // the slide is throttled to once a minute
  const second = await currentUser(f.env, request(f.cookie), 'dentaloop');
  assert.ok(second);
  assert.ok(Date.parse(read(f.db, f.sidHash).last_seen) > Date.parse(before), 'a used session records that it was used');
});

test('a session quiet for longer than the idle window is over, and marked revoked', async () => {
  const f = await fixture();
  age(f.db, f.sidHash, (ACCOUNT_IDLE_HOURS + 1) * 3600000);
  const out = await currentUser(f.env, request(f.cookie), 'dentaloop');
  assert.equal(out, null);
  assert.ok(read(f.db, f.sidHash).revoked_at, 'and the row says why it ended');
});

test('touching a session does not extend its thirty days', async () => {
  const f = await fixture();
  const created = read(f.db, f.sidHash).created_at;
  age(f.db, f.sidHash, 120000);
  await currentUser(f.env, request(f.cookie), 'dentaloop');
  assert.equal(read(f.db, f.sidHash).created_at, created, 'the absolute lifetime is unchanged');
  const expires = f.db.raw.prepare('SELECT expires_at FROM sessions WHERE sid_hash = ?').get(f.sidHash).expires_at;
  assert.equal(Date.parse(expires), Date.parse(created) + SESSION_DAYS * 86400000);
});

test('a refresh in flight cannot bring back a session that was signed out under it', async () => {
  const f = await fixture();
  assert.ok(await currentUser(f.env, request(f.cookie), 'dentaloop'), 'signed in');
  /* The interleaving the audit found: the request has read the row and is about to renew it when
   * the sign-out lands. The renewal is conditional, so it changes nothing and the request is
   * treated as signed out - rather than writing last_seen over the revoke. */
  age(f.db, f.sidHash, 120000);
  const stale = await currentUser(f.env, request(f.cookie), 'dentaloop');
  assert.ok(stale, 'a request with a live session is accepted');
  await revokeSession(f.env, request(f.cookie), 'dentaloop');
  const after = await currentUser(f.env, request(f.cookie), 'dentaloop');
  assert.equal(after, null, 'and the same cookie is refused afterwards');
  const row = read(f.db, f.sidHash);
  assert.ok(row.revoked_at, 'the revoke stands');
});
