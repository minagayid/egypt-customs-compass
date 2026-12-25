// Google sign-in: the provider exchange, who the token belongs to, and what the account it
// lands in is allowed to be. The tests that matter are the ones about not trusting the token,
// not merging two identities on an address, and not handing out an appointed role.
import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost as google, onRequestGet as googleStatus } from '../functions/api/auth/google.js';
import { onRequestPost as signin } from '../functions/api/auth/signin.js';
import { onRequestGet as setup } from '../functions/api/auth/setup.js';
import { firebaseSignInWithGoogle } from '../lib/atlas-production/firebase-provider.mjs';
import { lookupVerifiedIdentity } from '../lib/atlas-production/firebase-verified-identity.mjs';
import { findUserByProvider, getMembership, tenantCounts } from '../functions/api/auth/_lib.mjs';


/* One account in the store, whatever route made it: the count that matters when the question is
   "did this create a second account" is the number of rows, not the number of people who acted. */
const accounts = (e) => e.ATLAS_ACCOUNTS_DB.raw.prepare('SELECT COUNT(*) AS n FROM users').get().n;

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

/* A Firebase token with the shape the identity check reads. Its signature is never trusted on
 * its own: accounts.lookup is what decides, and that is stubbed per test. */
function firebaseToken({ project = PROJECT, sub = 'firebase-user-1', provider = 'google.com', exp = Math.floor(Date.now() / 1000) + 600 } = {}) {
  const header = b64url({ alg: 'RS256', kid: 'k' });
  const claims = b64url({
    iss: 'https://securetoken.google.com/' + project, aud: project, sub, exp,
    auth_time: Math.floor(Date.now() / 1000), firebase: { sign_in_provider: provider, identities: {} },
  });
  return `${header}.${claims}.signature`;
}

