// The same Google sign-in, finished by a redirect when there is no popup to come back to.
//
// Two things are tested and they are different questions: that the redirect route reaches the
// same decision as the popup route, and that a page whose popup closes empty stops looking as if
// nothing happened and offers the way that works.
import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { onRequestPost as callback } from '../functions/api/auth/google-callback.js';
import { onRequestPost as intent } from '../functions/api/auth/google-intent.js';
import { onRequestPost as google } from '../functions/api/auth/google.js';
import { findUserByProvider, getMembership, tenantCounts } from '../functions/api/auth/_lib.mjs';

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

function stubFirebase({ user = { localId: 'firebase-user-1', email: 'mina@example.com', emailVerified: true, displayName: 'Mina' } } = {}) {
  globalThis.fetch = async (url) => {
    if (String(url).includes('signInWithIdp')) {
      return new Response(JSON.stringify({ idToken: firebaseToken() }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (String(url).includes('accounts:lookup')) {
      return new Response(JSON.stringify({ users: [user] }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    throw new Error('unexpected fetch ' + url);
  };
}

const credential = 'x'.repeat(120);
const CSRF = 'csrf-value-from-google';

/* Google posts a form here, and sets a cookie holding the same value. A post without the pair is
   not one Google just served, so it is refused before anything is written. Which site the post is
   for travels in the intent cookie the page set before sending the person to Google - never in
   the address, because Google matches the redirect address as a whole string. */
function posted({ tenant = 'homzdoctor', token = credential, csrf = CSRF, cookie = CSRF, intentId = '' } = {}) {
  const body = new FormData();
  if (token !== null) body.set('credential', token);
  if (csrf !== null) body.set('g_csrf_token', csrf);
  const cookies = [cookie ? 'g_csrf_token=' + cookie : '', intentId ? 'atlas_gi=' + intentId : ''].filter(Boolean).join('; ');
  return new Request(BASE + '/api/auth/google-callback?tenant=' + tenant, {
    method: 'POST',
    headers: cookies ? { cookie: cookies } : {},
    body,
  });
}

/* The intent the page asks for before it draws the redirect button. The id comes back in a
   cookie; the tests carry it by hand, which is what a browser does. */
async function askIntent(env, { tenant = 'homzdoctor', role = 'patient' } = {}) {
  const response = await intent({
    request: new Request(BASE + '/api/auth/google-intent', {
      method: 'POST', headers: { origin: BASE, 'content-type': 'application/json' },
      body: JSON.stringify({ tenant, role }),
    }), env,
  });
  const setCookie = String(response.headers.get('set-cookie') || '');
  const match = setCookie.match(/atlas_gi=([^;]+)/);
  return match ? match[1] : '';
}

const locationOf = (response) => String(response.headers.get('location') || '');

test('a redirect that Google posts arrives back signed in, with the site session set', async () => {
  stubFirebase();
  const e = configured();
  const intentId = await askIntent(e);
  assert.ok(intentId, 'the page can ask for an intent');
  const response = await callback({ request: posted({ intentId }), env: e });
  assert.equal(response.status, 303);
  assert.equal(locationOf(response), BASE + '/homzdoctor/account/?google=signedin');
  assert.match(String(response.headers.get('set-cookie')), /^atlas_homzdoctor=/);
  const user = await findUserByProvider(e, 'firebase', PROJECT, 'firebase-user-1');
  assert.ok(user, 'the redirect creates the same account the popup route would');
  assert.equal((await getMembership(e, 'homzdoctor', user.id)).role, 'patient');
  /* The count is of accounts that did something here, not of accounts that exist. */
  assert.equal(e.ATLAS_ACCOUNTS_DB.raw.prepare('SELECT COUNT(*) AS n FROM users').get().n, 1);
});

test('the redirect route decides exactly as the popup route does', async () => {
  // Same address, same password account: the redirect must refuse it too, or the popup is the
  // only door with a lock on it.
  const e = configured();
  const signup = await import('../functions/api/auth/signup.js');
  const created = await signup.onRequestPost({
    request: new Request(BASE + '/api/auth/signup', {
      method: 'POST', headers: { origin: BASE, 'content-type': 'application/json' },
      body: JSON.stringify({ tenant: 'homzdoctor', role: 'patient', email: 'mina@example.com', name: 'Mina', password: 'a-long-password' }),
    }), env: e,
  });
  assert.equal(created.status, 201);
  stubFirebase();
  const redirect = await callback({ request: posted({ intentId: await askIntent(e) }), env: e });
  assert.equal(redirect.status, 303);
  assert.equal(locationOf(redirect), BASE + '/homzdoctor/account/?google=account_has_password');
  assert.doesNotMatch(String(redirect.headers.get('set-cookie')), /atlas_homzdoctor=/, 'a refusal sets no session');
  const popup = await google({
    request: new Request(BASE + '/api/auth/google', {
      method: 'POST', headers: { origin: BASE, 'content-type': 'application/json' },
      body: JSON.stringify({ tenant: 'homzdoctor', credential, role: 'patient' }),
    }), env: e,
  });
  assert.equal(popup.status, 409);
  assert.equal((await popup.json()).error, 'account_has_password');
});

test('a post that Google did not make is refused before it is read', async () => {
  stubFirebase();
  const e = configured();
  const intentId = await askIntent(e);
  const noCookie = await callback({ request: posted({ cookie: null, intentId }), env: e });
  assert.equal(noCookie.status, 303);
  assert.equal(locationOf(noCookie), BASE + '/homzdoctor/account/?google=rejected');
  assert.doesNotMatch(String(noCookie.headers.get('set-cookie')), /atlas_homzdoctor=/, 'nothing is signed in');
  const mismatch = await callback({ request: posted({ cookie: 'a-different-value', intentId: await askIntent(e) }), env: e });
  assert.equal(locationOf(mismatch), BASE + '/homzdoctor/account/?google=rejected');
  assert.equal((await tenantCounts(e, 'homzdoctor')).members, 0, 'nothing is written for a refused post');
});

test('every redirect outcome lands on the account page rather than on a blank one', async () => {
  const e = configured();
  const missing = await callback({ request: posted({ token: null, intentId: await askIntent(e) }), env: e });
  assert.equal(missing.status, 303);
  assert.equal(locationOf(missing), BASE + '/homzdoctor/account/?google=google_token_missing');
  // No intent at all: there is no site to finish a sign-in for, and nothing is written.
  const noIntent = await callback({ request: posted({ intentId: '' }), env: e });
  assert.equal(noIntent.status, 303);
  assert.equal(locationOf(noIntent), BASE + '/homzdoctor/account/?google=expired');
  assert.equal(noIntent.headers.get('set-cookie'), 'atlas_gi=; Path=/api/auth; Max-Age=0; HttpOnly; Secure; SameSite=None');
});

test('an intent is one use, so a replayed post has nothing to stand on', async () => {
  stubFirebase();
  const e = configured();
  const intentId = await askIntent(e);
  const first = await callback({ request: posted({ intentId }), env: e });
  assert.equal(locationOf(first), BASE + '/homzdoctor/account/?google=signedin');
  const replay = await callback({ request: posted({ intentId }), env: e });
  assert.equal(locationOf(replay), BASE + '/homzdoctor/account/?google=expired');
  assert.equal(replay.headers.get('set-cookie'), 'atlas_gi=; Path=/api/auth; Max-Age=0; HttpOnly; Secure; SameSite=None');
});

test('the session and the cleared intent go out as two Set-Cookie headers, not one joined value', async () => {
  /* A cookie a browser cannot parse is dropped, and the person lands on ?google=signedin signed
     out. The connect callback set one cookie and worked; this one set two and did not. */
  stubFirebase();
  const e = configured();
  const response = await callback({ request: posted({ intentId: await askIntent(e) }), env: e });
  const cookies = response.headers.getSetCookie();
  assert.equal(cookies.length, 2, 'two headers');
  assert.match(cookies[0], /^atlas_homzdoctor=/, 'the session first');
  assert.match(cookies[0], /SameSite=Lax/, 'the session keeps its own attributes');
  assert.match(cookies[0], /Path=\//);
  assert.match(cookies[1], /^atlas_gi=;/, 'the spent intent, cleared');
  for (const c of cookies) assert.doesNotMatch(c, /,/, 'no comma inside a cookie value');
});

test('the intent cookie is short-lived, one path, and safe across a cross-site post', async () => {
  const e = configured();
  const response = await intent({
    request: new Request(BASE + '/api/auth/google-intent', {
      method: 'POST', headers: { origin: BASE, 'content-type': 'application/json' },
      body: JSON.stringify({ tenant: 'homzdoctor', role: 'patient' }),
    }), env: e,
  });
  const setCookie = String(response.headers.get('set-cookie') || '');
  assert.match(setCookie, /Max-Age=600/, 'ten minutes, not hours');
  assert.match(setCookie, /Path=\/api\/auth/, 'sent only to the account routes');
  assert.match(setCookie, /HttpOnly/);
  assert.match(setCookie, /Secure/);
  assert.match(setCookie, /SameSite=None/, 'or Google\'s cross-site post would not carry it back');
});

test('the page switches to the redirect route when the popup closes empty, and says so', () => {
  const page = readFileSync(new URL('../atlas-pages/account.js', import.meta.url), 'utf8');
  assert.match(page, /\/api\/auth\/google-callback/, 'the page knows the route that finishes a redirect');
  assert.match(page, /ux_mode: mode/, 'the same button can be rendered in either mode');
  assert.match(page, /useRedirect/, 'a popup that closes empty has a way out');
  assert.match(page, /win\.closed/, 'the page watches the popup it opened');
  assert.match(page, /google_retry/, 'and tells the person what happened instead of going quiet');
  assert.match(page, /login_uri/, 'the redirect mode is told where to post the credential');
  assert.match(page, /\/api\/auth\/google-intent/, 'and asks for an intent rather than putting the site in the address');
  assert.doesNotMatch(page, /google-callback\?tenant=[^']*&ticket=/, 'no ticket in the redirect address');
  assert.doesNotMatch(page, /google-callback\?tenant=/, 'and no query string at all: Google matches the address as a whole string');
});

test('the sentence a person reads after a failed redirect is written in both languages', () => {
  const strings = readFileSync(new URL('../scripts/account_pages.py', import.meta.url), 'utf8');
  assert.match(strings, /'google_retry': 'Google closed before the sign-in finished/);
  assert.match(strings, /'google_retry': 'نافذة جوجل اتقفلت/);
  assert.match(strings, /'google_failed': 'Google sent you back/);
  assert.match(strings, /'google_failed': 'جوجل رجّعك/);
  assert.match(strings, /'google_retry', 'google_failed'/);
});
