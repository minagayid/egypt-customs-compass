// Who may read one case, and nothing else.
//
// This module is the privacy promise in code. It is a pure function on purpose: no storage, no
// session, no environment. The caller assembles the facts - the case, the person, their
// memberships, the assignments on that case - and this decides. Every route that returns a case
// asks this first, so a bug here is a breach and a bug anywhere else is a refusal.
//
// The rule the platform promises: a patient's case is visible to the patient, to the doctor it
// is assigned to, to the owner of the clinic that holds it, and to a reviewer who has been given
// that case to review and whose verification is current. Nobody else, for any reason.
//
// Roles are per clinic, not per site: a person can be a doctor at one clinic and a patient at
// another, and the membership that matters is the one for the clinic the case belongs to.

export const CASE_ROLES = ['patient', 'doctor', 'reviewer', 'clinic_owner'];

/* A legacy membership has role 'member', which is what every account on the demo site carries.
 * It grants nothing here: 'member' was a word for "signed in", and reading a case is not
 * something "signed in" should ever have meant. It is mapped to null rather than to patient so
 * that an old account cannot become a patient by accident. */
export function caseRoleOf(membership) {
  if (!membership || typeof membership !== 'object') return null;
  const role = membership.role;
  return CASE_ROLES.includes(role) ? role : null;
}

const isId = (value) => typeof value === 'string' && /^[A-Za-z0-9_-]{6,64}$/.test(value);
const at = (value) => {
  const t = Date.parse(value);
  return Number.isFinite(t) ? t : null;
};

/* A case is well formed when it names its clinic and its patient. A case without them cannot be
 * scoped, and an unscoped case is the one thing this model must never hand out. */
export function caseIsScoped(caseRecord) {
  return Boolean(caseRecord && typeof caseRecord === 'object'
    && isId(caseRecord.id) && isId(caseRecord.tenant) && isId(caseRecord.clinic_id)
    && isId(caseRecord.patient_user_id));
}

/* An assignment is live when it names this case and this doctor and has not been revoked or
 * expired. An assignment with no date is not assumed live: an undated record is a record
 * somebody forgot to finish. */
export function assignmentIsLive(assignment, caseId, doctorUserId, now) {
  if (!assignment || typeof assignment !== 'object') return false;
  if (assignment.case_id !== caseId || assignment.doctor_user_id !== doctorUserId) return false;
  if (assignment.revoked_at) return false;
  const assigned = at(assignment.assigned_at);
  if (assigned === null || assigned > now) return false;
  if (assignment.expires_at) {
    const expires = at(assignment.expires_at);
    if (expires === null || expires <= now) return false;
  }
  return true;
}

/* Reviewer verification. The role is active only while this record is valid: a licence that
 * expired, a decision that was never made, or an evidence reference that is missing all mean
 * "not a reviewer right now", whatever the membership says. */
export function reviewerIsCurrent(verification, now) {
  if (!verification || typeof verification !== 'object') return false;
  if (verification.decision !== 'approved') return false;
  if (!isId(verification.user_id)) return false;
  if (!String(verification.licence_number || '').trim()) return false;
  if (!String(verification.jurisdiction || '').trim()) return false;
  if (!String(verification.evidence_ref || '').trim()) return false;
  if (!String(verification.verified_by || '').trim()) return false;
  const decided = at(verification.decided_at);
  const expires = at(verification.expires_at);
  if (decided === null || decided > now) return false;
  if (expires === null || expires <= now) return false;
  return true;
}

/* A review grant is the one way a reviewer sees a case, and it is per case and per reviewer. */
export function reviewGrantIsLive(grant, caseId, reviewerUserId, now) {
  if (!grant || typeof grant !== 'object') return false;
  if (grant.case_id !== caseId || grant.reviewer_user_id !== reviewerUserId) return false;
  if (grant.revoked_at) return false;
  const granted = at(grant.granted_at);
  if (granted === null || granted > now) return false;
  const expires = at(grant.expires_at);
  if (expires === null || expires <= now) return false;
  return true;
}

/* The decision. Always an object, always with a reason, and the default is no.
 *
 * person:      { id }                        the signed-in account
 * membership:  { tenant, clinic_id, role }    the membership for this case's clinic, or null
 * facts:       { assignments, reviewGrants, reviewerVerification }
 */
export function mayReadCase({ caseRecord, person, membership, facts = {}, now = Date.now() }) {
  const deny = (reason) => ({ allowed: false, reason });
  // An unscoped case is nobody's to read, including its own patient's.
  if (!caseIsScoped(caseRecord)) return deny('case_not_scoped');
  if (!person || !isId(person.id)) return deny('no_person');
  // The membership must be for the case's own clinic. A membership in another clinic, however
  // senior, says nothing about this case.
  if (!membership || membership.tenant !== caseRecord.tenant) return deny('no_membership');
  if (membership.clinic_id !== caseRecord.clinic_id) return deny('other_clinic');
  const role = caseRoleOf(membership);
  if (!role) return deny('no_case_role');

  if (role === 'patient') {
    return caseRecord.patient_user_id === person.id
      ? { allowed: true, reason: 'own_case' }
      : deny('not_their_case');
  }
  if (role === 'doctor') {
    const live = (facts.assignments || []).some((a) => assignmentIsLive(a, caseRecord.id, person.id, now));
    return live ? { allowed: true, reason: 'assigned_doctor' } : deny('not_assigned');
  }
  if (role === 'clinic_owner') {
    // The clinic is already known to match: the membership was checked against the case above.
    return { allowed: true, reason: 'clinic_owner' };
  }
  if (role === 'reviewer') {
    if (!reviewerIsCurrent(facts.reviewerVerification, now)) return deny('reviewer_not_verified');
    const live = (facts.reviewGrants || []).some((g) => reviewGrantIsLive(g, caseRecord.id, person.id, now));
    return live ? { allowed: true, reason: 'reviewing' } : deny('no_review_grant');
  }
  // Unreachable while CASE_ROLES and this function agree; a new role without a rule denies.
  return deny('no_rule_for_role');
}