/* One stub for the two calls the route makes: the exchange, and who the token belongs to. */
function stubFirebase({ user = { localId: 'firebase-user-1', email: 'mina@example.com', emailVerified: true, displayName: 'Mina' }, exchangeStatus = 200, lookupStatus = 200 } = {}) {
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), body: init.body ? JSON.parse(init.body) : null });
    if (String(url).includes('signInWithIdp')) {
      if (exchangeStatus !== 200) return new Response('{}', { status: exchangeStatus });
      return new Response(JSON.stringify({ idToken: firebaseToken() }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (String(url).includes('accounts:lookup')) {
      if (lookupStatus !== 200) return new Response('{}', { status: lookupStatus });
      return new Response(JSON.stringify({ users: [user] }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    throw new Error('unexpected fetch ' + url);
  };
  return calls;
}

/* A site that offers two kinds of account cannot have one picked for it, so these requests carry
   the choice the way the page does - except where a test is about the refusal for leaving it out. */
const post = (body, origin = BASE) => new Request(BASE + '/api/auth/google', {
  method: 'POST',
  headers: { origin, 'content-type': 'application/json' },
  body: JSON.stringify({ role: 'patient', ...body }),
});
const postWithoutRole = (body) => new Request(BASE + '/api/auth/google', {
  method: 'POST',
  headers: { origin: BASE, 'content-type': 'application/json' },
  body: JSON.stringify(body),
});
const credential = 'x'.repeat(120);
const cookieOf = (response) => String(response.headers.get('set-cookie') || '').split(';')[0];
const postWith = (body, cookie) => new Request(BASE + '/api/auth/google-link', {
  method: 'POST',
  headers: { origin: BASE, 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
  body: JSON.stringify(body),
});

test('the provider exchange sends the Google token as an id_token for google.com', async () => {
  const seen = [];
  const result = await firebaseSignInWithGoogle({
    googleIdToken: credential, requestUri: BASE + '/', webApiKey: KEY,
    request: async (url, init) => {
      seen.push({ url, body: JSON.parse(init.body) });
      return new Response(JSON.stringify({ idToken: firebaseToken() }), { status: 200 });
    },
  });
  assert.equal(result.status, 'ok');
  assert.match(seen[0].url, /accounts:signInWithIdp\?key=/);
  assert.match(seen[0].body.postBody, /^id_token=x+&providerId=google\.com$/);
  assert.equal(seen[0].body.requestUri, BASE + '/');
});

test('a provider that refuses the token is a refusal, and an outage is an outage', async () => {
  const denied = await firebaseSignInWithGoogle({ googleIdToken: credential, requestUri: BASE + '/', webApiKey: KEY, request: async () => new Response('{}', { status: 400 }) });
  assert.equal(denied.status, 'denied');
  const down = await firebaseSignInWithGoogle({ googleIdToken: credential, requestUri: BASE + '/', webApiKey: KEY, request: async () => new Response('{}', { status: 503 }) });
  assert.equal(down.status, 'unavailable');
  const noKey = await firebaseSignInWithGoogle({ googleIdToken: credential, requestUri: BASE + '/', webApiKey: 'short' });
  assert.equal(noKey.status, 'unavailable');
  const short = await firebaseSignInWithGoogle({ googleIdToken: 'short', requestUri: BASE + '/', webApiKey: KEY });
  assert.equal(short.status, 'denied');
});

test('the identity check keeps its password-only rule unless the caller widens it', async () => {
  const token = firebaseToken();
  const request = async () => new Response(JSON.stringify({ users: [{ localId: 'firebase-user-1', email: 'mina@example.com', emailVerified: true, displayName: 'Mina' }] }), { status: 200 });
  const closed = await lookupVerifiedIdentity({ projectId: PROJECT, webApiKey: KEY, idToken: token, request });
  assert.equal(closed.status, 'denied', 'the verified production lane must not accept a Google sign-in');
  const open = await lookupVerifiedIdentity({ projectId: PROJECT, webApiKey: KEY, idToken: token, request, allowProviders: ['google.com'] });
  assert.equal(open.status, 'verified');
  assert.equal(open.identity.subject, 'firebase-user-1');
  assert.equal(open.identity.name, 'Mina');
});

test('an unconfigured deployment says so, and offers no door', async () => {
  const e = { ATLAS_ACCOUNTS_KV: memKV(), ATLAS_ACCOUNTS_DB: memDb() };
  const response = await google({ request: post({ tenant: 'homzdoctor', credential }), env: e });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error, 'google_not_configured');
  const status = await googleStatus({ request: new Request(BASE + '/api/auth/google?tenant=homzdoctor'), env: e });
  assert.equal((await status.json()).configured, false);
  const setupResponse = await setup({ request: new Request(BASE + '/api/auth/setup?tenant=homzdoctor'), env: e });
  const setupBody = await setupResponse.json();
  assert.equal(setupBody.google, false);
  assert.equal(setupBody.google_client_id, null);
});

test('the site-specific names the Pages project already holds are enough on their own', async () => {
  // The project carries the Firebase half under HOMZDOCTOR names; only the client id is new.
  // This is the shape that will be deployed, and it must not need a second copy of anything.
  const e = {
    ATLAS_ACCOUNTS_KV: memKV(), ATLAS_ACCOUNTS_DB: memDb(),
    ATLAS_PROD_GOOGLE_CLIENT_ID_HOMZDOCTOR: '1234567890-abc.apps.googleusercontent.com',
    ATLAS_PROD_FIREBASE_PROJECT_ID_HOMZDOCTOR: PROJECT,
    ATLAS_PROD_FIREBASE_WEB_API_KEY_HOMZDOCTOR: KEY,
    ATLAS_SIGNUP_TENANTS: 'homzdoctor',
  };
  const body = await (await setup({ request: new Request(BASE + '/api/auth/setup?tenant=homzdoctor'), env: e })).json();
  assert.equal(body.google, true);
  assert.equal(body.google_client_id, '1234567890-abc.apps.googleusercontent.com');
  // Another site is not configured by HomzDoctor's variables.
  const other = await (await setup({ request: new Request(BASE + '/api/auth/setup?tenant=procad'), env: e })).json();
  assert.equal(other.google, false);
  stubFirebase();
  const response = await google({ request: post({ tenant: 'homzdoctor', credential }), env: e });
  assert.equal(response.status, 201);
});

test('a configured deployment tells the page which client id to use', async () => {
  const response = await setup({ request: new Request(BASE + '/api/auth/setup?tenant=homzdoctor'), env: configured() });
  const body = await response.json();
  assert.equal(body.google, true);
  assert.equal(body.google_client_id, '1234567890-abc.apps.googleusercontent.com');
});

test('a Google sign-in that names no role is refused, and is told which roles exist', async () => {
  stubFirebase();
  const e = configured();
  const response = await google({ request: postWithoutRole({ tenant: 'homzdoctor', credential }), env: e });
  assert.equal(response.status, 400);
  const body = await response.json();
  assert.equal(body.error, 'role_required');
  assert.match(body.message, /patient/, 'the sentence names the first role the site offers');
  assert.match(body.message, /doctor/, 'and the second, so the person knows what to pick');
  assert.equal(accounts(e), 0, 'a refusal writes no account');
});

test('a doctor who signs in with Google gets a doctor membership that is still unverified', async () => {
  stubFirebase();
  const e = configured();
  const response = await google({ request: post({ tenant: 'homzdoctor', credential, role: 'doctor' }), env: e });
  assert.equal(response.status, 201);
  assert.equal((await response.json()).role, 'doctor');
  const user = await findUserByProvider(e, 'firebase', PROJECT, 'firebase-user-1');
  const membership = await getMembership(e, 'homzdoctor', user.id);
  assert.equal(membership.role, 'doctor');
  assert.equal(membership.verified_at, null, 'the licence is still a claim until the owner checks it');
});

test('a first Google sign-in creates one account, one membership, and one session', async () => {
  stubFirebase();
  const e = configured();
  const response = await google({ request: post({ tenant: 'homzdoctor', credential }), env: e });
  assert.equal(response.status, 201);
  const body = await response.json();
  assert.equal(body.signed_in, true);
  assert.equal(body.email, 'mina@example.com');
  assert.equal(body.role, 'patient');
  assert.match(String(response.headers.get('set-cookie')), /^atlas_homzdoctor=/);
  const linked = await findUserByProvider(e, 'firebase', PROJECT, 'firebase-user-1');
  assert.ok(linked, 'the identity is linked to the account it created');
  assert.equal(linked.hash, null, 'no password hash is stored for an account that has no password');
  assert.equal((await getMembership(e, 'homzdoctor', linked.id)).role, 'patient');
  /* The count is of accounts that did something here, not of accounts that exist: a person who
     has signed in and done nothing yet is not in it. */
  const counts = await tenantCounts(e, 'homzdoctor');
  assert.equal(counts.members, 0);
});

test('signing in again is the same account, not a second one', async () => {
  stubFirebase();
  const e = configured();
  await google({ request: post({ tenant: 'homzdoctor', credential }), env: e });
  const again = await google({ request: post({ tenant: 'homzdoctor', credential }), env: e });
  assert.equal(again.status, 200);
  assert.equal(e.ATLAS_ACCOUNTS_DB.raw.prepare('SELECT COUNT(*) AS n FROM users').get().n, 1, 'one account, not two');
});

test('an appointed role is never granted by a Google sign-in', async () => {
  stubFirebase();
  const e = configured();
  await google({ request: post({ tenant: 'homzdoctor', credential }), env: e });
  const user = await findUserByProvider(e, 'firebase', PROJECT, 'firebase-user-1');
  const membership = await getMembership(e, 'homzdoctor', user.id);
  assert.equal(membership.role, 'patient', 'the role the person chose, not one appointed later');
  assert.notEqual(membership.role, 'reviewer');
});

test('an existing password account is not taken over by the same address', async () => {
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
  const response = await google({ request: post({ tenant: 'homzdoctor', credential }), env: e });
  assert.equal(response.status, 409);
  assert.equal((await response.json()).error, 'account_has_password');
  assert.equal(accounts(e), 1, 'no second account was made');
});

test('the 409 can only be told to an address Google has confirmed', async () => {
  // The order is the promise: "an account with this address already exists" is an answer about
  // someone else's account, so it may only be given to a caller who proved control of the
  // address at Google. An unconfirmed address gets the unverified answer and learns nothing.
  const e = configured();
  const signup = await import('../functions/api/auth/signup.js');
  const created = await signup.onRequestPost({
    request: new Request(BASE + '/api/auth/signup', {
      method: 'POST', headers: { origin: BASE, 'content-type': 'application/json' },
      body: JSON.stringify({ tenant: 'homzdoctor', role: 'patient', email: 'mina@example.com', name: 'Mina', password: 'a-long-password' }),
    }), env: e,
  });
  assert.equal(created.status, 201);
  stubFirebase({ user: { localId: 'firebase-user-1', email: 'mina@example.com', emailVerified: false, displayName: 'Mina' } });
  const response = await google({ request: post({ tenant: 'homzdoctor', credential }), env: e });
  assert.equal(response.status, 403, 'not 409: the address was never confirmed');
  assert.equal((await response.json()).error, 'google_email_unverified');
  // And the same identity, once confirmed, does get the 409.
  stubFirebase();
  const confirmed = await google({ request: post({ tenant: 'homzdoctor', credential }), env: e });
  assert.equal(confirmed.status, 409);
  assert.equal((await confirmed.json()).error, 'account_has_password');
});

test('the same Google account signs in on a second site, with a session of its own', async () => {
  stubFirebase();
  const e = configured();
  await google({ request: post({ tenant: 'homzdoctor', credential }), env: e });
  const other = await google({ request: post({ tenant: 'procad', credential }), env: e });
  /* One account, six sites: the identity answers for the same account on the second site, and the
     session is that site's own, so the six stay independent. */
  assert.equal(other.status, 200);
  assert.match(String(other.headers.get('set-cookie')), /^atlas_procad=/);
  assert.equal(accounts(e), 1, 'the same account, not a second one');
});

test('a closed site refuses a new Google account and says who opens one', async () => {
  stubFirebase();
  const e = { ...configured(), ATLAS_SIGNUP_TENANTS: '' };
  const response = await google({ request: post({ tenant: 'homzdoctor', credential }), env: e });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error, 'signup_closed');
  assert.equal(accounts(e), 0);
});

test('an unconfirmed Google address cannot become an account', async () => {
  // The token's subject and the record's id must match, or the check refuses for the other
  // reason (a token for someone else) and this test would pass without testing the address.
  stubFirebase({ user: { localId: 'firebase-user-1', email: 'mina@example.com', emailVerified: false, displayName: 'Mina' } });
  const e = configured();
  const response = await google({ request: post({ tenant: 'homzdoctor', credential }), env: e });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error, 'google_email_unverified');
  assert.equal((await tenantCounts(e, 'homzdoctor')).members, 0);
});

test('an outage is said plainly, with the promise the page shows', async () => {
  stubFirebase({ exchangeStatus: 503 });
  const e = configured();
  const response = await google({ request: post({ tenant: 'homzdoctor', credential }), env: e });
  assert.equal(response.status, 503);
  const body = await response.json();
  assert.equal(body.error, 'google_unavailable');
  assert.match(body.message, /nothing you typed was lost/);
});

test('a cross-origin post is refused before anything is exchanged', async () => {
  const calls = stubFirebase();
  const e = configured();
  const response = await google({ request: post({ tenant: 'homzdoctor', credential }, 'https://evil.example'), env: e });
  assert.equal(response.status, 403);
  assert.equal(calls.length, 0);
});

test('a password sign-in on a Google account is refused, in the same sentence as a wrong password', async () => {
  stubFirebase();
  const e = configured();
  await google({ request: post({ tenant: 'homzdoctor', credential }), env: e });
  const response = await signin({
    request: new Request(BASE + '/api/auth/signin', {
      method: 'POST', headers: { origin: BASE, 'content-type': 'application/json' },
      body: JSON.stringify({ tenant: 'homzdoctor', role: 'patient', email: 'mina@example.com', password: 'anything-at-all' }),
    }), env: e,
  });
  assert.equal(response.status, 401);
  const body = await response.json();
  assert.equal(body.error, 'bad_credentials');
  assert.equal(response.headers.get('set-cookie'), null);
});

/* ------------------------------------------------------- connecting an account */

test('connecting needs a session, and a credential alone opens nothing', async () => {
  const { onRequestPost: link } = await import('../functions/api/auth/google-link.js');
  const calls = stubFirebase();
  const e = configured();
  const response = await link({ request: post({ tenant: 'homzdoctor', credential }), env: e });
  assert.equal(response.status, 401);
  assert.equal((await response.json()).error, 'signed_out');
  assert.equal(calls.length, 0, 'nothing is exchanged for a caller with no session');
});

test('a signed-in person connects Google to their own account, and signs in with it afterwards', async () => {
  const { onRequestPost: link } = await import('../functions/api/auth/google-link.js');
  const e = configured();
  // An owner-created account with a password, exactly the shape the deploy owner will make.
  const signup = await import('../functions/api/auth/signup.js');
  const created = await signup.onRequestPost({
    request: new Request(BASE + '/api/auth/signup', {
      method: 'POST', headers: { origin: BASE, 'content-type': 'application/json' },
      body: JSON.stringify({ tenant: 'homzdoctor', role: 'patient', email: 'mina@example.com', name: 'Mina', password: 'a-long-password' }),
    }), env: e,
  });
  assert.equal(created.status, 201);
  const session = cookieOf(created);

  // Before connecting, Google is refused: the address already belongs to an account.
  stubFirebase();
  const before = await google({ request: post({ tenant: 'homzdoctor', credential }), env: e });
  assert.equal(before.status, 409);

  // Connecting, signed in, to the same address: allowed, and it names both sides.
  const linked = await link({ request: postWith({ tenant: 'homzdoctor', credential }, session), env: e });
  assert.equal(linked.status, 200);
  const body = await linked.json();
  assert.equal(body.linked, true);
  assert.equal(body.google_email, 'mina@example.com');
  assert.equal(body.account_email, 'mina@example.com');
  const user = await findUserByProvider(e, 'firebase', PROJECT, 'firebase-user-1');
  assert.ok(user, 'the identity is linked to the signed-in account');

  // And now the sign-in route signs that same account in with Google.
  const after = await google({ request: post({ tenant: 'homzdoctor', credential }), env: e });
  assert.equal(after.status, 200);
  assert.equal((await after.json()).email, 'mina@example.com');
  assert.equal(accounts(e), 1, 'still one account');
});

test('an identity already connected elsewhere is refused, and nothing is written', async () => {
  const { onRequestPost: link } = await import('../functions/api/auth/google-link.js');
  const e = configured();
  const signup = await import('../functions/api/auth/signup.js');
  const make = (email) => signup.onRequestPost({
    request: new Request(BASE + '/api/auth/signup', {
      method: 'POST', headers: { origin: BASE, 'content-type': 'application/json' },
      body: JSON.stringify({ tenant: 'homzdoctor', role: 'patient', email, name: 'Person', password: 'a-long-password' }),
    }), env: e,
  });
  const first = await make('one@example.com');
  const second = await make('two@example.com');
  const firstSession = cookieOf(first), secondSession = cookieOf(second);
  stubFirebase({ user: { localId: 'firebase-user-1', email: 'one@example.com', emailVerified: true, displayName: 'One' } });
  assert.equal((await link({ request: postWith({ tenant: 'homzdoctor', credential }, firstSession), env: e })).status, 200);
  // The same Google identity, from the other account, must not move or duplicate.
  const again = await link({ request: postWith({ tenant: 'homzdoctor', credential }, secondSession), env: e });
  assert.equal(again.status, 409);
  assert.equal((await again.json()).error, 'google_linked_elsewhere');
  const owner = await findUserByProvider(e, 'firebase', PROJECT, 'firebase-user-1');
  assert.equal(owner.email, 'one@example.com', 'the link did not move');
});

test('an unconfirmed Google address cannot be connected, in the same place sign-in refuses it', async () => {
  const { onRequestPost: link } = await import('../functions/api/auth/google-link.js');
  const e = configured();
  const signup = await import('../functions/api/auth/signup.js');
  const created = await signup.onRequestPost({
    request: new Request(BASE + '/api/auth/signup', {
      method: 'POST', headers: { origin: BASE, 'content-type': 'application/json' },
      body: JSON.stringify({ tenant: 'homzdoctor', role: 'patient', email: 'mina@example.com', name: 'Mina', password: 'a-long-password' }),
    }), env: e,
  });
  stubFirebase({ user: { localId: 'firebase-user-1', email: 'mina@example.com', emailVerified: false, displayName: 'Mina' } });
  const response = await link({ request: postWith({ tenant: 'homzdoctor', credential }, cookieOf(created)), env: e });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error, 'google_email_unverified');
  assert.equal(await findUserByProvider(e, 'firebase', PROJECT, 'firebase-user-1'), null);
});

/* --------------------------------------------------- claiming a passwordless account */

// An account the owner created for someone who will always enter with Google: no password,
// no Google identity yet. Exactly the shape the deploy owner will create for HomzDoctor.
async function passwordlessAccount(e, email) {
  const { putUser, addMembership, randomId } = await import('../functions/api/auth/_lib.mjs');
  const user = await putUser(e, {
    id: randomId(), email, name: 'Invited', org: '', salt: null, iterations: 0, hash: null,
    epoch: 0, created_at: new Date().toISOString(), verified_at: null, signup_via: 'owner',
  });
  await addMembership(e, 'homzdoctor', user.id, 'member');
  return user;
}

test('a passwordless unclaimed account is claimed by the address Google confirmed', async () => {
  const e = configured();
  const invited = await passwordlessAccount(e, 'mina@example.com');
  stubFirebase();
  const response = await google({ request: post({ tenant: 'homzdoctor', credential }), env: e });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.signed_in, true);
  assert.equal(body.email, 'mina@example.com');
  assert.match(String(response.headers.get('set-cookie')), /^atlas_homzdoctor=/);
  const linked = await findUserByProvider(e, 'firebase', PROJECT, 'firebase-user-1');
  assert.equal(linked.id, invited.id, 'the identity was attached to the invited account, not a new one');
  assert.equal(accounts(e), 1, 'no second account was created');
  // And the next sign-in is an ordinary one.
  const again = await google({ request: post({ tenant: 'homzdoctor', credential }), env: e });
  assert.equal(again.status, 200);
});

