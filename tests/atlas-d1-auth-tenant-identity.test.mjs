// The tenant is part of a session's identity. One account spans all six sites, so the same person
// on the wrong tenant is not a stranger - and that is why the row's tenant has to be checked: a
// request for one site must not be authenticated by another site's session.
import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost as signup } from '../functions/api/auth/signup.js';
import { onRequestPost as signin } from '../functions/api/auth/signin.js';
import { onRequestPost as role } from '../functions/api/auth/role.js';
import { onRequestGet as me } from '../functions/api/auth/me.js';
import { onRequestGet as desk } from '../functions/api/auth/desk.js';
import { sessionFor, sha256Hex } from '../functions/api/auth/_lib.mjs';

const BASE = 'https://atlasworkbench.pages.dev';
const password = 'a-long-password-fixture';

function memKV() {
  const map = new Map();
  return {
    async get(k) { return map.has(k) ? map.get(k) : null; },
    async put(k, v) { map.set(k, String(v)); },
    async delete(k) { map.delete(k); },
    async list({prefix = '', limit = 1000} = {}) { return {keys: [...map.keys()].filter((k) => k.startsWith(prefix)).slice(0, limit).map((name) => ({name})), list_complete: true}; },
  };
}
const env = () => ({ATLAS_ACCOUNTS_KV: memKV(), ATLAS_ACCOUNTS_DB: memDb(), ATLAS_SIGNUP_TENANTS: 'innovator,dentaloop,customs'});
const post = (path, body, cookie) => new Request(BASE + path, {
  method: 'POST', headers: {origin: BASE, 'content-type': 'application/json', ...(cookie ? {cookie} : {})}, body: JSON.stringify(body || {}),
});
const cookieOf = (r) => String(r.headers.get('set-cookie') || '').split(';')[0];
const claimsOf = (cookie) => {
  const payload = cookie.slice(cookie.indexOf('=') + 1).split('.')[0];
  return JSON.parse(Buffer.from(payload.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
};
const resolves = (e, cookie, tenant) => sessionFor(e, new Request(BASE + '/api/auth/me?tenant=' + tenant, {headers: {cookie}}), tenant);

test('a session minted on one site does not authenticate on another, even for the same person', async () => {
  const e = env();
  const res = await signup({request: post('/api/auth/signup', {tenant: 'innovator', email: 'ten@example.test', name: 'Ten', org: '', password}), env: e});
  assert.equal(res.status, 201);
  const cookie = cookieOf(res);
  assert.ok(await resolves(e, cookie, 'innovator'), 'the session works where it was minted');
  /* The shape any wrong write leaves behind: the row naming a different site than the cookie. */
  const claims = claimsOf(cookie);
  e.ATLAS_ACCOUNTS_DB.raw.prepare('UPDATE sessions SET tenant = ? WHERE sid_hash = ?').run('customs', await sha256Hex(claims.sid));
  assert.equal(await resolves(e, cookie, 'innovator'), null, 'a row naming another site is not this site\'s session');
  /* Put it back: the session is the person\'s again, which is what makes the refusal about the row
     and not about the cookie. */
  e.ATLAS_ACCOUNTS_DB.raw.prepare('UPDATE sessions SET tenant = ? WHERE sid_hash = ?').run('innovator', await sha256Hex(claims.sid));
  assert.ok(await resolves(e, cookie, 'innovator'), 'and it works again once the row names its own site');
});

test('a role on one site is not carried into another', async () => {
  const e = env();
  const signUp = await signup({request: post('/api/auth/signup', {tenant: 'dentaloop', email: 'clinic@example.test', name: 'Clinic', org: '', password, role: 'clinic'}), env: e});
  assert.equal(signUp.status, 201);
  const clinical = cookieOf(signUp);
  await role({request: post('/api/auth/role', {tenant: 'dentaloop', role: 'clinic'}, clinical), env: e});

  const elsewhere = await signin({request: post('/api/auth/signin', {tenant: 'customs', email: 'clinic@example.test', password}), env: e});
  assert.equal(elsewhere.status, 200, 'the same person can sign in on another site');
  const customsCookie = cookieOf(elsewhere);

  const who = await (await me({request: new Request(BASE + '/api/auth/me?tenant=customs', {headers: {cookie: customsCookie}}), env: e})).json();
  assert.equal(who.role, null, 'the DentaLoop clinic role is not a Customs role');
  const deskHere = await (await desk({request: new Request(BASE + '/api/auth/desk?tenant=customs', {headers: {cookie: customsCookie}}), env: e})).json();
  assert.equal(deskHere.role, null);
  assert.equal(deskHere.desk, null, 'and no desk from the other site is offered here');

  const stillClinical = await (await me({request: new Request(BASE + '/api/auth/me?tenant=dentaloop', {headers: {cookie: clinical}}), env: e})).json();
  assert.equal(stillClinical.role, 'clinic', 'while on its own site the role is there');
});
