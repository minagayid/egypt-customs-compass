// The account session: the cookie behind every signed-in page, including the reviewer's.
//
// The audit named the ten-hour clinician cookie for having no idle policy. This is the same
// defect on the other cookie: a signed token with a thirty-day expiry, a record that was written
// once and never read for a policy, and a `last_seen` field nothing updated. What these tests hold:
// a session that has gone quiet is over, a session in use stays alive, signing out revokes it, and
// the record's own lifetime is not quietly extended by touching it.
import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACCOUNT_IDLE_HOURS, SESSION_DAYS, issueSession, currentUser, revokeSession, sessionKey,
} from '../functions/api/auth/_lib.mjs';

function store() {
  const map = new Map();
  const puts = [];
  return {
    map, puts,
    async get(key) { return map.has(key) ? map.get(key) : null; },
    async put(key, value, opts = {}) { puts.push({ key, opts }); map.set(key, value); },
    async delete(key) { map.delete(key); },
    async list({ prefix = '', limit = 1000 } = {}) {
      return { keys: [...map.keys()].filter((k) => k.startsWith(prefix)).slice(0, limit).map((name) => ({ name })), list_complete: true };
    },
  };
}

async function fixture() {
  const kv = store();
  const env = { ATLAS_ACCOUNTS_KV: kv, ATLAS_ACCOUNTS_DB: memDb(), ATLAS_SIGNUP_TENANTS: 'dentaloop' };
  const user = { id: 'user-synthetic-1', email: 'a@clinic.test', name: 'A', org: '', epoch: 0, salt: 's', iterations: 1, hash: 'h' };
  kv.map.set('user:' + user.id, JSON.stringify(user));
  kv.map.set('member:dentaloop:' + user.id, JSON.stringify({ tenant: 'dentaloop', user_id: user.id, role: 'clinic', joined_at: new Date().toISOString() }));
  const cookie = (await issueSession(env, user, 'dentaloop')).split(';')[0];
  const sid = [...kv.map.keys()].find((k) => k.startsWith('session:dentaloop:'));
  return { kv, env, user, cookie, sid };
}

const request = (cookie) => new Request('https://atlas.example.test/api/auth/me?tenant=dentaloop', { headers: cookie ? { cookie } : {} });

test('a session in use is accepted and its window slides', async () => {
  const f = await fixture();
  const first = await currentUser(f.env, request(f.cookie), 'dentaloop');
  assert.ok(first && first.user.id === f.user.id);
  const before = JSON.parse(f.kv.map.get(f.sid)).last_seen;
  // The slide is throttled to once a minute, so the fixture ages the record past that.
  f.kv.map.set(f.sid, JSON.stringify({ ...JSON.parse(f.kv.map.get(f.sid)), last_seen: new Date(Date.now() - 120000).toISOString() }));
  const second = await currentUser(f.env, request(f.cookie), 'dentaloop');
  assert.ok(second);
  const after = JSON.parse(f.kv.map.get(f.sid)).last_seen;
  assert.ok(Date.parse(after) > Date.parse(before), 'a used session records that it was used');
});

test('a session quiet for longer than the idle window is over, and marked revoked', async () => {
  const f = await fixture();
  const record = JSON.parse(f.kv.map.get(f.sid));
  f.kv.map.set(f.sid, JSON.stringify({ ...record, last_seen: new Date(Date.now() - (ACCOUNT_IDLE_HOURS + 1) * 3600000).toISOString() }));
  const out = await currentUser(f.env, request(f.cookie), 'dentaloop');
  assert.equal(out, null);
  const after = JSON.parse(f.kv.map.get(f.sid));
  assert.ok(after.revoked_at, 'the record says why it ended');
  assert.equal(after.revoked_why, 'idle');
  // Presenting the same cookie again does not bring it back.
  assert.equal(await currentUser(f.env, request(f.cookie), 'dentaloop'), null);
});

test('touching a session does not extend its thirty days', async () => {
  const f = await fixture();
  const created = Date.parse(JSON.parse(f.kv.map.get(f.sid)).created_at);
  f.kv.map.set(f.sid, JSON.stringify({ ...JSON.parse(f.kv.map.get(f.sid)), last_seen: new Date(Date.now() - 120000).toISOString() }));
  await currentUser(f.env, request(f.cookie), 'dentaloop');
  const slide = f.kv.puts.filter((p) => p.key === f.sid).pop();
  assert.ok(slide, 'the session was written');
  const remaining = slide.opts && slide.opts.expirationTtl;
  assert.ok(remaining > 0, 'the slide keeps an expiry');
  const left = (created + SESSION_DAYS * 86400000 - Date.now()) / 1000;
  assert.ok(Math.abs(remaining - left) < 5, 'the expiry follows the original creation, not the touch: ' + remaining + ' vs ' + Math.round(left));
});

test('signing out revokes the record, and the cookie stops working', async () => {
  const f = await fixture();
  assert.ok(await currentUser(f.env, request(f.cookie), 'dentaloop'));
  assert.equal(await revokeSession(f.env, request(f.cookie), 'dentaloop'), true);
  assert.equal(await currentUser(f.env, request(f.cookie), 'dentaloop'), null);
});

test('a session from another tenant is not a session here', async () => {
  const f = await fixture();
  assert.equal(await currentUser(f.env, request(f.cookie), 'customs'), null);
});