/* --------------------------------------------------------------- records */

/* The records this model needs, built and checked in one place so a writer cannot produce a
 * shape the access function will refuse to read. Each builder returns { ok: true, record } or
 * { ok: false, errors } - never a partially built record. */

function check(errors, condition, message) {
  if (!condition) errors.push(message);
}

export function buildClinic({ id, tenant, name, created_at = new Date().toISOString() } = {}) {
  const errors = [];
  check(errors, isId(id), 'clinic id must be 6-64 url-safe characters');
  check(errors, isId(tenant), 'tenant must be a known site id');
  check(errors, typeof name === 'string' && name.trim().length >= 2 && name.trim().length <= 120,
    'clinic name must be 2-120 characters');
  check(errors, at(created_at) !== null, 'created_at must be a date');
  if (errors.length) return { ok: false, errors };
  return { ok: true, record: { id, tenant, name: name.trim(), created_at } };
}

export function buildCaseMembership({ tenant, user_id, clinic_id, role, joined_at = new Date().toISOString() } = {}) {
  const errors = [];
  check(errors, isId(tenant), 'tenant must be a known site id');
  check(errors, isId(user_id), 'user id is required');
  check(errors, isId(clinic_id), 'a case membership belongs to a clinic');
  check(errors, CASE_ROLES.includes(role), 'role must be one of ' + CASE_ROLES.join(', '));
  check(errors, at(joined_at) !== null, 'joined_at must be a date');
  if (errors.length) return { ok: false, errors };
  return { ok: true, record: { tenant, user_id, clinic_id, role, joined_at } };
}

export function buildCase({ id, tenant, clinic_id, patient_user_id, created_at = new Date().toISOString() } = {}) {
  const errors = [];
  check(errors, isId(id), 'case id is required');
  check(errors, isId(tenant), 'tenant must be a known site id');
  check(errors, isId(clinic_id), 'a case belongs to a clinic');
  check(errors, isId(patient_user_id), 'a case belongs to a patient');
  check(errors, at(created_at) !== null, 'created_at must be a date');
  if (errors.length) return { ok: false, errors };
  return { ok: true, record: { id, tenant, clinic_id, patient_user_id, created_at } };
}

export function buildAssignment({ case_id, tenant, doctor_user_id, assigned_by, assigned_at = new Date().toISOString(), expires_at = null } = {}) {
  const errors = [];
  check(errors, isId(case_id), 'case id is required');
  check(errors, isId(tenant), 'tenant must be a known site id');
  check(errors, isId(doctor_user_id), 'an assignment names the doctor');
  check(errors, isId(assigned_by), 'an assignment records who made it');
  check(errors, at(assigned_at) !== null, 'assigned_at must be a date');
  check(errors, expires_at === null || at(expires_at) !== null, 'expires_at must be a date or null');
  if (errors.length) return { ok: false, errors };
  return { ok: true, record: { case_id, tenant, doctor_user_id, assigned_by, assigned_at, expires_at, revoked_at: null } };
}

/* The reviewer record. Building it is not verifying it: `decision` is 'approved' only when
 * somebody with the authority to admit a reviewer has said so, and the access function reads
 * that field, not the membership. */
export function buildReviewerVerification({ user_id, licence_number, jurisdiction, evidence_ref, verified_by, decided_at = new Date().toISOString(), expires_at, decision = 'pending' } = {}) {
  const errors = [];
  check(errors, isId(user_id), 'user id is required');
  check(errors, typeof licence_number === 'string' && licence_number.trim().length >= 3, 'licence number is required');
  check(errors, typeof jurisdiction === 'string' && jurisdiction.trim().length >= 2, 'jurisdiction is required');
  check(errors, typeof evidence_ref === 'string' && evidence_ref.trim().length >= 3, 'an evidence reference is required');
  check(errors, typeof verified_by === 'string' && verified_by.trim().length >= 2, 'who verified is required');
  check(errors, ['pending', 'approved', 'refused'].includes(decision), 'decision must be pending, approved or refused');
  check(errors, at(decided_at) !== null, 'decided_at must be a date');
  check(errors, at(expires_at) !== null, 'an approval expires; expires_at is required');
  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    record: {
      user_id, licence_number: licence_number.trim(), jurisdiction: jurisdiction.trim(),
      evidence_ref: evidence_ref.trim(), verified_by: verified_by.trim(),
      decided_at, expires_at, decision,
    },
  };
}
