// Confirming an address: the whole path except the sender.
//
// The site has no mail transport - Mina's rule is that nothing leaves his mailbox before he has
// reviewed it - so the sender is a switch and everything around it is real: a challenge row, a
// one-use token, an expiry, a route that claims it with a conditional write, and an answer that
// says which of "sent" and "not sent" actually happened. These tests drive it with a fake sender,
// which is what makes turning the real one on a switch rather than a build.
import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost as signup } from '../functions/api/auth/signup.js';
import { onRequestPost as verify } from '../functions/api/auth/verify-email.js';
import { issueEmailChallenge, findUserByEmail } from '../functions/api/auth/_lib.mjs';

const BASE = 'https://atlasworkbench.pages.dev';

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

const envWith = (sender) => ({ ATLAS_ACCOUNTS_KV: memKV(), ATLAS_ACCOUNTS_DB: memDb(), ATLAS_SIGNUP_TENANTS: 'customs', ...(sender ? { ATLAS_MAIL_SENDER: sender } : {}) });
const post = (path, body) => new Request(BASE + path, {
  method: 'POST', headers: { origin: BASE, 'content-type': 'application/json' }, body: JSON.stringify(body),
});
const person = { email: 'mina@example.com', name: 'Mina', password: 'a-long-password' };

test('with no sender, the account is made, the challenge exists, and the answer says nothing was sent', async () => {
  const e = envWith(null);
  const response = await signup({ request: post('/api/auth/signup', { tenant: 'customs', ...person }), env: e });
  assert.equal(response.status, 201);
  const body = await response.json();
  assert.equal(body.verified, false);
  assert.equal(body.verification, 'not_sent', 'the answer does not pretend a message went out');
  assert.equal(e.ATLAS_ACCOUNTS_DB.raw.prepare('SELECT COUNT(*) AS n FROM email_challenges').get().n, 1, 'the challenge is ready for a sender');
});

test('with a sender, the message carries the address and a token that works once', async () => {
  const sent = [];
  const e = envWith({ async send(message) { sent.push(message); } });
  const response = await signup({ request: post('/api/auth/signup', { tenant: 'customs', ...person }), env: e });
  const body = await response.json();
  assert.equal(body.verification, 'sent');
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, person.email);
  assert.match(sent[0].text, /works once/);
  const token = decodeURIComponent(String(sent[0].text).split('verify=')[1].trim());
  const confirmed = await verify({ request: post('/api/auth/verify-email', { token }), env: e });
  assert.equal(confirmed.status, 200);
  assert.equal((await confirmed.json()).verified, true);
  assert.ok((await findUserByEmail(e, person.email)).verified_at, 'and the account carries the confirmation');
  const again = await verify({ request: post('/api/auth/verify-email', { token }), env: e });
  assert.equal(again.status, 404, 'a replay is refused');
});

test('an expired challenge says expired, and an unknown one says it is not ours', async () => {
  const e = envWith(null);
  const created = await signup({ request: post('/api/auth/signup', { tenant: 'customs', ...person }), env: e });
  assert.equal(created.status, 201);
  const user = await findUserByEmail(e, person.email);
  const old = await issueEmailChallenge(e, user, { now: Date.now() - 48 * 3600 * 1000 });
  const expired = await verify({ request: post('/api/auth/verify-email', { token: old.token }), env: e });
  assert.equal(expired.status, 410);
  assert.equal((await expired.json()).error, 'token_expired');
  const unknown = await verify({ request: post('/api/auth/verify-email', { token: 'not-a-token-we-made' }), env: e });
  assert.equal(unknown.status, 404);
});
