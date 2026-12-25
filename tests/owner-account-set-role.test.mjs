import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { provisionAccount } from '../scripts/account-create.mjs';
import { changeRole } from '../scripts/account-set-role.mjs';
import { getMembership, statusFor } from '../functions/api/auth/_lib.mjs';

const sample = {email:'wrong-side@example.test', name:'Wrong side', tenant:'homzdoctor'};
const testPassword = 'unit-only-secret-fixture';

test('the role change is written to D1 and read back through the product path', async () => {
  const db = memDb();
  const created = await provisionAccount({db}, sample, testPassword);
  const result = await changeRole({db}, {email:'WRONG-SIDE@example.test', tenant:'homzdoctor', role:'reviewer'}, {apply:true});
  assert.equal(result.from, 'patient');
  assert.equal(result.to, 'reviewer');
  assert.equal(result.changed, true);
  const membership = await getMembership({ATLAS_ACCOUNTS_DB: db}, 'homzdoctor', created.id);
  assert.equal(membership.role, 'reviewer');
  assert.equal(membership.status, statusFor('reviewer'), 'a reviewer starts unverified, like a clinician');
});

test('a dry run reads and reports without writing', async () => {
  const db = memDb();
  const created = await provisionAccount({db}, sample, testPassword);
  const result = await changeRole({db}, {email:sample.email, tenant:'homzdoctor', role:'doctor'}, {apply:false});
  assert.equal(result.changed, false);
  assert.equal((await getMembership({ATLAS_ACCOUNTS_DB: db}, 'homzdoctor', created.id)).role, 'patient');
});

test('the same role twice is a no-op, and a role the site does not have is refused with its list', async () => {
  const db = memDb();
  await provisionAccount({db}, sample, testPassword);
  const same = await changeRole({db}, {email:sample.email, tenant:'homzdoctor', role:'patient'}, {apply:true});
  assert.equal(same.changed, false);
  await assert.rejects(changeRole({db}, {email:sample.email, tenant:'homzdoctor', role:'admin'}, {apply:true}),
    /homzdoctor roles are: patient, clinic, doctor, reviewer/);
});

test('an account that is not a member of the site is refused, not given a row', async () => {
  const db = memDb();
  await provisionAccount({db}, sample, testPassword);
  await assert.rejects(changeRole({db}, {email:sample.email, tenant:'procad', role:'member'}, {apply:true}), /not a member of procad/);
  assert.equal(db.raw.prepare('SELECT count(*) AS c FROM site_roles WHERE tenant = ?').get('procad').c, 0);
});