test('a passwordless account is not claimed by a different address', async () => {
  // The one that matters: an invited account must only be claimable by the address it was
  // made for. A different verified Google address gets nothing, and the account stays open.
  // Closed site: the stranger is refused outright and the invited account stays untouched.
  const closed = { ...configured(), ATLAS_SIGNUP_TENANTS: '' };
  const invited = await passwordlessAccount(closed, 'mina@example.com');
  stubFirebase({ user: { localId: 'firebase-user-1', email: 'someone.else@example.com', emailVerified: true, displayName: 'Someone' } });
  const response = await google({ request: post({ tenant: 'homzdoctor', credential }), env: closed });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error, 'signup_closed');
  let after = closed.ATLAS_ACCOUNTS_DB.raw.prepare('SELECT * FROM users WHERE id = ?').get(invited.id);
  assert.equal(after.google_sub, undefined, 'the invited account carries no Google identity');
  assert.equal(await findUserByProvider(closed, 'firebase', PROJECT, 'firebase-user-1'), null);

  // Open site: the stranger gets their own account, and the invited one is still not claimed.
  const open = configured();
  const other = await passwordlessAccount(open, 'mina@example.com');
  stubFirebase({ user: { localId: 'firebase-user-1', email: 'someone.else@example.com', emailVerified: true, displayName: 'Someone' } });
  const made = await google({ request: post({ tenant: 'homzdoctor', credential }), env: open });
  assert.equal(made.status, 201, 'their own account, not somebody else\'s');
  const claimer = await findUserByProvider(open, 'firebase', PROJECT, 'firebase-user-1');
  assert.notEqual(claimer.id, other.id, 'the identity is on a new account, never on the invited one');
  const untouched = open.ATLAS_ACCOUNTS_DB.raw.prepare('SELECT * FROM users WHERE id = ?').get(other.id);
  assert.equal(untouched.google_sub, undefined);
});

