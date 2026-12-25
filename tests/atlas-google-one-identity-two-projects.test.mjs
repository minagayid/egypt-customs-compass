// One Google account, six Firebase projects, one person.
//
// A Firebase subject belongs to a Firebase project: the same Google account is a different subject
// on every site. The account used to carry a single google_sub, so the first site that linked it
// made every other site refuse the person their own identity - "already connected to a different
// Google account" - which is what Innovator said tonight. The subject now lives only in the
// per-project provider link, and the account's google_email answers "is this a different person"
// without being scoped to anything.
import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost as link } from '../functions/api/auth/google-link.js';
import { onRequestPost as google } from '../functions/api/auth/google.js';
import { findUserByEmail, findUserByProvider } from '../functions/api/auth/_lib.mjs';

const BASE = 'https://atlasworkbench.pages.dev';
const PROJECT_A = 'atlas-homzdoctor-auth';
const PROJECT_B = 'atlas-innovator-auth';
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

const envFor = (project) => ({
  ATLAS_ACCOUNTS_KV: memKV(), ATLAS_ACCOUNTS_DB: memDb(),
  ATLAS_GOOGLE_CLIENT_ID: '1234567890-abc.apps.googleusercontent.com',
  ATLAS_GOOGLE_FIREBASE_PROJECT: project,
  ATLAS_GOOGLE_FIREBASE_KEY: KEY,
  ATLAS_SIGNUP_TENANTS: 'homzdoctor,innovator',
});

const b64url = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
function token(project, sub) {
  const header = b64url({ alg: 'RS256', kid: 'k' });
  const claims = b64url({
    iss: 'https://securetoken.google.com/' + project, aud: project, sub,
    exp: Math.floor(Date.now() / 1000) + 600, auth_time: Math.floor(Date.now() / 1000),
    firebase: { sign_in_provider: 'google.com', identities: {} },
  });
  return `${header}.${claims}.signature`;
}

/* The same person: same address, a different subject per project - which is exactly what Firebase
   does. A second person is a different address AND a different subject. */
function stubGoogle({ project, sub, email }) {
  globalThis.fetch = async (url) => {
    if (String(url).includes('signInWithIdp')) return new Response(JSON.stringify({ idToken: token(project, sub) }), { status: 200, headers: { 'content-type': 'application/json' } });
    if (String(url).includes('accounts:lookup')) return new Response(JSON.stringify({ users: [{ localId: sub, email, emailVerified: true, displayName: 'Mina' }] }), { status: 200, headers: { 'content-type': 'application/json' } });
    throw new Error('unexpected fetch ' + url);
  };
}

const credential = 'x'.repeat(120);

async function passwordAccount(env, tenant = 'homzdoctor') {
  const signup = await import('../functions/api/auth/signup.js');
  const created = await signup.onRequestPost({
    request: new Request(BASE + '/api/auth/signup', {
      method: 'POST', headers: { origin: BASE, 'content-type': 'application/json' },
      body: JSON.stringify({ tenant, role: 'patient', email: 'mina@example.com', name: 'Mina', password: 'a-long-password' }),
    }), env,
  });
  assert.equal(created.status, 201);
  return String(created.headers.get('set-cookie') || '').split(';')[0];
}

/* Sessions are per site, so the second site needs its own: the person signs in there with the
   password they already have, exactly as Mina would. */
async function sessionOn(env, tenant) {
  const signin = await import('../functions/api/auth/signin.js');
  const response = await signin.onRequestPost({
    request: new Request(BASE + '/api/auth/signin', {
      method: 'POST', headers: { origin: BASE, 'content-type': 'application/json' },
      body: JSON.stringify({ tenant, email: 'mina@example.com', password: 'a-long-password' }),
    }), env,
  });
  assert.equal(response.status, 200, 'the same password signs in on the second site');
  return String(response.headers.get('set-cookie') || '').split(';')[0];
}

/* A membership on a second site for the same account: written by the owner, no password change. */
async function addMembership(env, tenant) {
  const user = await findUserByEmail(env, 'mina@example.com');
  await env.ATLAS_ACCOUNTS_KV.put('member:' + tenant + ':' + user.id, JSON.stringify({
    tenant, user_id: user.id, role: 'member', joined_at: new Date().toISOString(),
  }));
  return user;
}

