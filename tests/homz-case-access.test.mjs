// The privacy promise: a patient's case is visible to the patient, the doctor it is assigned to,
// the owner of the clinic that holds it, and a reviewer given that case with a current
// verification. Everyone else is refused, and every refusal says why. These tests are the
// contract, so they are written as the matrix a reviewer would ask for, not as a tour of the code.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CASE_ROLES, mayReadCase, caseRoleOf, caseIsScoped, assignmentIsLive, reviewerIsCurrent,
  reviewGrantIsLive, buildClinic, buildCaseMembership, buildCase, buildAssignment,
  buildReviewerVerification,
} from '../lib/atlas-production/homz-case-access.mjs';

const NOW = Date.parse('2026-12-25T12:00:00Z');
const iso = (ms) => new Date(ms).toISOString();
const TENANT = 'homzdoctor';
const CLINIC = 'clinic_giza_1';
const OTHER_CLINIC = 'clinic_cairo_2';
const PATIENT = 'user_patient_1';
const DOCTOR = 'user_doctor_1';
const OWNER = 'user_owner_1';
const REVIEWER = 'user_reviewer_1';
const STRANGER = 'user_stranger_1';

const caseRecord = { id: 'case_abc123', tenant: TENANT, clinic_id: CLINIC, patient_user_id: PATIENT, created_at: iso(NOW - 86400000) };
const membership = (role, clinic = CLINIC, user = 'x') => ({ tenant: TENANT, clinic_id: clinic, role, user_id: user });
const liveAssignment = (doctor = DOCTOR) => ({ case_id: caseRecord.id, doctor_user_id: doctor, assigned_by: OWNER, assigned_at: iso(NOW - 3600000), revoked_at: null });
const currentVerification = { user_id: REVIEWER, licence_number: 'EG-12345', jurisdiction: 'EG', evidence_ref: 'doc_1', verified_by: OWNER, decided_at: iso(NOW - 86400000), expires_at: iso(NOW + 86400000), decision: 'approved' };
const liveGrant = { case_id: caseRecord.id, reviewer_user_id: REVIEWER, granted_at: iso(NOW - 60000), expires_at: iso(NOW + 3600000), revoked_at: null };

const ask = (role, person, facts = {}, m = membership(role), c = caseRecord, now = NOW) =>
  mayReadCase({ caseRecord: c, person: { id: person }, membership: m, facts, now });

test('the patient reads their own case and nothing else', () => {
  assert.deepEqual(ask('patient', PATIENT), { allowed: true, reason: 'own_case' });
  assert.deepEqual(ask('patient', STRANGER), { allowed: false, reason: 'not_their_case' });
  // Another patient, correctly scoped, still cannot read this case.
  assert.equal(ask('patient', 'user_patient_2').allowed, false);
});

test('the assigned doctor reads it; an unassigned doctor and a revoked assignment do not', () => {
  assert.deepEqual(ask('doctor', DOCTOR, { assignments: [liveAssignment()] }), { allowed: true, reason: 'assigned_doctor' });
  assert.deepEqual(ask('doctor', DOCTOR, { assignments: [] }), { allowed: false, reason: 'not_assigned' });
  const revoked = { ...liveAssignment(), revoked_at: iso(NOW - 1000) };
  assert.equal(ask('doctor', DOCTOR, { assignments: [revoked] }).allowed, false);
  // An assignment to a different doctor is not an assignment to this one.
  assert.equal(ask('doctor', DOCTOR, { assignments: [liveAssignment('user_doctor_2')] }).allowed, false);
  // An undated assignment is not assumed live.
  assert.equal(ask('doctor', DOCTOR, { assignments: [{ ...liveAssignment(), assigned_at: undefined }] }).allowed, false);
  // An expired one is over.
  assert.equal(ask('doctor', DOCTOR, { assignments: [{ ...liveAssignment(), expires_at: iso(NOW - 1) }] }).allowed, false);
});

test('the clinic owner reads the clinic\'s cases, and not another clinic\'s', () => {
  assert.deepEqual(ask('clinic_owner', OWNER), { allowed: true, reason: 'clinic_owner' });
  assert.deepEqual(ask('clinic_owner', OWNER, {}, membership('clinic_owner', OTHER_CLINIC)), { allowed: false, reason: 'other_clinic' });
});

test('a reviewer needs both a current verification and a grant for this case', () => {
  assert.deepEqual(ask('reviewer', REVIEWER, { reviewerVerification: currentVerification, reviewGrants: [liveGrant] }),
    { allowed: true, reason: 'reviewing' });
  assert.deepEqual(ask('reviewer', REVIEWER, { reviewGrants: [liveGrant] }), { allowed: false, reason: 'reviewer_not_verified' });
  assert.deepEqual(ask('reviewer', REVIEWER, { reviewerVerification: currentVerification }), { allowed: false, reason: 'no_review_grant' });
  const expired = { ...currentVerification, expires_at: iso(NOW - 1) };
  assert.equal(ask('reviewer', REVIEWER, { reviewerVerification: expired, reviewGrants: [liveGrant] }).allowed, false);
  const pending = { ...currentVerification, decision: 'pending' };
  assert.equal(ask('reviewer', REVIEWER, { reviewerVerification: pending, reviewGrants: [liveGrant] }).allowed, false);
  // A grant to another reviewer is not a grant to this one.
  assert.equal(ask('reviewer', REVIEWER, { reviewerVerification: currentVerification, reviewGrants: [{ ...liveGrant, reviewer_user_id: 'user_reviewer_2' }] }).allowed, false);
});

