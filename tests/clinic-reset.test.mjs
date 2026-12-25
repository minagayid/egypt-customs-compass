// The owner-run reset has to hold the properties the spec names: the token is never stored,
// it works once, it expires, a weak password does not burn it, redeeming it signs out every
// existing session, and a second link issued earlier stops working. These tests drive the
// module and the endpoint against an in-memory KV so each property is checked directly.
import test from 'node:test';
import assert from 'node:assert/strict';
import { issueReset, redeemReset, sha256Hex, RESET_TTL_MS } from '../lib/clinic-reset.mjs';
import { hashPassword, newSalt, issueSession, currentClinician } from '../functions/api/homz/_lib.mjs';
import { onRequestGet, onRequestPost } from '../functions/api/homz/clinic/reset.js';

const EMAIL = 'dr.sample@example.com';
const GOOD = 'a-long-enough-password';

function memKV() {
  const map = new Map();
  return {
    map,
    async get(key) {
      const entry = map.get(key);
      if (!entry) return null;
      if (entry.expires && entry.expires <= Date.now()) { map.delete(key); return null; }
      return entry.value;
    },
    async put(key, value, options = {}) {
      map.set(key, {
        value: String(value),
        expires: options.expirationTtl ? Date.now() + options.expirationTtl * 1000 : 0,
      });
    },
    async delete(key) { map.delete(key); },
    async list({ prefix = '', limit = 1000 } = {}) {
      return { keys: [...map.keys()].filter((k) => k.startsWith(prefix)).slice(0, limit).map((name) => ({ name })) };
    },
  };
}

async function freshEnv({ epoch = 0 } = {}) {
  const kv = memKV();
  const salt = newSalt();
  await kv.put('clinic:' + EMAIL, JSON.stringify({
    email: EMAIL,
    name: 'Dr Sample',
    salt,
    iterations: 100000,
    hash: await hashPassword(GOOD, salt),
    epoch,
    created_at: new Date().toISOString(),
  }));
  return { env: { HOMZ_MODE: "clinic", HOMZ_KV: kv }, kv };
}

const issue = (kv, extra = {}) => issueReset(kv, { email: EMAIL, reason: 'forgot password, asked at the desk', issuedBy: 'Mina', ...extra });
const redeem = (kv, token, password = 'a-brand-new-password') => redeemReset(kv, { token, password, hashPassword, newSalt });

