// Three questions in the order a person meets them: is this account a member of this site, does
// this Google identity already answer for it, and only then which account the address names.
//
// Asking about the address first is what told a non-member to go and find a password: the sentence
// named a fact about the account that was true but was not their problem. And a member who has a
// password and no Google link was sent away instead of being offered the connection while the
// credential was still in the page's hand.
import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { onRequestPost as google } from '../functions/api/auth/google.js';
import { onRequestPost as confirm } from '../functions/api/auth/google-link-confirm.js';
import { findUserByEmail, findUserByProvider } from '../functions/api/auth/_lib.mjs';

const BASE = 'https://atlasworkbench.pages.dev';
const PROJECT = 'atlas-homzdoctor-auth';
const KEY = 'AIzaSyA-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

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

const configured = () => ({
  ATLAS_ACCOUNTS_KV: memKV(), ATLAS_ACCOUNTS_DB: memDb(),
  ATLAS_GOOGLE_CLIENT_ID: '1234567890-abc.apps.googleusercontent.com',
  ATLAS_GOOGLE_FIREBASE_PROJECT: PROJECT,
  ATLAS_GOOGLE_FIREBASE_KEY: KEY,
  ATLAS_SIGNUP_TENANTS: 'homzdoctor',
});

const b64url = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
function firebaseToken() {
  const header = b64url({ alg: 'RS256', kid: 'k' });
  const claims = b64url({
    iss: 'https://securetoken.google.com/' + PROJECT, aud: PROJECT, sub: 'firebase-user-1',
    exp: Math.floor(Date.now() / 1000) + 600, auth_time: Math.floor(Date.now() / 1000),
    firebase: { sign_in_provider: 'google.com', identities: {} },
  });
  return `${header}.${claims}.signature`;
}

function stubFirebase({ email = 'mina@example.com' } = {}) {
  globalThis.fetch = async (url) => {
    if (String(url).includes('signInWithIdp')) return new Response(JSON.stringify({ idToken: firebaseToken() }), { status: 200, headers: { 'content-type': 'application/json' } });
    if (String(url).includes('accounts:lookup')) return new Response(JSON.stringify({ users: [{ localId: 'firebase-user-1', email, emailVerified: true, displayName: 'Mina' }] }), { status: 200, headers: { 'content-type': 'application/json' } });
    throw new Error('unexpected fetch ' + url);
  };
}

const credential = 'x'.repeat(120);
const attempt = (tenant, role = 'patient') => google({
  request: new Request(BASE + '/api/auth/google', {
    method: 'POST', headers: { origin: BASE, 'content-type': 'application/json' },
    body: JSON.stringify({ tenant, role, credential }),
  }), env: undefined,
});

async function withEnv(env, fn) {
  const response = await google({
    request: new Request(BASE + '/api/auth/google', {
      method: 'POST', headers: { origin: BASE, 'content-type': 'application/json' },
      body: JSON.stringify({ tenant: 'homzdoctor', role: 'patient', credential }),
    }), env,
  });
  return response;
}

/* An account made on another site: it exists, it has a password, and it is a member of nothing
 * here. That is the state the five sites were in tonight. */
async function accountOnAnotherSite(env) {
  const signup = await import('../functions/api/auth/signup.js');
  const created = await signup.onRequestPost({
    request: new Request(BASE + '/api/auth/signup', {
      method: 'POST', headers: { origin: BASE, 'content-type': 'application/json' },
      body: JSON.stringify({ tenant: 'homzdoctor', role: 'patient', email: 'mina@example.com', name: 'Mina', password: 'a-long-password' }),
    }), env,
  });
  assert.equal(created.status, 201);
  // Strip the membership: the account stays, the access to this site does not.
  const kv = env.ATLAS_ACCOUNTS_KV;
  for (const key of [...kv.map.keys()]) if (key.startsWith('member:') || key.includes('member')) kv.map.delete(key);
  return created;
}

test('an account made on another site is offered the Google connection, not sent to ask anyone', async () => {
  stubFirebase();
  const e = configured();
  await accountOnAnotherSite(e);
  const response = await withEnv(e);
  /* No membership is missing - there is no membership to miss. The account does have a password,
     and an account with a password is never taken over by a Google sign-in; the person proves it
     once and the page connects Google. The offer is the answer, and it names no owner. */
  assert.equal(response.status, 409);
  const body = await response.json();
  assert.equal(body.error, 'account_has_password');
  assert.equal(body.can_connect, true);
  assert.doesNotMatch(body.message, /site owner|not a member/i, 'nothing to ask anyone for');
});

