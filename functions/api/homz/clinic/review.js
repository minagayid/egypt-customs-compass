import { assignedClinician, assignedCase, clinicianCaseView, reviewerFrom } from './_access.mjs';
import { isDemo, getKV, guard, json, putCase, readJson, sameOrigin, fail,
} from '../_lib.mjs';
import { DEMO_CASE_ID, DEMO_REVIEWER, demoClinicCase, demoClinicReview, demoLang } from './demo-queue.mjs';

const FIELDS = ['main', 'duration', 'severity', 'onset', 'symptoms', 'meds', 'allergies', 'history', 'labs', 'images', 'other'];

/** The decision as the route will record it, or the refusal that stops it. */
function readDecision(body) {
  // This pilot records corrections only; an extraction check is not clinical approval.
  if (body.decision === 'approved') return { refusal: fail(403, 'clinical_release_disabled', 'Clinical decisions are not available in the pilot.') };
  const decision = body.decision === 'corrections' ? 'corrections' : null;
  if (!decision) return { refusal: fail(400, 'bad_decision', 'Choose approve or ask for corrections.') };
  const note = String(body.note || '').replace(/\s+/g, ' ').trim().slice(0, 1200);
  const corrections = [];
  if (decision === 'corrections') {
    if (!note) return { refusal: fail(400, 'note_required', 'Write what needs correcting.') };
    for (const item of Array.isArray(body.corrections) ? body.corrections.slice(0, 12) : []) {
      const field = FIELDS.includes(item && item.field) ? item.field : 'other';
      const text = String((item && item.text) || '').replace(/\s+/g, ' ').trim().slice(0, 400);
      if (!text) continue;
      corrections.push({ field, before: String((item && item.before) || '').slice(0, 300), text });
    }
    if (!corrections.length) return { refusal: fail(400, 'corrections_required', 'Add at least one item that needs correcting.') };
  }
  return { decision, note, corrections };
}

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return fail(403, 'bad_origin', 'Cross-origin submissions are not accepted.');
  // A demonstration keeps no cases, but it still shows the case and still takes a review of it:
  // the decision is returned to the page and written nowhere, and the page says so. The rules
  // below are the same rules, in the same order, on both deployments.
  const demo = isDemo(env);
  try {
    if (!demo) getKV(env);
    const clinician = demo ? null : await assignedClinician(env, request);
    if (!demo && !clinician) return fail(401, 'signed_out', 'Sign in to review a case.');
    const body = await readJson(request, 40000);
    // A decision has to belong to somebody. A session that resolves to a person with no account id
    // cannot record one, because the record would then say "a clinician decided" and name nobody.
    const reviewer = demo ? DEMO_REVIEWER : reviewerFrom(clinician);
    if (!reviewer) return fail(403, 'reviewer_identity_required', 'This session has no reviewer account id, so it cannot decide a case.');
    const record = demo
      ? (String(body.id) === DEMO_CASE_ID ? demoClinicCase(new Date().toISOString(), demoLang(request, body)) : null)
      : await assignedCase(env, clinician, body.id);
    if (!record) return fail(404, 'not_found', 'That case is not in the clinic queue.');
    const read = readDecision(body);
    if (read.refusal) return read.refusal;
    const { decision, note, corrections } = read;
    if (demo) return json(demoClinicReview({ decision, note, corrections }, new Date().toISOString(), demoLang(request, body)));
    const now = new Date().toISOString();
    const review = {
      decision, note, corrections,
      reviewer,
      at: now,
    };
    const updated = {
      ...record,
      status: decision,
      review,
      updated_at: now,
      review_history: [...(record.review_history || []), ...(record.review ? [record.review] : [])],
    };
    await putCase(env, updated);
    return json({ case: clinicianCaseView(updated) });
  } catch (error) {
    return guard(error);
  }
}