function signedRequest(cookie, body, url = 'https://atlasworkbench.pages.dev/api/homz/clinic/reset') {
  return new Request(url, {
    method: 'POST',
    headers: {
      origin: 'https://atlasworkbench.pages.dev',
      'content-type': 'application/json',
      'cf-connecting-ip': '203.0.113.9',
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify(body),
  });
}

test('the token is never stored: only its hash is', async () => {
  const { kv } = await freshEnv();
  const { token, hash, record } = await issue(kv);
  assert.equal(hash, await sha256Hex(token));
  assert.equal(record.used_at, null);
  assert.equal(Date.parse(record.expires_at) - Date.parse(record.issued_at), RESET_TTL_MS);
  for (const [key, entry] of kv.map) {
    assert.ok(!key.includes(token), 'a KV key contains the raw token');
    assert.ok(!entry.value.includes(token), 'a KV value contains the raw token');
  }
  assert.ok(kv.map.has('reset:' + hash));
  assert.ok(kv.map.get('reset:' + hash).expires > 0, 'the reset record carries a TTL');
});

test('a token works once and is refused the second time', async () => {
  const { kv } = await freshEnv();
  const { token } = await issue(kv);
  const first = await redeem(kv, token);
  assert.equal(first.ok, true);
  assert.equal(first.code, 'reset');
  assert.equal(first.email, EMAIL);
  assert.ok(!kv.map.has('reset:' + (await sha256Hex(token))), 'the token key is gone after redemption');
  const second = await redeem(kv, token, 'another-good-password');
  assert.equal(second.ok, false);
  assert.equal(second.code, 'token_not_usable');
});

test('an expired token is refused and removed', async () => {
  const { kv } = await freshEnv();
  const { token, hash } = await issue(kv, { now: Date.now() - RESET_TTL_MS - 1000 });
  const result = await redeem(kv, token);
  assert.equal(result.ok, false);
  assert.equal(result.code, 'token_expired');
  assert.ok(!kv.map.has('reset:' + hash), 'an expired token is deleted on the attempt');
});

test('a weak password does not burn the token', async () => {
  const { kv } = await freshEnv();
  const { token, hash } = await issue(kv);
  const weak = await redeem(kv, token, 'short');
  assert.equal(weak.ok, false);
  assert.equal(weak.code, 'weak_password');
  assert.ok(kv.map.has('reset:' + hash), 'the link still works after a rejected password');
  const good = await redeem(kv, token);
  assert.equal(good.ok, true);
});

test('an unknown or empty token is refused without touching any account', async () => {
  const { kv } = await freshEnv();
  const before = kv.map.get('clinic:' + EMAIL).value;
  assert.equal((await redeem(kv, 'not-a-real-token')).code, 'token_not_usable');
  assert.equal((await redeem(kv, '')).code, 'token_missing');
  assert.equal(kv.map.get('clinic:' + EMAIL).value, before);
});

test('redeeming sets the new password, bumps the epoch and signs out existing sessions', async () => {
  const { env, kv } = await freshEnv();
  const cookie = await issueSession(env, JSON.parse(kv.map.get('clinic:' + EMAIL).value));
  const before = await currentClinician(env, new Request('https://atlasworkbench.pages.dev/api/homz/clinic/queue', { headers: { cookie } }));
  assert.equal(before.email, EMAIL, 'the session works before the reset');

  const { token } = await issue(kv);
  assert.equal((await redeem(kv, token)).ok, true);

  const after = await currentClinician(env, new Request('https://atlasworkbench.pages.dev/api/homz/clinic/queue', { headers: { cookie } }));
  assert.equal(after, null, 'the pre-reset session is refused after the reset');

  const account = JSON.parse(kv.map.get('clinic:' + EMAIL).value);
  assert.equal(account.epoch, 1, 'the epoch moved');
  assert.equal(account.hash, await hashPassword('a-brand-new-password', account.salt), 'the stored hash is the new password');
});

test('an older outstanding link for the same account is cancelled', async () => {
  const { kv } = await freshEnv();
  const first = await issue(kv);
  const second = await issue(kv);
  assert.equal((await redeem(kv, second.token)).ok, true);
  const stale = await redeem(kv, first.token);
  assert.equal(stale.ok, false);
  assert.equal(stale.code, 'token_not_usable');
});

test('both steps are audited, and the audit keeps the issuer and the reason', async () => {
  const { kv } = await freshEnv();
  const { token } = await issue(kv);
  await redeem(kv, token);
  const lines = [...kv.map.entries()].filter(([key]) => key.startsWith('audit:')).map(([, entry]) => JSON.parse(entry.value));
  assert.equal(lines.length, 2);
  const issued = lines.find((line) => line.action === 'reset.issue');
  const redeemed = lines.find((line) => line.action === 'reset.redeem');
  assert.equal(issued.actor, 'Mina');
  assert.equal(issued.email, EMAIL);
  assert.match(issued.reason, /forgot password/);
  assert.equal(redeemed.email, EMAIL);
  assert.equal(redeemed.sessions_revoked, true);
  assert.equal(redeemed.tokens_cancelled, 0);
});

test('GET on the endpoint answers 405 so a link scanner cannot consume the token', async () => {
  const response = await onRequestGet();
  assert.equal(response.status, 405);
  const body = await response.json();
  assert.equal(body.error, 'post_only');
});

test('POST redeems, returns no cookie, and never signs the person in', async () => {
  const { env, kv } = await freshEnv();
  const { token } = await issue(kv);
  const response = await onRequestPost({ request: signedRequest(null, { token, password: 'a-brand-new-password' }), env });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('set-cookie'), null, 'redemption must not set a session');
  const body = await response.json();
  assert.equal(body.reset, true);
  assert.equal(body.email, EMAIL);
});

