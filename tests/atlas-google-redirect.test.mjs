// The same Google sign-in, finished by a redirect when there is no popup to come back to.
//
// Two things are tested and they are different questions: that the redirect route reaches the
// same decision as the popup route, and that a page whose popup closes empty stops looking as if
// nothing happened and offers the way that works.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { onRequestPost as callback } from '../functions/api/auth/google-callback.js';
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
  ATLAS_ACCOUNTS_KV: memKV(),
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
   not one Google just served, so it is refused before anything is written. */
function posted({ tenant = 'homzdoctor', role = 'patient', token = credential, csrf = CSRF, cookie = CSRF, query = '' } = {}) {
  const body = new FormData();
  if (token !== null) body.set('credential', token);
  if (csrf !== null) body.set('g_csrf_token', csrf);
  return new Request(BASE + '/api/auth/google-callback?tenant=' + tenant + (role ? '&role=' + role : '') + query, {
    method: 'POST',
    headers: { ...(cookie ? { cookie: 'g_csrf_token=' + cookie } : {}) },
    body,
  });
}

const locationOf = (response) => String(response.headers.get('location') || '');

test('a redirect that Google posts arrives back signed in, with the site session set', async () => {
  stubFirebase();
  const e = configured();
  const response = await callback({ request: posted(), env: e });
  assert.equal(response.status, 303);
  assert.equal(locationOf(response), BASE + '/homzdoctor/account/?google=signedin');
  assert.match(String(response.headers.get('set-cookie')), /^atlas_homzdoctor=/);
  const user = await findUserByProvider(e, 'firebase', PROJECT, 'firebase-user-1');
  assert.ok(user, 'the redirect creates the same account the popup route would');
  assert.equal((await getMembership(e, 'homzdoctor', user.id)).role, 'patient');
  assert.equal((await tenantCounts(e, 'homzdoctor')).members, 1);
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
  const redirect = await callback({ request: posted(), env: e });
  assert.equal(redirect.status, 303);
  assert.equal(locationOf(redirect), BASE + '/homzdoctor/account/?google=account_has_password');
  assert.equal(redirect.headers.get('set-cookie'), null, 'a refusal sets no session');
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
  const noCookie = await callback({ request: posted({ cookie: null }), env: e });
  assert.equal(noCookie.status, 303);
  assert.equal(locationOf(noCookie), BASE + '/homzdoctor/account/?google=rejected');
  assert.equal(noCookie.headers.get('set-cookie'), null);
  const mismatch = await callback({ request: posted({ cookie: 'a-different-value' }), env: e });
  assert.equal(locationOf(mismatch), BASE + '/homzdoctor/account/?google=rejected');
  assert.equal((await tenantCounts(e, 'homzdoctor')).members, 0, 'nothing is written for a refused post');
});

test('every redirect outcome lands on the account page rather than on a blank one', async () => {
  const e = configured();
  const missing = await callback({ request: posted({ token: null }), env: e });
  assert.equal(missing.status, 303);
  assert.equal(locationOf(missing), BASE + '/homzdoctor/account/?google=google_token_missing');
  const noTenant = await callback({ request: posted({ tenant: '' }), env: e });
  assert.equal(noTenant.status, 404);
});

test('the page switches to the redirect route when the popup closes empty, and says so', () => {
  const page = readFileSync(new URL('../atlas-pages/account.js', import.meta.url), 'utf8');
  assert.match(page, /\/api\/auth\/google-callback/, 'the page knows the route that finishes a redirect');
  assert.match(page, /ux_mode: mode/, 'the same button can be rendered in either mode');
  assert.match(page, /useRedirect/, 'a popup that closes empty has a way out');
  assert.match(page, /win\.closed/, 'the page watches the popup it opened');
  assert.match(page, /google_retry/, 'and tells the person what happened instead of going quiet');
  assert.match(page, /login_uri/, 'the redirect mode is told where to post the credential');
});

test('the sentence a person reads after a failed redirect is written in both languages', () => {
  const strings = readFileSync(new URL('../scripts/account_pages.py', import.meta.url), 'utf8');
  assert.match(strings, /'google_retry': 'Google closed before the sign-in finished/);
  assert.match(strings, /'google_retry': 'نافذة جوجل اتقفلت/);
  assert.match(strings, /'google_failed': 'Google sent you back/);
  assert.match(strings, /'google_failed': 'جوجل رجّعك/);
  assert.match(strings, /'google_retry', 'google_failed'/);
});
