// The rule the platform rests on: nothing the AI drafts reaches the patient until a doctor
// approves it. The enforcement is not a page check - it is the payload. A draft no doctor has
// approved is absent from the patient's case object, because a field that is not in the payload
// cannot be rendered by a page that forgets to check.
//
// The reviewer holds a veto and an audit view, not a second key (RELEASE.reviewerMayApprove). If
// that ever flips, this test is where the decision becomes visible.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_RETENTION_DAYS, RELEASE, publicCase, releasedBy, retainUntil, retentionDays,
} from '../functions/api/homz/_lib.mjs';

const DRAFT = {
  diagnosis: 'Irreversible pulpitis, lower right first molar',
  differential: ['Periodontal abscess', 'Cracked tooth syndrome'],
  investigations: ['Periapical radiograph'],
  prescription: ['Amoxicillin 500 mg three times a day for five days'],
  model: 'fixture-model', version: 1, created_at: '2026-12-25T18:00:00.000Z',
};

const record = (extra = {}) => ({
  id: '11111111-2222-3333-4444-555555555555',
  token_hash: 'hash',
  created_at: '2026-12-25T17:00:00.000Z',
  intake: { story: 'fictional: my lower right tooth aches' },
  triage: { level: 'routine', matches: [] },
  draft: { ...DRAFT },
  ...extra,
});

const approved = (role) => ({
  state: 'approved', role, by_user_id: 'user-1', at: '2026-12-25T18:30:00.000Z', note: '', version: 1,
});

test('a draft no doctor has approved is absent from the patient payload', () => {
  const payload = publicCase(record());
  assert.equal('draft' in payload, false, 'the draft key is in the patient payload');
  const text = JSON.stringify(payload);
  for (const value of [DRAFT.diagnosis, ...DRAFT.differential, ...DRAFT.prescription]) {
    assert.ok(!text.includes(value), 'an unapproved draft string reached the patient payload: ' + value);
  }
  assert.equal(payload.token_hash, undefined, 'the token hash is still stripped');
});

test('an approved draft is there, once a doctor approved it', () => {
  const payload = publicCase(record({ release: approved('doctor') }));
  assert.equal(payload.draft.diagnosis, DRAFT.diagnosis);
  assert.deepEqual(payload.draft.prescription, DRAFT.prescription);
});

test('a reviewer approval does not release while the policy says it does not', () => {
  assert.equal(RELEASE.reviewerMayApprove, false, 'the policy changed: this test is the place to say so out loud');
  assert.equal(releasedBy(record({ release: approved('reviewer') })), null);
  assert.equal('draft' in publicCase(record({ release: approved('reviewer') })), false);
});

test('a refused case carries no draft either, and a draft state carries none', () => {
  for (const state of ['refused', 'draft']) {
    const payload = publicCase(record({ release: { ...approved('doctor'), state } }));
    assert.equal('draft' in payload, false, state + ' released the draft');
  }
});

test('retention is a period that can be set, not a comment', () => {
  assert.equal(retentionDays({}), DEFAULT_RETENTION_DAYS);
  assert.equal(retentionDays({ HOMZ_RETENTION_DAYS: '30' }), 30);
  assert.equal(retentionDays({ HOMZ_RETENTION_DAYS: '0' }), DEFAULT_RETENTION_DAYS, 'zero days would erase on write');
  assert.equal(retentionDays({ HOMZ_RETENTION_DAYS: 'forever' }), DEFAULT_RETENTION_DAYS);
  assert.equal(retentionDays({ HOMZ_RETENTION_DAYS: '99999' }), DEFAULT_RETENTION_DAYS);
  assert.equal(retainUntil('2026-12-25T00:00:00.000Z', 30), '2027-01-24T00:00:00.000Z');
  assert.equal(retainUntil('not a date', 30), null);
});