test('one Google account links on a second project instead of being called a different person', async () => {
  const e = envFor(PROJECT_A);
  const session = await passwordAccount(e);
  await addMembership(e, 'innovator');

  // First site: the connect step, under project A.
  stubGoogle({ project: PROJECT_A, sub: 'sub-in-homzdoctor', email: 'mina@example.com' });
  const first = await link({
    request: new Request(BASE + '/api/auth/google-link', {
      method: 'POST', headers: { origin: BASE, 'content-type': 'application/json', cookie: session },
      body: JSON.stringify({ tenant: 'homzdoctor', credential }),
    }), env: e,
  });
  assert.equal(first.status, 200);
  assert.ok(await findUserByProvider(e, 'firebase', PROJECT_A, 'sub-in-homzdoctor'));

  // Second site: the same person, a different project, therefore a different subject.
  e.ATLAS_GOOGLE_FIREBASE_PROJECT = PROJECT_B;
  const secondSession = await sessionOn(e, 'innovator');
  stubGoogle({ project: PROJECT_B, sub: 'sub-in-innovator', email: 'mina@example.com' });
  const second = await link({
    request: new Request(BASE + '/api/auth/google-link', {
      method: 'POST', headers: { origin: BASE, 'content-type': 'application/json', cookie: secondSession },
      body: JSON.stringify({ tenant: 'innovator', credential }),
    }), env: e,
  });
  assert.equal(second.status, 200, 'the same person is not a different Google account');
  assert.ok(await findUserByProvider(e, 'firebase', PROJECT_B, 'sub-in-innovator'), 'the second project now has its own link');
  assert.ok(await findUserByProvider(e, 'firebase', PROJECT_A, 'sub-in-homzdoctor'), 'and the first link is untouched');

  // And Google alone now signs in on the second site, by its own project's link.
  const alone = await google({
    request: new Request(BASE + '/api/auth/google', {
      method: 'POST', headers: { origin: BASE, 'content-type': 'application/json' },
      body: JSON.stringify({ tenant: 'innovator', role: 'patient', credential }),
    }), env: e,
  });
  assert.equal(alone.status, 200);
  assert.equal((await alone.json()).email, 'mina@example.com');
});

test('a genuinely different Google account is still refused', async () => {
  const e = envFor(PROJECT_A);
  const session = await passwordAccount(e);
  stubGoogle({ project: PROJECT_A, sub: 'sub-of-mina', email: 'mina@example.com' });
  const first = await link({
    request: new Request(BASE + '/api/auth/google-link', {
      method: 'POST', headers: { origin: BASE, 'content-type': 'application/json', cookie: session },
      body: JSON.stringify({ tenant: 'homzdoctor', credential }),
    }), env: e,
  });
  assert.equal(first.status, 200);

  // Someone else's Google account, presented for the same Atlas account.
  stubGoogle({ project: PROJECT_A, sub: 'sub-of-someone-else', email: 'someone.else@example.com' });
  const second = await link({
    request: new Request(BASE + '/api/auth/google-link', {
      method: 'POST', headers: { origin: BASE, 'content-type': 'application/json', cookie: session },
      body: JSON.stringify({ tenant: 'homzdoctor', credential }),
    }), env: e,
  });
  assert.equal(second.status, 409);
  assert.equal((await second.json()).error, 'account_linked_elsewhere');
  assert.equal(await findUserByProvider(e, 'firebase', PROJECT_A, 'sub-of-someone-else'), null, 'nothing is linked');
});

test('the account no longer carries a subject at all', async () => {
  const e = envFor(PROJECT_A);
  const session = await passwordAccount(e);
  stubGoogle({ project: PROJECT_A, sub: 'sub-of-mina', email: 'mina@example.com' });
  await link({
    request: new Request(BASE + '/api/auth/google-link', {
      method: 'POST', headers: { origin: BASE, 'content-type': 'application/json', cookie: session },
      body: JSON.stringify({ tenant: 'homzdoctor', credential }),
    }), env: e,
  });
  const user = await findUserByEmail(e, 'mina@example.com');
  assert.equal(user.google_sub, undefined, 'the field is gone, so nothing can compare against it');
  /* The address that was connected is on the link row, where the identity is: the account itself
     carries no Google anything. */
  const rows = e.ATLAS_ACCOUNTS_DB.raw.prepare('SELECT subject, email FROM provider_links WHERE user_id = ?').all(user.id);
  assert.deepEqual(rows.map((r) => ({ subject: r.subject, email: r.email })), [{ subject: 'sub-of-mina', email: 'mina@example.com' }]);
});