test('a legacy member is not a patient, a doctor, or anything else', () => {
  // 'member' is what every demo account carries. It must not read a case by accident.
  assert.equal(caseRoleOf({ role: 'member' }), null);
  assert.deepEqual(ask('member', PATIENT), { allowed: false, reason: 'no_case_role' });
});

test('an unscoped case is refused to everyone, including its own patient', () => {
  const unscoped = { ...caseRecord, clinic_id: undefined };
  assert.equal(caseIsScoped(unscoped), false);
  assert.deepEqual(mayReadCase({ caseRecord: unscoped, person: { id: PATIENT }, membership: membership('patient'), facts: {}, now: NOW }),
    { allowed: false, reason: 'case_not_scoped' });
});

test('a membership in another clinic, however senior, reads nothing here', () => {
  assert.deepEqual(ask('patient', PATIENT, {}, membership('patient', OTHER_CLINIC)), { allowed: false, reason: 'other_clinic' });
  assert.deepEqual(ask('clinic_owner', OWNER, {}, membership('clinic_owner', OTHER_CLINIC)), { allowed: false, reason: 'other_clinic' });
});

test('no membership, no person, no read', () => {
  assert.deepEqual(mayReadCase({ caseRecord, person: { id: PATIENT }, membership: null, facts: {}, now: NOW }),
    { allowed: false, reason: 'no_membership' });
  assert.deepEqual(mayReadCase({ caseRecord, person: null, membership: membership('patient'), facts: {}, now: NOW }),
    { allowed: false, reason: 'no_person' });
  // A membership for a different tenant is not a membership for this case.
  assert.equal(mayReadCase({ caseRecord, person: { id: PATIENT }, membership: { ...membership('patient'), tenant: 'customs' }, facts: {}, now: NOW }).allowed, false);
});

test('the records are built or refused whole, never half', () => {
  assert.equal(buildClinic({ id: CLINIC, tenant: TENANT, name: 'Giza Clinic' }).ok, true);
  assert.equal(buildClinic({ id: CLINIC, tenant: TENANT, name: '' }).ok, false);
  assert.equal(buildCaseMembership({ tenant: TENANT, user_id: DOCTOR, clinic_id: CLINIC, role: 'doctor' }).ok, true);
  assert.equal(buildCaseMembership({ tenant: TENANT, user_id: DOCTOR, clinic_id: CLINIC, role: 'member' }).ok, false);
  assert.equal(buildCaseMembership({ tenant: TENANT, user_id: DOCTOR, role: 'doctor' }).ok, false, 'no clinic');
  assert.equal(buildCase({ id: caseRecord.id, tenant: TENANT, clinic_id: CLINIC, patient_user_id: PATIENT }).ok, true);
  assert.equal(buildCase({ id: caseRecord.id, tenant: TENANT, clinic_id: CLINIC }).ok, false, 'no patient');
  assert.equal(buildAssignment({ case_id: caseRecord.id, tenant: TENANT, doctor_user_id: DOCTOR, assigned_by: OWNER }).ok, true);
  assert.equal(buildAssignment({ case_id: caseRecord.id, tenant: TENANT, doctor_user_id: DOCTOR }).ok, false, 'no assigner');
  assert.equal(buildReviewerVerification({ user_id: REVIEWER, licence_number: 'EG-12345', jurisdiction: 'EG', evidence_ref: 'doc_licence_1', verified_by: OWNER, expires_at: iso(NOW + 1000) }).ok, true);
  assert.equal(buildReviewerVerification({ user_id: REVIEWER, licence_number: 'EG-12345', jurisdiction: 'EG', evidence_ref: 'doc_licence_1', verified_by: OWNER }).ok, false, 'no expiry');
  // A record built by the builder is one the access function can read.
  const built = buildAssignment({ case_id: caseRecord.id, tenant: TENANT, doctor_user_id: DOCTOR, assigned_by: OWNER, assigned_at: iso(NOW - 1000) }).record;
  assert.equal(assignmentIsLive(built, caseRecord.id, DOCTOR, NOW), true);
});

test('the helpers answer only about the exact case, person and time they were given', () => {
  assert.equal(assignmentIsLive(liveAssignment(), 'case_other_1', DOCTOR, NOW), false);
  assert.equal(reviewerIsCurrent({ ...currentVerification, evidence_ref: '' }, NOW), false);
  assert.equal(reviewGrantIsLive({ ...liveGrant, revoked_at: iso(NOW) }, caseRecord.id, REVIEWER, NOW), false);
  assert.deepEqual(CASE_ROLES, ['patient', 'doctor', 'reviewer', 'clinic_owner']);
});