test('an account with a password is still refused, and an account already linked is still refused', async () => {
  const e = configured();
  const signup = await import('../functions/api/auth/signup.js');
  const withPassword = await signup.onRequestPost({
    request: new Request(BASE + '/api/auth/signup', {
      method: 'POST', headers: { origin: BASE, 'content-type': 'application/json' },
      body: JSON.stringify({ tenant: 'homzdoctor', role: 'patient', email: 'mina@example.com', name: 'Mina', password: 'a-long-password' }),
    }), env: e,
  });
  assert.equal(withPassword.status, 201);
  stubFirebase();
  const refused = await google({ request: post({ tenant: 'homzdoctor', credential }), env: e });
  assert.equal(refused.status, 409);
  assert.equal((await refused.json()).error, 'account_has_password');

  /* An invited account that already carries a different Google identity refuses as well. The link
     is a row of its own now, so the state is written the way the code writes it rather than by
     putting fields on the person record that no longer exist. */
  const e2 = configured();
  const invited = await passwordlessAccount(e2, 'mina@example.com');
  const { linkProvider } = await import('../functions/api/auth/_lib.mjs');
  await linkProvider(e2, 'firebase', PROJECT, 'firebase-user-other', invited.id);
  stubFirebase();
  const second = await google({ request: post({ tenant: 'homzdoctor', credential }), env: e2 });
  assert.equal(second.status, 409);
  assert.equal((await second.json()).error, 'account_linked_elsewhere');
});

