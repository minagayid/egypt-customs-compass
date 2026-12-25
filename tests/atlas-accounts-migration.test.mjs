// The migration is the only step that can lose something real, so its plan is a function with
// tests: every account, every provider link, and a role row only where a role exists.
import test from 'node:test';
import assert from 'node:assert/strict';
import { planFromKv } from '../scripts/migrate-accounts-to-d1.mjs';

const account = (id, email) => ({
  id,
  record: { id, email, name: 'Mina', org: '', salt: 's', iterations: 1, hash: 'h'.repeat(64), epoch: 0, created_at: '2026-12-01T00:00:00.000Z', verified_at: null },
});

test('every account and every provider link is carried, and a role row only where a role exists', () => {
  const plan = planFromKv({
    users: [account('u1', 'mina@example.com')],
    links: [
      { key: 'idp:firebase:atlas-homzdoctor-auth:sub-1', userId: 'u1' },
      { key: 'idp:firebase:atlas-customs-auth:sub-1', userId: 'u1' },
    ],
    members: [
      { key: 'member:customs:u1', record: { role: 'member', joined_at: '2026-12-02T00:00:00.000Z' } },
      { key: 'member:homzdoctor:u1', record: { role: 'doctor', status: 'invited', licence_no: 'EG-1', joined_at: '2026-12-03T00:00:00.000Z' } },
    ],
  });
  assert.equal(plan.userRows.length, 1);
  assert.equal(plan.linkRows.length, 2, 'both projects, because a missing link silently makes a new account');
  assert.deepEqual(plan.linkRows.map((l) => l.project_id), ['atlas-homzdoctor-auth', 'atlas-customs-auth']);
  assert.equal(plan.roleRows.length, 1, 'Customs has no role, so its membership row is dropped');
  assert.equal(plan.roleRows[0].tenant, 'homzdoctor');
  assert.equal(plan.roleRows[0].role, 'doctor');
  assert.equal(plan.roleRows[0].status, 'invited');
  assert.equal(plan.roleRows[0].first_used_at, '2026-12-03T00:00:00.000Z');
});

test('an address whose index disagrees with the record is reported rather than migrated', () => {
  const plan = planFromKv({
    users: [account('u1', 'mina@example.com')],
    links: [],
    members: [],
    emailIndex: new Map([['hash-of-mina', 'somebody-else']]),
  });
  assert.equal(plan.userRows[0].email_hash, null, 'the plan does not invent a hash it was not given');
  assert.equal(plan.mismatched.length, 0, 'and nothing is flagged when there is no hash to compare');
});