test('POST refuses a weak password with 400 and an unusable token with 404', async () => {
  const { env, kv } = await freshEnv();
  const { token } = await issue(kv);
  const weak = await onRequestPost({ request: signedRequest(null, { token, password: 'short' }), env });
  assert.equal(weak.status, 400);
  assert.equal((await weak.json()).error, 'weak_password');
  const unknown = await onRequestPost({ request: signedRequest(null, { token: 'nope-nope-nope', password: 'a-brand-new-password' }), env });
  assert.equal(unknown.status, 404);
  assert.equal((await unknown.json()).error, 'token_not_usable');
});

test('POST refuses a cross-origin submission', async () => {
  const { env, kv } = await freshEnv();
  const { token } = await issue(kv);
  const request = new Request('https://atlasworkbench.pages.dev/api/homz/clinic/reset', {
    method: 'POST',
    headers: { origin: 'https://evil.example', 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.9' },
    body: JSON.stringify({ token, password: 'a-brand-new-password' }),
  });
  const response = await onRequestPost({ request, env });
  assert.equal(response.status, 403);
});

test('the reset page asks for the token, strips it from the address bar, and posts it once', async () => {
  const { readFileSync } = await import('node:fs');
  const EN = readFileSync(new URL('../atlas-homz/homzdoctor/clinic/index.html', import.meta.url), 'utf8');
  const AR = readFileSync(new URL('../atlas-homz/ar/homzdoctor/clinic/index.html', import.meta.url), 'utf8');
  const JS = readFileSync(new URL('../atlas-homz/homzdoctor/clinic.js', import.meta.url), 'utf8');
  for (const page of [EN, AR]) {
    assert.match(page, /id="hd-reset-view" hidden/, 'the reset card is hidden until a token is present');
    assert.match(page, /id="hd-reset-form"/);
    assert.match(page, /id="hd-reset-password"[^>]*type="password"/);
    assert.match(page, /minlength="12"/);
    assert.match(page, /data-pass-min="12"/);
  }
  assert.match(JS, /searchParams\.get\('reset'\)/, 'the token is read from the query string');
  assert.match(JS, /searchParams\.delete\('reset'\)/, 'the token is removed from the URL');
  assert.match(JS, /history\.replaceState/, 'the token is removed from the history entry');
  assert.match(JS, /'\/api\/homz\/clinic\/reset'/, 'the form posts to the reset endpoint');
  assert.match(JS, /hd-reset-view/);
});

test('the clinic floor is twelve, in the server, the page and the script', async () => {
  const { readFileSync } = await import('node:fs');
  const LIB = readFileSync(new URL('../lib/clinic-reset.mjs', import.meta.url), 'utf8');
  assert.match(LIB, /RESET_MIN_PASSWORD = 12/, 'the clinic reset floor is not twelve');
  const API = readFileSync(new URL('../functions/api/homz/clinic/reset.js', import.meta.url), 'utf8');
  assert.doesNotMatch(API, /\b\d+ characters\b/, 'the reset endpoint types a floor into its message');
  assert.match(API, /\$\{RESET_MIN_PASSWORD\}/, 'the reset message does not read the floor');
  const JS = readFileSync(new URL('../atlas-homz/homzdoctor/clinic.js', import.meta.url), 'utf8');
  assert.doesNotMatch(JS, /password\.length < \d+/, 'the clinic script holds a typed-in floor');
  assert.match(JS, /dataset\.passMin/, 'the clinic script does not read the floor from the page');
});