test('no usable hash means no password, whatever shape the record has', async () => {
  // The deploy owner asked what shape to write. The answer is "any shape with no usable hash",
  // because the route decides from the fields and never from a flag.
  const { putUser, addMembership, randomId } = await import('../functions/api/auth/_lib.mjs');
  const variants = [
    ['absent', undefined, undefined],
    ['null', null, null],
    ['empty string', '', ''],
    ['whitespace', '   ', 'salt'],
  ];
  for (const [label, hash, salt] of variants) {
    const e = configured();
    const user = await putUser(e, {
      id: randomId(), email: 'mina@example.com', name: 'Invited', org: '',
      ...(hash === undefined ? {} : { hash }), ...(salt === undefined ? {} : { salt }),
      iterations: 0, epoch: 0, created_at: new Date().toISOString(),
    });
    await addMembership(e, 'homzdoctor', user.id, 'member');
    stubFirebase();
    const response = await google({ request: post({ tenant: 'homzdoctor', credential }), env: e });
    assert.equal(response.status, 200, label + ': claimable');
  }

  // And a real hash is a password, even if it is the hash of an empty string.
  const e = configured();
  const real = await putUser(e, {
    id: randomId(), email: 'mina@example.com', name: 'Mina', org: '',
    hash: 'a'.repeat(64), salt: 'a-real-salt', iterations: 100000, epoch: 0,
    created_at: new Date().toISOString(),
  });
  await addMembership(e, 'homzdoctor', real.id, 'member');
  stubFirebase();
  const refused = await google({ request: post({ tenant: 'homzdoctor', credential }), env: e });
  assert.equal(refused.status, 409);
  assert.equal((await refused.json()).error, 'account_has_password');
});
