import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { provisionAccount } from '../scripts/account-create.mjs';
import { findUserByEmail, getMembership, hasPassword, hashPassword, signupOpen } from '../functions/api/auth/_lib.mjs';

/* DentaLoop has two sides and no default, so these tests say which one they mean. */
const sample = {email:'  REVIEWER@EXAMPLE.TEST ', name:'Technical reviewer', tenant:'dentaloop', role:'lab'};
const testPassword = 'unit-only-secret-fixture';

/* A KV stand-in, used only to show the legacy keys are a mirror: no test here reads an account
   out of it, because the product does not either. */
function kvFixture() {
  const map = new Map(), writes = [];
  return {writes,
    async has(key) { return map.has(key); },
    async get(key) { return map.get(key) ?? null; },
    async put(key, value) { writes.push(key); map.set(key, value); },
    values: () => [...map.values()],
  };
}

test('owner-created account is in D1, and the product lookup finds it with no KV at all', async () => {
  const db = memDb();
  const created = await provisionAccount({db}, sample, testPassword);
  /* No KV in this env: if the row were only in KV, nothing would find it. */
  const env = {ATLAS_ACCOUNTS_DB: db};
  const user = await findUserByEmail(env, 'reviewer@example.test');
  assert.equal(user.id, created.id);
  assert.equal(user.hash, await hashPassword(testPassword, user.salt, user.iterations), 'the sign-in route recomputes this hash');
  assert.equal((await getMembership(env, 'dentaloop', user.id)).role, 'lab');
  assert.equal(await getMembership(env, 'customs', user.id), null);
  assert.equal(signupOpen(env), false);
  assert.equal(created.mirrored, false);
  assert.equal(db.raw.prepare('SELECT count(*) AS c FROM users').get().c, 1);
  assert.equal(db.raw.prepare('SELECT count(*) AS c FROM site_roles').get().c, 1);
});

test('the legacy KV keys are written after the row, and are not needed to find it', async () => {
  const db = memDb(), kv = kvFixture();
  const created = await provisionAccount({db, kv}, sample, testPassword);
  assert.equal(created.mirrored, true);
  assert.deepEqual(kv.writes.map((k) => k.split(':')[0]), ['user', 'member', 'email']);
  assert.ok(!kv.values().some((v) => v.includes(testPassword)));
  assert.equal((await findUserByEmail({ATLAS_ACCOUNTS_DB: db}, 'reviewer@example.test')).id, created.id);
});

test('an account with no password has no hash field, and claims on Google', async () => {
  /* The claim rule reads an absent hash as "this account has no password". A hash of an empty
     password would be a real password and would refuse the claim, so the record must carry no
     hash field rather than an empty one. */
  const db = memDb();
  const created = await provisionAccount({db}, {...sample, 'no-password':'true'}, undefined);
  const user = await findUserByEmail({ATLAS_ACCOUNTS_DB: db}, 'reviewer@example.test');
  assert.equal(user.id, created.id);
  assert.equal(user.hash, null, 'no hash at all: an absent hash is what the claim rule reads');
  assert.equal(user.salt, null);
  assert.equal(hasPassword(user), false);
});

test('duplicate address cannot change its account or silently create another membership', async () => {
  const db = memDb();
  await provisionAccount({db}, sample, testPassword);
  await assert.rejects(provisionAccount({db}, {...sample, email:'reviewer@example.test', tenant:'customs', role:undefined}, testPassword), /already indexed/);
  assert.equal(db.raw.prepare('SELECT count(*) AS c FROM users').get().c, 1);
  assert.equal(db.raw.prepare('SELECT count(*) AS c FROM site_roles').get().c, 1);
});

test('invalid tenant, overlong display label and invalid password fail before storage', async () => {
  const db = memDb();
  await assert.rejects(provisionAccount({db}, {...sample, tenant:'unknown'}, testPassword), /Invalid/);
  await assert.rejects(provisionAccount({db}, {...sample, name:'A'.repeat(121)}, testPassword), /Invalid/);
  await assert.rejects(provisionAccount({db}, sample, 'short'), /Password/);
  assert.equal(db.raw.prepare('SELECT count(*) AS c FROM users').get().c, 0);
});

test('a store with no database is refused, never written to KV alone', async () => {
  const kv = kvFixture();
  await assert.rejects(provisionAccount({kv}, sample, testPassword), /D1 database is required/);
  assert.deepEqual(kv.writes, []);
});

test('when the row lands and the membership does not, the message says which half', async () => {
  const db = memDb();
  const halfLanding = {prepare: db.prepare, async batch(statements) { await statements[0].run(); throw new Error('connection lost'); }};
  await assert.rejects(provisionAccount({db: halfLanding}, sample, testPassword), /account row is in D1 but its dentaloop membership did not land/);
  assert.equal(db.raw.prepare('SELECT count(*) AS c FROM users').get().c, 1, 'the row that did land is the reason the message says so');
});

test('the role is the site\'s own: HomzDoctor defaults to patient, DentaLoop refuses without --role', async () => {
  const db = memDb();
  const patient = await provisionAccount({db}, {email:'p@example.test', name:'A patient', tenant:'homzdoctor'}, testPassword);
  assert.equal(patient.role, 'patient');
  assert.equal((await getMembership({ATLAS_ACCOUNTS_DB: db}, 'homzdoctor', patient.id)).role, 'patient');
  await assert.rejects(provisionAccount({db}, {email:'q@example.test', name:'No side', tenant:'dentaloop'}, testPassword),
    /dentaloop has more than one role: clinic, lab; pass --role/);
  await assert.rejects(provisionAccount({db}, {email:'r@example.test', name:'Bad side', tenant:'homzdoctor', role:'member'}, testPassword),
    /homzdoctor roles are: patient, clinic, doctor, reviewer/);
});

test('a failed KV mirror is a warning on a successful create, never a failed create', async () => {
  const db = memDb();
  const brokenKv = {async put() { throw new Error('KV unavailable'); }};
  const created = await provisionAccount({db, kv: brokenKv}, sample, testPassword);
  assert.equal(created.mirrored, false);
  assert.match(created.mirrorError, /KV unavailable/);
  assert.equal((await findUserByEmail({ATLAS_ACCOUNTS_DB: db}, 'reviewer@example.test')).id, created.id, 'the account is in D1 regardless');
});
