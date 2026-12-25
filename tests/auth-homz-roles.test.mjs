// Three roles on HomzDoctor, and the one thing that must never be self-service: being verified.
//
// A patient joins and sees their own cases. A doctor joins and lands unverified, because there is
// an identity and a licence to check before an account may approve anything. A reviewer is not on
// the signup form at all: the role decides who can make a clinical output count, so the owner
// appoints it after the licence is checked.
import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  MEMBERSHIP_STATUS, ROLES, SIGNUP_ROLES, UNVERIFIED_ROLES, getMembership, isVerifiedMember, roleFor, statusFor,
} from '../functions/api/auth/_lib.mjs';
import { onRequestPost as signup } from '../functions/api/auth/signup.js';
import { onRequestPost as verify } from '../functions/api/auth/verify.js';

const SRC = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('the site has four roles and the form offers two', () => {
  // A clinic files for its patients; a doctor works the queue it was granted. The clinic is a role
  // of this site, but sign-up still asks only the two questions it has always asked.
  assert.deepEqual(ROLES.homzdoctor, ['patient', 'clinic', 'doctor', 'reviewer']);
  assert.deepEqual(SIGNUP_ROLES.homzdoctor, ['patient', 'doctor']);
});

test('nobody can sign up as a reviewer, or as a role the site does not have', () => {
  assert.equal(roleFor('homzdoctor', 'reviewer'), null, 'a reviewer must be appointed, not chosen');
  assert.equal(roleFor('homzdoctor', 'doctor'), 'doctor');
  assert.equal(roleFor('homzdoctor', 'patient'), 'patient');
  assert.equal(roleFor('homzdoctor', 'admin'), null);
});

test('a clinician starts unverified and a patient does not', () => {
  assert.deepEqual([...UNVERIFIED_ROLES], ['doctor', 'reviewer']);
  assert.equal(statusFor('doctor'), MEMBERSHIP_STATUS.invited);
  assert.equal(statusFor('reviewer'), MEMBERSHIP_STATUS.invited);
  assert.equal(statusFor('patient'), MEMBERSHIP_STATUS.active);
  assert.equal(isVerifiedMember({ status: MEMBERSHIP_STATUS.invited }), false);
  assert.equal(isVerifiedMember({ status: MEMBERSHIP_STATUS.active }), true);
  assert.equal(isVerifiedMember({}), false, 'a membership written before this field existed is not verified');
});

test('only the owner-only route can verify an account', () => {
  /* This used to pin three lines of verify.js's source: that it read x-owner-token, compared
     ATLAS_OWNER_TOKEN, and named owner_only. The body moved into _lib so two routes could not
     drift, and the pins failed while the route behaved exactly as before - the test was holding the
     shape of the code, not the rule. The rule is asserted against the route itself further down: no
     token is refused, a wrong token is refused, the right one verifies. What is worth pinning here
     is that the check has one home. */
  const lib = SRC('functions/api/auth/_lib.mjs');
  assert.match(lib, /export async function ownerOnly/, 'the owner-token check has one home');
  assert.equal([...lib.matchAll(/x-owner-token/g)].length, 1,
    'the owner header is read in one place, so a route cannot compare it its own way');
  assert.doesNotMatch(SRC('functions/api/auth/verify.js'), /x-owner-token/,
    'the route reads the header itself instead of calling the one check');
  for (const route of ['signup.js', 'signin.js', 'me.js', 'reset.js', 'setup.js', 'event.js']) {
    assert.doesNotMatch(SRC('functions/api/auth/' + route), /verify(SiteRole|Membership)/,
      route + ' can verify an account');
  }
  const writers = [...lib.matchAll(/export async function verifySiteRole/g)].length;
  assert.equal(writers, 1, 'there must be exactly one writer of the verified state');
});

/* A KV stub with the three calls the account routes make. Nothing here reaches Cloudflare. */
function store() {
  const map = new Map();
  return {
    map,
    async get(key) { return map.has(key) ? map.get(key) : null; },
    async put(key, value) { map.set(key, value); },
    async delete(key) { map.delete(key); },
    async list({ prefix = '', limit = 1000 } = {}) {
      return { keys: [...map.keys()].filter((k) => k.startsWith(prefix)).slice(0, limit).map((name) => ({ name })), list_complete: true };
    },
  };
}

const ORIGIN = 'https://atlas.example.test';

