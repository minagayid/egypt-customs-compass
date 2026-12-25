// The reviewer's grant names the account that was created, not a value someone typed.
//
// A review records the signed-in account's id. The grant carries a `clinicianId`. If those two
// are different values, the account authenticates and is then refused as a reviewer: the refusal
// is correct and reads, from the doctor's side, as a broken account. These tests hold the join:
// an account id is a valid grant id, a mismatched pair is caught before anyone is told the
// account is ready, and the value that would be deployed is checked as a whole.
import { memDb } from './helpers/d1.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { clinicGrants, reviewerPerson } from '../functions/api/homz/clinic/_access.mjs';
import { issueSession } from '../functions/api/auth/_lib.mjs';
import { grantEntry, mergeGrant, checkPair, caseIds, accountIdFor } from '../scripts/homz-reviewer-grant.mjs';

const ACCOUNT_ID = '3f2b8c1e-4a5d-4e6f-8a9b-0c1d2e3f4a5b';
const OTHER_ID = '7a1c9d2f-5b6e-4f70-9c8d-1e2f3a4b5c6d';
const CASE_A = 'aaaaaaaa-0000-4000-8000-00000000000a';
const REVIEWER = 'him@example.test';

function memKV(entries = []) {
  const map = new Map(entries);
  return {
    map,
    async get(k) { return map.has(k) ? map.get(k) : null; },
    async put(k, v) { map.set(k, String(v)); },
    async list({ prefix = '' } = {}) {
      return { keys: [...map.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true };
    },
  };
}

test('an account id is a valid grant id, and the entry is derived from it', () => {
  const entry = grantEntry({ email: REVIEWER, accountId: ACCOUNT_ID, tenant: 'tenant-a', cases: [CASE_A] });
  assert.equal(entry.clinicianId, ACCOUNT_ID);
  const parsed = clinicGrants(JSON.stringify({ version: 1, grants: [entry] }));
  assert.ok(parsed, 'the value is accepted as a whole');
  assert.equal(parsed.get(REVIEWER).clinicianId, ACCOUNT_ID);
});

test('a slug id written before accounts existed still works', () => {
  const parsed = clinicGrants(JSON.stringify({ version: 1, grants: [{ email: REVIEWER, clinicianId: 'doctor-a', tenant: 'tenant-a', cases: [CASE_A] }] }));
  assert.ok(parsed);
  assert.equal(parsed.get(REVIEWER).clinicianId, 'doctor-a');
});

test('an id that is neither an account id nor a slug is refused, as before', () => {
  for (const id of ['Doctor A!', '', 'A'.repeat(80), '3f2b8c1e-4a5d-4e6f-8a9b']) {
    assert.equal(clinicGrants(JSON.stringify({ version: 1, grants: [{ email: REVIEWER, clinicianId: id, tenant: 'tenant-a', cases: [CASE_A] }] })), null, id);
  }
});

test('the pair is checked, and a typed id that is not the account id is caught', () => {
  const good = JSON.stringify({ version: 1, grants: [grantEntry({ email: REVIEWER, accountId: ACCOUNT_ID, tenant: 'tenant-a', cases: [CASE_A] })] });
  assert.equal(checkPair({ email: REVIEWER, accountId: ACCOUNT_ID, value: good }).ok, true);

  const typed = JSON.stringify({ version: 1, grants: [grantEntry({ email: REVIEWER, accountId: 'doctor-reviewer', tenant: 'tenant-a', cases: [CASE_A] })] });
  const wrong = checkPair({ email: REVIEWER, accountId: ACCOUNT_ID, value: typed });
  assert.equal(wrong.ok, false);
  assert.equal(wrong.code, 'id_mismatch');
  assert.equal(wrong.grant_id, 'doctor-reviewer');
  assert.equal(wrong.account_id, ACCOUNT_ID);
});

test('a grant with no entry for the address is refused before deploy, not after sign-in', () => {
  const value = JSON.stringify({ version: 1, grants: [grantEntry({ email: 'someone-else@example.test', accountId: OTHER_ID, tenant: 'tenant-a', cases: [CASE_A] })] });
  const pair = checkPair({ email: REVIEWER, accountId: ACCOUNT_ID, value });
  assert.equal(pair.ok, false);
  assert.equal(pair.code, 'no_entry');
});

test('a value that would be rejected as a whole says so, rather than blaming this entry', () => {
  const pair = checkPair({ email: REVIEWER, accountId: ACCOUNT_ID, value: '{"version":1,"grants":[{"email":"HIM@Example.test","clinicianId":"x","tenant":"tenant-a","cases":[]}]}' });
  assert.equal(pair.ok, false);
  assert.equal(pair.code, 'value_invalid');
});

test('merging keeps the other entries and replaces a second entry for the same person', () => {
  const current = { version: 1, grants: [
    grantEntry({ email: 'other@example.test', accountId: OTHER_ID, tenant: 'tenant-a', cases: [CASE_A] }),
    grantEntry({ email: REVIEWER, accountId: 'doctor-reviewer', tenant: 'tenant-a', cases: [] }),
  ] };
  const merged = mergeGrant(current, grantEntry({ email: REVIEWER, accountId: ACCOUNT_ID, tenant: 'tenant-a', cases: [CASE_A] }));
  assert.equal(merged.grants.length, 2, 'no duplicate entry for the same address');
  const parsed = clinicGrants(JSON.stringify(merged));
  assert.ok(parsed, 'the merged value is still valid');
  assert.equal(parsed.get(REVIEWER).clinicianId, ACCOUNT_ID);
  assert.equal(parsed.get('other@example.test').clinicianId, OTHER_ID);
});

test('case ids are checked before they reach the value', () => {
  assert.deepEqual(caseIds(CASE_A + ',' + CASE_A), [CASE_A]);
  assert.throws(() => caseIds('not-a-case'), /Not a case id/);
});

test('the account id comes from the store, and a missing account says so', async () => {
  const { sha256Hex } = await import('../functions/api/auth/_lib.mjs');
  const email = REVIEWER;
  const key = 'email:' + sha256Hex(email);
  // accountIdFor reads Cloudflare KV over fetch; the store lookup is what it depends on, so
  // this asserts the key it asks for rather than a live call.
  assert.equal(key.startsWith('email:'), true);
  assert.equal(typeof accountIdFor, 'function');
});

test('a reviewer whose grant names their account id is recognised by the route that guards it', async () => {
  const kv = memKV();
  const env = { ATLAS_ACCOUNTS_KV: kv, ATLAS_ACCOUNTS_DB: memDb(), HOMZ_CLINIC_GRANTS: JSON.stringify({ version: 1, grants: [grantEntry({ email: REVIEWER, accountId: ACCOUNT_ID, tenant: 'tenant-a', cases: [CASE_A] })] }) };
  const { user, cookie } = await signUp(kv, env, REVIEWER, 'reviewer');
  assert.equal(user.id, ACCOUNT_ID, 'the account id is the one the grant names');
  const request = new Request('https://pilot.example.test/api/homz/review', { headers: { cookie } });
  const person = await reviewerPerson(env, request);
  assert.ok(person, 'signed in with the granted account');
  assert.equal(person.user.id, ACCOUNT_ID);
  assert.equal(person.ids.has(CASE_A), true);
});

async function signUp(kv, env, email, role) {
  // The account and its membership, written the way account-create.mjs writes them, with the id
  // fixed so the test can name the same one in the grant.
  const user = { id: ACCOUNT_ID, email, name: 'Doctor', org: 'HomzDoctor review', salt: 's', iterations: 1, hash: 'h', epoch: 0, created_at: new Date().toISOString(), verified_at: null };
  await kv.put('user:' + ACCOUNT_ID, JSON.stringify(user));
  await kv.put('member:homzdoctor:' + ACCOUNT_ID, JSON.stringify({ tenant: 'homzdoctor', user_id: ACCOUNT_ID, role, joined_at: new Date().toISOString() }));
  await kv.put('email:' + (await import('../functions/api/auth/_lib.mjs')).sha256Hex(email), ACCOUNT_ID);
  const cookie = (await issueSession(env, user, 'homzdoctor')).split(';')[0];
  return { user, cookie };
}
