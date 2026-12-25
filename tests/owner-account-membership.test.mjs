import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { addMembership } from '../scripts/account-add-membership.mjs';
import { findUserByEmail, getMembership } from '../functions/api/auth/_lib.mjs';
import { provisionAccount } from '../scripts/account-create.mjs';

const sample = {email:'owner@example.test', name:'Site owner', tenant:'homzdoctor'};
const testPassword = 'unit-only-secret-fixture';

function kvFixture() {
  const map = new Map(), writes = [];
  return {writes,
    async has(key) { return map.has(key); },
    async get(key) { return map.get(key) ?? null; },
    async put(key, value) { writes.push(key); map.set(key, value); },
  };
}

test('an existing account gains a membership in another site, written to D1', async () => {
  const db = memDb();
  const created = await provisionAccount({db}, sample, testPassword);
  const added = await addMembership({db}, {email:'OWNER@example.test', tenant:'procad'});
  assert.equal(added.id, created.id);
  assert.equal(added.role, 'member');
  const env = {ATLAS_ACCOUNTS_DB: db};
  assert.equal((await getMembership(env, 'procad', created.id)).role, 'member');
  assert.equal((await getMembership(env, 'homzdoctor', created.id)).role, 'patient', 'the site role the account was made with');
  assert.equal((await findUserByEmail(env, 'owner@example.test')).id, created.id);
  assert.equal(db.raw.prepare('SELECT count(*) AS c FROM site_roles').get().c, 2);
});

test('a site with two roles is not given one on the persons behalf', async () => {
  const db = memDb();
  const created = await provisionAccount({db}, sample, testPassword);
  await assert.rejects(addMembership({db}, {email:'owner@example.test', tenant:'dentaloop'}), /more than one role/);
  const added = await addMembership({db}, {email:'owner@example.test', tenant:'dentaloop', role:'lab'});
  assert.equal(added.role, 'lab');
  assert.equal(created.id, added.id);
});

test('an address with no account is refused, and a second run does not change the role', async () => {
  const db = memDb();
  await assert.rejects(addMembership({db}, {email:'nobody@example.test', tenant:'procad'}), /No account with that address/);
  await provisionAccount({db}, sample, testPassword);
  await addMembership({db}, {email:sample.email, tenant:'procad'});
  await assert.rejects(addMembership({db}, {email:sample.email, tenant:'procad', role:'member'}), /Already a member of procad/);
});

test('the legacy KV key is a mirror: written after the row, never the record', async () => {
  const db = memDb(), kv = kvFixture();
  const created = await provisionAccount({db}, sample, testPassword);
  const added = await addMembership({db, kv}, {email:sample.email, tenant:'procad'});
  assert.equal(added.mirrored, true);
  assert.deepEqual(kv.writes, ['member:procad:' + created.id]);
  assert.equal((await getMembership({ATLAS_ACCOUNTS_DB: db}, 'procad', created.id)).role, 'member');
});

test('a failed KV mirror on a membership is a warning too', async () => {
  const db = memDb();
  const created = await provisionAccount({db}, sample, testPassword);
  const brokenKv = {async put() { throw new Error('KV unavailable'); }};
  const added = await addMembership({db, kv: brokenKv}, {email:sample.email, tenant:'procad'});
  assert.equal(added.mirrored, false);
  assert.equal((await getMembership({ATLAS_ACCOUNTS_DB: db}, 'procad', created.id)).role, 'member');
});
