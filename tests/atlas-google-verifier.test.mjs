// The verifier, exercised at its own boundary with a mocked provider.
//
// No Google credential, no network, no production call: `fetch` is replaced for the length of each
// test, and the real route, the real exchange and the real claim checks all run against the answers
// this file writes. Every negative asserts the same two things beyond its status: no session cookie,
// and nothing written to the accounts database.
import test from 'node:test';
import assert from 'node:assert/strict';
import { memDb } from './helpers/d1.mjs';
import { onRequestPost as google } from '../functions/api/auth/google.js';

const BASE = 'https://atlasworkbench.pages.dev';
const PROJECT = 'atlas-genopedia-auth';
const KEY = 'k'.repeat(30);

function memKV() {
  const map = new Map();
  return {
    map,
    async get(k) { const e = map.get(k); return e ? e.value : null; },
    async put(k, v) { map.set(k, { value: String(v) }); },
    async delete(k) { map.delete(k); },
    async list() { return { keys: [], list_complete: true }; },
  };
}

const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const jwt = (claims) => [b64({ alg: 'RS256', typ: 'JWT' }), b64(claims), 'c2lnbmF0dXJl'].join('.');
const now = () => Math.floor(Date.now() / 1000);

function claims(over = {}) {
  return {
    iss: 'https://securetoken.google.com/' + PROJECT, aud: PROJECT, sub: 'uid-1',
    exp: now() + 600, iat: now() - 10, auth_time: now() - 10,
    firebase: { sign_in_provider: 'google.com', identities: {} },
    ...over,
  };
}

/* One mocked provider: the Google-for-Firebase exchange answers with a Firebase token, and the
 * accounts.lookup answer is whatever the test says it is. */
