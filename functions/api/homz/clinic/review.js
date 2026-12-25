import { resolveClinician, assignedCase, clinicianCaseView, reviewerFrom, mayReview } from './_access.mjs';
import { canonicalDecision } from './_review-vocabulary.mjs';
import { clinicalRelease, isDemo, getKV, guard, json, putCase, readJson, sameOrigin, fail,
} from '../_lib.mjs';

const FIELDS = ['main', 'duration', 'severity', 'onset', 'symptoms', 'meds', 'allergies', 'history', 'labs', 'images', 'other'];

/** The decision as the route will record it, or the refusal that stops it. */
function readDecision(body, approve = false) {
  // Approving a case is a clinical decision, and the deployment has to declare that it releases
  // clinical records before it can be recorded. Undeclared, the answer is the same refusal as
  // everywhere else, so a pilot that records corrections only cannot quietly start approving.
  if (body.decision === 'approved' && !approve) {
    return { refusal: fail(403, 'clinical_release_disabled', 'Clinical decisions are not available in the pilot.') };
  }
  // One vocabulary, from one place: the page's words and the record's words are the same words.
  const decision = canonicalDecision(body.decision);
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
  // A demonstration has no review endpoint. The page builds and shows the review itself, so a note
  // a clinician writes never leaves their browser; accepting it here and returning it un-stored
  // would still mean the note travelled, which is not what the page promises.
  if (demo) return fail(403, 'demo_read_only', 'This deployment is a demonstration: a review is shown on the page and never sent here.');
  try {
    getKV(env);
    const who = await resolveClinician(env, request);
    // One refusal for a stranger and for a signed-in account the grants do not name:
    // which of the two it is belongs to the page that can say it, and a store that
    // cannot be read is neither (it throws, and guard answers for it).
    if (!who.ok || !mayReview(who.person)) return fail(401, 'signed_out', 'Sign in to review a case.');
    const clinician = who.person;
    const body = await readJson(request, 40000);
    // A decision has to belong to somebody. A session that resolves to a person with no account id
    // cannot record one, because the record would then say "a clinician decided" and name nobody.
    const reviewer = reviewerFrom(clinician);
    if (!reviewer) return fail(403, 'reviewer_identity_required', 'This session has no reviewer account id, so it cannot decide a case.');
    const record = await assignedCase(env, clinician, body.id);
    if (!record) return fail(404, 'not_found', 'That case is not in the clinic queue.');
    const read = readDecision(body, clinicalRelease(env).clinical);
    if (read.refusal) return read.refusal;
    const { decision, note, corrections } = read;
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
