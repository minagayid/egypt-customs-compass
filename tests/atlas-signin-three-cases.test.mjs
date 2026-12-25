// The three answers a sign-in can give, kept apart, because collapsing them is what tells a person
// their credentials are wrong when they are not. The walk found exactly that: an address with a
// working account, signing in on a site it had not joined, was answered as though the password
// were wrong - and a person who reads that stops believing the rest of the page.
import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { onRequestPost as signup } from '../functions/api/auth/signup.js';
import { onRequestPost as signin } from '../functions/api/auth/signin.js';

const BASE = 'https://atlasworkbench.pages.dev';
function memKV() {
  const map = new Map();
  return {
    async get(k) { return map.has(k) ? map.get(k) : null; },
    async put(k, v) { map.set(k, String(v)); },
    async delete(k) { map.delete(k); },
    async list({prefix = '', limit = 1000} = {}) { return {keys: [...map.keys()].filter((k) => k.startsWith(prefix)).slice(0, limit).map((name) => ({name})), list_complete: true}; },
  };
}
const env = () => ({ATLAS_ACCOUNTS_KV: memKV(), ATLAS_ACCOUNTS_DB: memDb(), ATLAS_SIGNUP_TENANTS: 'innovator,customs'});
const post = (path, body) => new Request(BASE + path, {
  method: 'POST', headers: {origin: BASE, 'content-type': 'application/json'}, body: JSON.stringify(body),
});
const person = {email:'three@example.test', name:'Three cases', org:'', password:'a-long-password-fixture'};

test('case 1: a wrong password is the only case that says the credentials do not match', async () => {
  const e = env();
  await signup({request: post('/api/auth/signup', {tenant:'innovator', ...person}), env: e});
  const wrong = await signin({request: post('/api/auth/signin', {tenant:'innovator', email:person.email, password:'not-the-password'}), env: e});
  assert.equal(wrong.status, 401);
  const body = await wrong.json();
  assert.equal(body.error, 'bad_credentials');
  assert.match(body.message, /do not match an account/);
});

test('case 2: correct credentials with no role on this site are signed in and told which state they are in', async () => {
  const e = env();
  await signup({request: post('/api/auth/signup', {tenant:'innovator', ...person}), env: e});
  const here = await signin({request: post('/api/auth/signin', {tenant:'customs', email:person.email, password:person.password}), env: e});
  assert.equal(here.status, 200, 'a working account is never answered as a credential failure');
  const body = await here.json();
  assert.equal(body.signed_in, true);
  assert.equal(body.member, false, 'the answer says the site has not been added');
  assert.equal(body.role, null);
  assert.ok(String(here.headers.get('set-cookie') || '').startsWith('atlas_customs='));
});

test('case 3: correct credentials with a role are signed in with that role', async () => {
  const e = env();
  await signup({request: post('/api/auth/signup', {tenant:'innovator', ...person}), env: e});
  const back = await signin({request: post('/api/auth/signin', {tenant:'innovator', email:person.email, password:person.password}), env: e});
  assert.equal(back.status, 200);
  const body = await back.json();
  assert.equal(body.signed_in, true);
  assert.equal(body.email, person.email);
});

test('the second-site refusal tells the truth about the account and the way in', async () => {
  const e = env();
  await signup({request: post('/api/auth/signup', {tenant:'innovator', ...person}), env: e});
  const again = await signup({request: post('/api/auth/signup', {tenant:'customs', ...person}), env: e});
  assert.equal(again.status, 409);
  const body = await again.json();
  assert.equal(body.error, 'account_exists');
  /* Neutral about whether the account exists, because the answer goes to whoever typed the
     address. What it may not do is send a person who has a working account to ask an owner for
     something that nobody has to grant: signing in is the way in. */
  assert.match(body.message, /already have access to this site, sign in/);
  assert.match(body.message, /signs in on all of them/);
  assert.ok(!/ask the site owner for access/.test(body.message), 'nothing has to be granted by an owner here');
});

test('the page\'s own words for the same condition do not send anyone to ask for access either', () => {
  const page = readFileSync(new URL('../atlas-pages/account.js', import.meta.url), 'utf8');
  const block = page.slice(page.indexOf('no_membership: {'), page.indexOf('signup_closed: {'));
  assert.ok(block.includes('has not added this site yet'), 'the English line says what is true');
  assert.ok(block.includes('لسه مضافش الموقع ده'), 'and the Arabic line says the same thing');
  assert.ok(!/ask the site owner for access/.test(block));
});
