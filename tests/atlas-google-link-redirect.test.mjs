// Connecting Google by redirect instead of by popup.
//
// The rule that matters here is not "it works": it is that the redirect path does not link
// anything before the person has seen the address and pressed the button. A redirect that wrote
// the link on its way through would be a connect nobody agreed to, and it would be invisible.
import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { onRequestPost as intent } from '../functions/api/auth/google-intent.js';
import { onRequestPost as callback } from '../functions/api/auth/google-link-callback.js';
import { onRequestPost as confirm } from '../functions/api/auth/google-link-confirm.js';
import { onRequestGet as pending } from '../functions/api/auth/google-link-pending.js';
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
function firebaseToken(sub = 'firebase-user-google') {
  const header = b64url({ alg: 'RS256', kid: 'k' });
  const claims = b64url({
    iss: 'https://securetoken.google.com/' + PROJECT, aud: PROJECT, sub,
    exp: Math.floor(Date.now() / 1000) + 600, auth_time: Math.floor(Date.now() / 1000),
    firebase: { sign_in_provider: 'google.com', identities: {} },
  });
  return `${header}.${claims}.signature`;
}

function stubFirebase({ email = 'mina@example.com', sub = 'firebase-user-google' } = {}) {
  globalThis.fetch = async (url) => {
    if (String(url).includes('signInWithIdp')) {
      return new Response(JSON.stringify({ idToken: firebaseToken(sub) }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (String(url).includes('accounts:lookup')) {
      return new Response(JSON.stringify({ users: [{ localId: sub, email, emailVerified: true, displayName: 'Mina' }] }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    throw new Error('unexpected fetch ' + url);
  };
}

const CSRF = 'csrf-from-google';
const locationOf = (response) => String(response.headers.get('location') || '');

async function signedIn(env, { email = 'owner@example.com' } = {}) {
  const signup = await import('../functions/api/auth/signup.js');
  const created = await signup.onRequestPost({
    request: new Request(BASE + '/api/auth/signup', {
      method: 'POST', headers: { origin: BASE, 'content-type': 'application/json' },
      body: JSON.stringify({ tenant: 'homzdoctor', role: 'patient', email, name: 'Owner', password: 'a-long-password' }),
    }), env,
  });
  assert.equal(created.status, 201);
  return String(created.headers.get('set-cookie') || '').split(';')[0];
}

/* The intent a connect needs: it names the signed-in account, travels in a cookie, and is spent
   by the callback. Asked for with the session, exactly as the page does it. */
const intentRequest = (cookie, tenant = 'homzdoctor') => new Request(BASE + '/api/auth/google-intent', {
  method: 'POST',
  headers: { origin: BASE, 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
  body: JSON.stringify({ tenant }),
});

async function askIntent(env, cookie) {
  const response = await intent({ request: intentRequest(cookie), env });
  const match = String(response.headers.get('set-cookie') || '').match(/atlas_gi=([^;]+)/);
  return match ? match[1] : '';
}

function posted({ tenant = 'homzdoctor', intentId = '', credential = 'x'.repeat(120), csrf = CSRF, cookie = CSRF } = {}) {
  const body = new FormData();
  body.set('credential', credential);
  body.set('g_csrf_token', csrf);
  const cookies = [cookie ? 'g_csrf_token=' + cookie : '', intentId ? 'atlas_gi=' + intentId : ''].filter(Boolean).join('; ');
  return new Request(BASE + '/api/auth/google-link-callback?tenant=' + tenant, {
    method: 'POST', headers: cookies ? { cookie: cookies } : {}, body,
  });
}

const confirmRequest = (cookie, pendingId, tenant = 'homzdoctor') => new Request(BASE + '/api/auth/google-link-confirm', {
  method: 'POST',
  headers: { origin: BASE, 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
  body: JSON.stringify({ tenant, pending: pendingId }),
});

test('a connect intent made without a session names no account, and is refused', async () => {
  const e = configured();
  const anonymous = await askIntent(e, null);
  assert.ok(anonymous, 'an intent is issued');
  stubFirebase();
  const response = await callback({ request: posted({ intentId: anonymous }), env: e });
  assert.equal(response.status, 303);
  assert.equal(locationOf(response), BASE + '/homzdoctor/account/?google_link=expired');
  assert.equal(await findUserByProvider(e, 'firebase', PROJECT, 'firebase-user-google'), null, 'nothing is written');
});

test('the redirect writes a pending connect, never the connect itself', async () => {
  const e = configured();
  const cookie = await signedIn(e);
  const intentId = await askIntent(e, cookie);
  stubFirebase();
  const response = await callback({ request: posted({ intentId }), env: e });
  assert.equal(response.status, 303);
  const where = locationOf(response);
  assert.match(where, /^https:\/\/atlasworkbench\.pages\.dev\/homzdoctor\/account\/\?google_link=/);
  const user = await findUserByEmail(e, 'owner@example.com');
  assert.equal(user.google_sub || null, null, 'nothing is linked before the person confirms');
  assert.equal(await findUserByProvider(e, 'firebase', PROJECT, 'firebase-user-google'), null);
});

test('the pending connect shows the address to the account it was made for, and no other', async () => {
  const e = configured();
  const cookie = await signedIn(e);
  const intentId = await askIntent(e, cookie);
  stubFirebase();
  const pendingId = decodeURIComponent(locationOf(await callback({ request: posted({ intentId }), env: e })).split('google_link=')[1]);

  const mine = await pending({
    request: new Request(BASE + '/api/auth/google-link-pending?tenant=homzdoctor&pending=' + pendingId, { headers: { cookie } }), env: e,
  });
  assert.equal(mine.status, 200);
  const shown = await mine.json();
  assert.equal(shown.google_email, 'mina@example.com');

  const otherCookie = await signedIn(e, { email: 'someone.else@example.com' });
  const theirs = await pending({
    request: new Request(BASE + '/api/auth/google-link-pending?tenant=homzdoctor&pending=' + pendingId, { headers: { cookie: otherCookie } }), env: e,
  });
  assert.equal(theirs.status, 409, 'a connect made for one account is not readable from another');
  const confirmTheirs = await confirm({ request: confirmRequest(otherCookie, pendingId), env: e });
  assert.equal(confirmTheirs.status, 409, 'and it cannot be confirmed from another');
});

test('confirming links the account, once, and the pending is spent', async () => {
  const e = configured();
  const cookie = await signedIn(e);
  const intentId = await askIntent(e, cookie);
  stubFirebase();
  const pendingId = decodeURIComponent(locationOf(await callback({ request: posted({ intentId }), env: e })).split('google_link=')[1]);

  const done = await confirm({ request: confirmRequest(cookie, pendingId), env: e });
  assert.equal(done.status, 200);
  const body = await done.json();
  assert.equal(body.linked, true);
  assert.equal(body.google_email, 'mina@example.com');
  const user = await findUserByEmail(e, 'owner@example.com');
  /* The subject lives in the per-project link, not on the account: a subject is scoped to a
     Firebase project, so a single field on the account could only ever be right for one site. */
  assert.equal(user.google_sub, undefined, 'the account carries no subject');
  const row = e.ATLAS_ACCOUNTS_DB.raw.prepare('SELECT email FROM provider_links WHERE user_id = ?').get(user.id);
  assert.equal(row.email, 'mina@example.com', 'the address it was joined with is on the link row');
  assert.ok(await findUserByProvider(e, 'firebase', PROJECT, 'firebase-user-google'), 'the per-project link is the record');

  const again = await confirm({ request: confirmRequest(cookie, pendingId), env: e });
  assert.equal(again.status, 410, 'a spent pending is gone, so a refresh cannot write twice');
});

test('a redirect that Google did not make, or one with no ticket, links nothing', async () => {
  const e = configured();
  const cookie = await signedIn(e);
  stubFirebase();
  const noCsrf = await callback({ request: posted({ intentId: await askIntent(e, cookie), cookie: null }), env: e });
  assert.equal(noCsrf.status, 303);
  assert.match(locationOf(noCsrf), /google_link=rejected/);
  const noIntent = await callback({ request: posted({ intentId: '' }), env: e });
  assert.match(locationOf(noIntent), /google_link=expired/);
  assert.equal((await findUserByEmail(e, 'owner@example.com')).google_sub || null, null);
});

test('the page offers the redirect for the connect step, and keeps the confirmation on it', () => {
  const page = readFileSync(new URL('../atlas-pages/account.js', import.meta.url), 'utf8');
  assert.match(page, /\/api\/auth\/google-link-callback/, 'the connect button can finish by redirect');
  assert.match(page, /askIntent|\/api\/auth\/google-intent/, 'and asks for an intent first, in a cookie');
  assert.match(page, /\/api\/auth\/google-link-pending/, 'the address is shown before anything is written');
  assert.match(page, /\/api\/auth\/google-link-confirm/, 'and the button is what writes it');
  assert.match(page, /connect_retry/, 'a popup that closes empty says what happened');
});

test('the connect sentence exists in both languages', () => {
  const strings = readFileSync(new URL('../scripts/account_pages.py', import.meta.url), 'utf8');
  assert.match(strings, /'connect_retry': 'Google closed before the connect finished/);
  assert.match(strings, /'connect_retry': 'نافذة جوجل اتقفلت قبل ما الربط يكمل/);
  /* What matters is that the sentences reach the page's script, not the order they sit in a tuple:
     pinning the literal broke the moment a sentence was added between them. */
  assert.match(strings, /'connect_retry'/, 'the connect sentence reaches the page');
  /* The refusal sentence is not here any more: it comes from the server with the refusal, in the
     state that refusal describes, so there is one copy of it rather than two that can drift. */
});