test('a member with a password is offered the connection in the same moment', async () => {
  stubFirebase();
  const e = configured();
  const signup = await import('../functions/api/auth/signup.js');
  await signup.onRequestPost({
    request: new Request(BASE + '/api/auth/signup', {
      method: 'POST', headers: { origin: BASE, 'content-type': 'application/json' },
      body: JSON.stringify({ tenant: 'homzdoctor', role: 'patient', email: 'mina@example.com', name: 'Mina', password: 'a-long-password' }),
    }), env: e,
  });
  const response = await withEnv(e);
  assert.equal(response.status, 409);
  const body = await response.json();
  assert.equal(body.error, 'account_has_password');
  assert.equal(body.can_connect, true, 'the page is told it may finish the connection');
  assert.match(body.message, /connect Google to it/, 'and the sentence offers it');
  assert.ok(body.link_offer, 'the offer is an id, so the credential is not kept in the page');
  assert.doesNotMatch(JSON.stringify(body), /x{100}/, 'and the credential is not echoed back');
  assert.equal((await findUserByEmail(e, 'mina@example.com')).google_sub || null, null, 'nothing is linked by the refusal');
});

test('a member whose identity is already linked signs in without touching the address', async () => {
  stubFirebase();
  const e = configured();
  const first = await withEnv(e);
  assert.equal(first.status, 201, 'the first Google sign-in creates the account');
  const again = await withEnv(e);
  assert.equal(again.status, 200);
  assert.equal((await again.json()).email, 'mina@example.com');
});

test('the offer is finished by the session, and by nothing else', async () => {
  stubFirebase();
  const e = configured();
  const signup = await import('../functions/api/auth/signup.js');
  const created = await signup.onRequestPost({
    request: new Request(BASE + '/api/auth/signup', {
      method: 'POST', headers: { origin: BASE, 'content-type': 'application/json' },
      body: JSON.stringify({ tenant: 'homzdoctor', role: 'patient', email: 'mina@example.com', name: 'Mina', password: 'a-long-password' }),
    }), env: e,
  });
  const session = String(created.headers.get('set-cookie') || '').split(';')[0];
  const refused = await withEnv(e);
  const offer = (await refused.json()).link_offer;
  assert.ok(offer);

  // No session: the offer opens nothing.
  const anonymous = await confirm({
    request: new Request(BASE + '/api/auth/google-link-confirm', {
      method: 'POST', headers: { origin: BASE, 'content-type': 'application/json' },
      body: JSON.stringify({ tenant: 'homzdoctor', pending: offer }),
    }), env: e,
  });
  assert.equal(anonymous.status, 401, 'a credential that Google verified is still not a session');
  assert.equal(await findUserByProvider(e, 'firebase', PROJECT, 'firebase-user-1'), null, 'nothing is linked without one');

  // With the session the password sign-in produced, the same offer joins the identity.
  const joined = await confirm({
    request: new Request(BASE + '/api/auth/google-link-confirm', {
      method: 'POST', headers: { origin: BASE, 'content-type': 'application/json', cookie: session },
      body: JSON.stringify({ tenant: 'homzdoctor', pending: offer }),
    }), env: e,
  });
  assert.equal(joined.status, 200);
  assert.equal((await joined.json()).google_email, 'mina@example.com');
  assert.ok(await findUserByProvider(e, 'firebase', PROJECT, 'firebase-user-1'), 'the identity is linked to the account');
});

test('the page holds an offer id, never the credential, and the session finishes the link', () => {
  const page = readFileSync(new URL('../atlas-pages/account.js', import.meta.url), 'utf8');
  assert.doesNotMatch(page, /pendingGoogleLink/, 'the credential is not kept for later');
  assert.match(page, /pendingLinkOffer = result\.data\.link_offer/, 'the offer id is what is kept');
  const start = page.indexOf("var result = await post('/api/auth/signin'");
  assert.notEqual(start, -1, 'the password sign-in is the place this happens');
  const body = page.slice(start, start + 1200);
  assert.match(body, /google-link-confirm/, 'and the session, not the credential, finishes the link');
  assert.match(body, /pendingLinkOffer = null/, 'the offer is dropped once used');
  assert.match(body, /connect_done/, 'and the page says the connection was made');
});