function env(extra = {}) {
  return { ATLAS_ACCOUNTS_KV: store(), ATLAS_ACCOUNTS_DB: memDb(), ATLAS_SIGNUP_TENANTS: 'homzdoctor', ATLAS_OWNER_TOKEN: 'owner-token-synthetic', ...extra };
}

function signupRequest(body) {
  return new Request(ORIGIN + '/api/auth/signup', {
    method: 'POST',
    headers: { origin: ORIGIN, 'content-type': 'application/json' },
    body: JSON.stringify({ tenant: 'homzdoctor', password: 'a-long-password', ...body }),
  });
}

function verifyRequest(body, headers) {
  return new Request(ORIGIN + '/api/auth/verify', {
    method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

test('a doctor signs up with a licence and lands unverified, with the claim on the membership', async () => {
  const e = env();
  const res = await signup({ request: signupRequest({ name: 'A Doctor', email: 'doc@clinic.test', role: 'doctor', licence_no: 'EG-DERM-12345', licence_country: 'Egypt' }), env: e });
  const body = await res.json();
  assert.equal(res.status, 201);
  assert.equal(body.role, 'doctor');
  assert.equal(body.status, 'invited', 'a doctor must not land active');
  const user = e.ATLAS_ACCOUNTS_DB.raw.prepare('SELECT * FROM users').get();
  assert.equal(JSON.stringify(user).includes('licence'), false, 'the licence does not live on the person record');
  const membership = await getMembership(e, 'homzdoctor', user.id);
  assert.equal(membership.status, 'invited');
  assert.equal(membership.licence_no, 'EG-DERM-12345');
  assert.equal(membership.verified_at, null);
});

test('a doctor without a licence is refused rather than stored blank', async () => {
  const e = env();
  const res = await signup({ request: signupRequest({ name: 'A Doctor', email: 'doc2@clinic.test', role: 'doctor' }), env: e });
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error, 'licence_required');
  assert.equal(e.ATLAS_ACCOUNTS_DB.raw.prepare('SELECT COUNT(*) AS n FROM users').get().n, 0,
    'nothing is written for a refused sign-up');
  assert.equal(e.ATLAS_ACCOUNTS_KV.map.size, 0, 'and no session or record in KV either');
});

test('a patient signs up active, and a reviewer sign-up is refused', async () => {
  const e = env();
  const patient = await signup({ request: signupRequest({ name: 'A Patient', email: 'p@home.test', role: 'patient' }), env: e });
  assert.equal(patient.status, 201);
  assert.equal((await patient.json()).status, 'active');
  const reviewer = await signup({ request: signupRequest({ name: 'A Reviewer', email: 'r@clinic.test', role: 'reviewer' }), env: e });
  assert.equal(reviewer.status, 400);
  assert.equal((await reviewer.json()).error, 'role_required');
});

test('the owner verifies a doctor, and a signed-in session cannot do it', async () => {
  const e = env();
  await signup({ request: signupRequest({ name: 'A Doctor', email: 'doc3@clinic.test', role: 'doctor', licence_no: 'EG-1' }), env: e });

  // A doctor's own session cookie is not the owner's token, and there is no path from one to the other.
  const denied = await verify({ request: verifyRequest({ tenant: 'homzdoctor', email: 'doc3@clinic.test' }, { cookie: 'atlas_session=whatever-the-session-is' }), env: e });
  assert.equal(denied.status, 403);
  assert.equal((await denied.json()).error, 'owner_only');
  const wrong = await verify({ request: verifyRequest({ tenant: 'homzdoctor', email: 'doc3@clinic.test' }, { 'x-owner-token': 'not-the-owner' }), env: e });
  assert.equal(wrong.status, 403, 'a wrong token is refused');

  const ok = await verify({ request: verifyRequest({ tenant: 'homzdoctor', email: 'doc3@clinic.test' }, { 'x-owner-token': 'owner-token-synthetic' }), env: e });
  const out = await ok.json();
  assert.equal(ok.status, 200, JSON.stringify(out));
  assert.equal(out.status, 'active');
  assert.equal(out.role, 'doctor');
  assert.ok(out.verified_at, 'the time of the check is recorded');

  // And a patient has nothing to verify: the owner route refuses to invent a licence for them.
  await signup({ request: signupRequest({ name: 'A Patient', email: 'p2@home.test', role: 'patient' }), env: e });
  const patient = await verify({ request: verifyRequest({ tenant: 'homzdoctor', email: 'p2@home.test' }, { 'x-owner-token': 'owner-token-synthetic' }), env: e });
  assert.equal(patient.status, 400);
  assert.equal((await patient.json()).error, 'not_a_clinician');
});
