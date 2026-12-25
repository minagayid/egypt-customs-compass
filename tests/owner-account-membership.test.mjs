import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { addMembership } from '../scripts/account-add-membership.mjs';
import { findUserByEmail, getMembership } from '../functions/api/auth/_lib.mjs';
import { provisionAccount } from '../scripts/account-create.mjs';

const sample = {email:'owner@example.test', name:'Site owner', tenant:'homzdoctor'};
const testPassword = 'unit-only-secret-fixture';

function fixture() {
  const map = new Map(), writes = [];
  return {writes,
    async has(key) { return map.has(key); },
    async get(key) { return map.get(key) ?? null; },
    async put(key, value) { writes.push(key); map.set(key, value); },
    values: () => [...map.values()],
  };
}

test('an existing account gains a membership in another site, with the site role', async () => {
  const kv = fixture(), env = {ATLAS_ACCOUNTS_KV: kv, ATLAS_ACCOUNTS_DB: memDb()};
  const created = await provisionAccount(kv, sample, testPassword);
  const added = await addMembership(kv, {email:'OWNER@example.test', tenant:'customs'});
  assert.equal(added.id, created.id);
  assert.equal(added.role, 'member');
  assert.equal((await getMembership(env, 'customs', created.id)).role, 'member');
  assert.equal((await getMembership(env, 'homzdoctor', created.id)).role, 'member');
  assert.equal((await findUserByEmail(env, 'owner@example.test')).id, created.id);
});

test('a site with two roles is not given one on the persons behalf', async () => {
  const kv = fixture();
  const created = await provisionAccount(kv, sample, testPassword);
  await assert.rejects(addMembership(kv, {email:'owner@example.test', tenant:'dentaloop'}), /more than one role/);
  const added = await addMembership(kv, {email:'owner@example.test', tenant:'dentaloop', role:'lab'});
  assert.equal(added.role, 'lab');
  assert.equal(created.id, added.id);
});

test('a second run refuses rather than quietly changing the role', async () => {
  const kv = fixture();
  await provisionAccount(kv, sample, testPassword);
  await addMembership(kv, {email:'owner@example.test', tenant:'customs'});
  const before = kv.writes.length;
  await assert.rejects(addMembership(kv, {email:'owner@example.test', tenant:'customs', role:'member'}), /Already a member/);
  assert.equal(kv.writes.length, before);
});

test('an address with no account is refused, and a role the site does not have is refused', async () => {
  const kv = fixture();
  await assert.rejects(addMembership(kv, {email:'nobody@example.test', tenant:'customs'}), /No account/);
  await provisionAccount(kv, sample, testPassword);
  await assert.rejects(addMembership(kv, {email:'owner@example.test', tenant:'customs', role:'reviewer'}), /roles are/);
});