function provider({ lookup, firebaseToken }) {
  const seen = [];
  const fetchImpl = async (url, init) => {
    seen.push(String(url));
    if (String(url).includes('accounts:signInWithIdp')) {
      return new Response(JSON.stringify({ idToken: firebaseToken || jwt(claims()), refreshToken: 'r'.repeat(20) }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (String(url).includes('accounts:lookup')) {
      const body = typeof lookup === 'function' ? lookup() : lookup;
      return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    throw new Error('unexpected call ' + url);
  };
  return { fetchImpl, seen };
}

function envFor(site = 'genopedia') {
  const upper = site.toUpperCase();
  return {
    ATLAS_ACCOUNTS_KV: memKV(),
    ATLAS_ACCOUNTS_DB: memDb(),
    ATLAS_SIGNUP_TENANTS: 'genopedia,dentaloop',
    ['ATLAS_PROD_GOOGLE_CLIENT_ID_' + upper]: site + '-client.apps.googleusercontent.com',
    ['ATLAS_PROD_FIREBASE_PROJECT_ID_' + upper]: 'atlas-' + site + '-auth',
    ['ATLAS_PROD_FIREBASE_WEB_API_KEY_' + upper]: KEY,
  };
}

const post = (body) => new Request(BASE + '/api/auth/google', {
  method: 'POST', headers: { origin: BASE, 'content-type': 'application/json' }, body: JSON.stringify(body),
});

const written = (env) => ({
  users: env.ATLAS_ACCOUNTS_DB.raw.prepare('SELECT count(*) AS n FROM users').get().n,
  sessions: env.ATLAS_ACCOUNTS_DB.raw.prepare('SELECT count(*) AS n FROM sessions').get().n,
  links: env.ATLAS_ACCOUNTS_DB.raw.prepare('SELECT count(*) AS n FROM provider_links').get().n,
});

async function signIn(env, { site = 'genopedia', lookup, firebaseToken, role } = {}) {
  const mocked = provider({ lookup, firebaseToken });
  const original = globalThis.fetch;
  globalThis.fetch = mocked.fetchImpl;
  try {
    const response = await google({ request: post({ tenant: site, credential: 'g'.repeat(120), ...(role ? { role } : {}) }), env });
    const body = await response.json().catch(() => ({}));
    return { response, body, calls: mocked.seen };
  } finally { globalThis.fetch = original; }
}

const good = () => ({ users: [{ localId: 'uid-1', email: 'mina@example.com', emailVerified: true, displayName: 'Mina' }] });

test('a valid identity signs in, which is what makes the negatives mean something', async () => {
  const env = envFor();
  const { response, body } = await signIn(env, { lookup: good() });
  assert.equal(response.status, 201);
  assert.equal(body.signed_in, true);
  assert.ok(response.headers.get('set-cookie'), 'a session cookie is issued');
  assert.deepEqual(written(env), { users: 1, sessions: 1, links: 1 });
});

test('wrong issuer: a token from another issuer is refused, no session, nothing written', async () => {
  const env = envFor();
  const token = jwt(claims({ iss: 'https://securetoken.google.com/somewhere-else' }));
  const { response } = await signIn(env, { lookup: good(), firebaseToken: token });
  assert.equal(response.status, 401);
  assert.equal(response.headers.get('set-cookie'), null);
  assert.deepEqual(written(env), { users: 0, sessions: 0, links: 0 });
});

test('wrong audience: a token minted for another audience is refused', async () => {
  const env = envFor();
  const token = jwt(claims({ aud: 'another-project' }));
  const { response } = await signIn(env, { lookup: good(), firebaseToken: token });
  assert.equal(response.status, 401);
  assert.equal(response.headers.get('set-cookie'), null);
  assert.deepEqual(written(env), { users: 0, sessions: 0, links: 0 });
});

test('wrong project: a token minted for customs presented at genopedia is refused', async () => {
  const env = envFor('genopedia');
  const token = jwt(claims({ iss: 'https://securetoken.google.com/atlas-customs-auth', aud: 'atlas-customs-auth' }));
  const { response } = await signIn(env, { lookup: good(), firebaseToken: token });
  assert.equal(response.status, 401);
  assert.equal(response.headers.get('set-cookie'), null);
  assert.deepEqual(written(env), { users: 0, sessions: 0, links: 0 });
});

test('expired token: an hour past expiry is refused', async () => {
  const env = envFor();
  const token = jwt(claims({ exp: now() - 3600 }));
  const { response } = await signIn(env, { lookup: good(), firebaseToken: token });
  assert.equal(response.status, 401);
  assert.equal(response.headers.get('set-cookie'), null);
  assert.deepEqual(written(env), { users: 0, sessions: 0, links: 0 });
});

test('replay after revocation: a token older than validSince is refused', async () => {
  const env = envFor();
  const issued = now() - 600;
  const token = jwt(claims({ auth_time: issued, iat: issued }));
  const { response } = await signIn(env, {
    lookup: { users: [{ localId: 'uid-1', email: 'mina@example.com', emailVerified: true, validSince: String(issued + 60) }] },
    firebaseToken: token,
  });
  assert.equal(response.status, 401);
  assert.equal(response.headers.get('set-cookie'), null);
  assert.deepEqual(written(env), { users: 0, sessions: 0, links: 0 });
});

test('a token whose subject is not the looked-up account is refused', async () => {
  const env = envFor();
  const { response } = await signIn(env, { lookup: { users: [{ localId: 'somebody-else', email: 'mina@example.com', emailVerified: true }] } });
  assert.equal(response.status, 401);
  assert.equal(response.headers.get('set-cookie'), null);
  assert.deepEqual(written(env), { users: 0, sessions: 0, links: 0 });
});

test('unverified email: identity is proved, the address is not, and no account is made', async () => {
  const env = envFor();
  const { response, body } = await signIn(env, { lookup: { users: [{ localId: 'uid-1', email: 'mina@example.com', emailVerified: false }] } });
  assert.equal(response.status, 403);
  assert.equal(body.error, 'google_email_unverified');
  assert.equal(response.headers.get('set-cookie'), null);
  assert.deepEqual(written(env), { users: 0, sessions: 0, links: 0 });
});

test('a sign-in through a provider that is not Google is refused', async () => {
  const env = envFor();
  const token = jwt(claims({ firebase: { sign_in_provider: 'password' } }));
  const { response } = await signIn(env, { lookup: good(), firebaseToken: token });
  assert.equal(response.status, 401);
  assert.deepEqual(written(env), { users: 0, sessions: 0, links: 0 });
});

test('clinician role: a successful identity that asks for no side is refused, and nothing is created', async () => {
  const env = envFor('dentaloop');
  const token = jwt(claims({ iss: 'https://securetoken.google.com/atlas-dentaloop-auth', aud: 'atlas-dentaloop-auth' }));
  const { response, body } = await signIn(env, { site: 'dentaloop', lookup: good(), firebaseToken: token });
  assert.equal(response.status, 400);
  assert.equal(body.error, 'role_required');
  assert.equal(response.headers.get('set-cookie'), null);
  assert.deepEqual(written(env), { users: 0, sessions: 0, links: 0 });
});

test('clinician role: an identity that asks for a role the site does not offer is refused, not upgraded', async () => {
  const env = envFor('dentaloop');
  const token = jwt(claims({ iss: 'https://securetoken.google.com/atlas-dentaloop-auth', aud: 'atlas-dentaloop-auth' }));
  const { response, body } = await signIn(env, { site: 'dentaloop', lookup: good(), firebaseToken: token, role: 'admin' });
  assert.equal(response.status, 400);
  assert.equal(body.error, 'role_required');
  assert.equal(response.headers.get('set-cookie'), null);
  assert.deepEqual(written(env), { users: 0, sessions: 0, links: 0 });
});

test('clinician role: choosing a real side is accepted and is the only role written', async () => {
  const env = envFor('dentaloop');
  const token = jwt(claims({ iss: 'https://securetoken.google.com/atlas-dentaloop-auth', aud: 'atlas-dentaloop-auth' }));
  const { response } = await signIn(env, { site: 'dentaloop', lookup: good(), firebaseToken: token, role: 'lab' });
  assert.equal(response.status, 201);
  const roles = env.ATLAS_ACCOUNTS_DB.raw.prepare('SELECT tenant, role FROM site_roles').all();
  assert.deepEqual(roles.map((row) => [row.tenant, row.role]), [['dentaloop', 'lab']]);
});
