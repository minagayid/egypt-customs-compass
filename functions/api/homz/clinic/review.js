import { assignedClinician, assignedCase, clinicianCaseView, reviewerFrom } from './_access.mjs';
import { isDemo, demoRefusal,
  getKV, guard, json, putCase, readJson, sameOrigin, fail,
} from '../_lib.mjs';

const FIELDS = ['main', 'duration', 'severity', 'onset', 'symptoms', 'meds', 'allergies', 'history', 'labs', 'images', 'other'];

export async function onRequestPost({ request, env }) {
  if (isDemo(env)) return demoRefusal();
  if (!sameOrigin(request)) return fail(403, 'bad_origin', 'Cross-origin submissions are not accepted.');
  try {
    getKV(env);
    const clinician = await assignedClinician(env, request);
    if (!clinician) return fail(401, 'signed_out', 'Sign in to review a case.');
    const body = await readJson(request, 40000);
    // A decision has to belong to somebody. A session that resolves to a person with no account id
    // cannot record one, because the record would then say "a clinician decided" and name nobody.
    const reviewer = reviewerFrom(clinician);
    if (!reviewer) return fail(403, 'reviewer_identity_required', 'This session has no reviewer account id, so it cannot decide a case.');
    const record = await assignedCase(env, clinician, body.id);
    if (!record) return fail(404, 'not_found', 'That case is not in the clinic queue.');
    // This pilot records corrections only; an extraction check is not clinical approval.
    if (body.decision === 'approved') return fail(403, 'clinical_release_disabled', 'Clinical decisions are not available in the pilot.');
    const decision = body.decision === 'corrections' ? 'corrections' : null;
    if (!decision) return fail(400, 'bad_decision', 'Choose approve or ask for corrections.');
    const note = String(body.note || '').replace(/\s+/g, ' ').trim().slice(0, 1200);
    const corrections = [];
    if (decision === 'corrections') {
      if (!note) return fail(400, 'note_required', 'Write what needs correcting.');
      for (const item of Array.isArray(body.corrections) ? body.corrections.slice(0, 12) : []) {
        const field = FIELDS.includes(item && item.field) ? item.field : 'other';
        const text = String((item && item.text) || '').replace(/\s+/g, ' ').trim().slice(0, 400);
        if (!text) continue;
        corrections.push({ field, before: String((item && item.before) || '').slice(0, 300), text });
      }
      if (!corrections.length) return fail(400, 'corrections_required', 'Add at least one item that needs correcting.');
    }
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
