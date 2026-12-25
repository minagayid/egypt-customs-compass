// A clinician approving, editing or refusing the prescription draft.
//
// The draft is written by the model and is worth nothing until this runs. Every
// field can be changed here, the change is kept with the reviewer's name and the
// time, and the version that was approved is what the person sees. Nothing is
// released by the model alone.
import { resolveClinician, assignedCase, reviewerFrom, mayReview } from './_access.mjs';
import { clinicalRelease, isDemo, demoRefusal,
  getCase, getKV, guard, json, publicCase, putCase, readJson, sameOrigin, fail,
} from '../_lib.mjs';

// A prescription decision needs its own declaration, not the clinical release one: opening the
// case records does not open prescribing.

const clean = (value, max) => String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max);

export async function onRequestPost({ request, env }) {
  if (isDemo(env)) return demoRefusal();
  if (!clinicalRelease(env).prescription) return fail(403, 'clinical_release_disabled', 'Prescription decisions are unavailable.');
  if (!sameOrigin(request)) return fail(403, 'bad_origin', 'Cross-origin submissions are not accepted.');
  try {
    getKV(env);
    // The same identity the queue resolves: a reviewer account with a grant, and the older clinic
    // cookie still accepted. A reviewer who can read a case and not decide its prescription is a
    // dead end, and the person waiting for that decision never hears why.
    const who = await resolveClinician(env, request);
    // One refusal for a stranger and for a signed-in account the grants do not name:
    // which of the two it is belongs to the page that can say it, and a store that
    // cannot be read is neither (it throws, and guard answers for it).
    if (!who.ok || !mayReview(who.person)) return fail(401, 'signed_out', 'Sign in to review a prescription.');
    const clinician = who.person;
    const body = await readJson(request, 40000);
    const reviewer = reviewerFrom(clinician);
    if (!reviewer) return fail(403, 'reviewer_identity_required', 'This session has no reviewer account id, so it cannot decide a prescription.');
    /* The case comes from the grant, not from the id in the body. Reading the store by id here
       meant a clinician granted one case could approve or refuse a prescription on any case whose
       id they had, including one in another tenant: the session check said who they were, and
       nothing said which cases were theirs. */
    const record = await assignedCase(env, clinician, body.id);
    if (!record) return fail(404, 'not_found', 'That case is not in the clinic queue.');
    if (!record.prescription) return fail(409, 'no_prescription', 'This case has no prescription draft.');
    if (record.prescription.status !== 'draft') {
      return fail(409, 'already_decided', 'This prescription has already been decided. A new draft is needed to change it.');
    }

    const decision = body.decision === 'approved' ? 'approved' : body.decision === 'rejected' ? 'rejected' : null;
    if (!decision) return fail(400, 'bad_decision', 'Choose approve or refuse.');
    const note = clean(body.note, 800);
    if (decision === 'rejected' && !note) return fail(400, 'note_required', 'Say why it is being refused.');

    let items = record.prescription.items;
    if (decision === 'approved') {
      const edited = Array.isArray(body.items) ? body.items : null;
      if (edited) {
        items = edited.map((row) => ({
          drug: clean(row && row.drug, 120),
          dose: clean(row && row.dose, 80),
          route: clean(row && row.route, 40),
          frequency: clean(row && row.frequency, 60),
          duration: clean(row && row.duration, 60),
          notes: clean(row && row.notes, 200),
        })).filter((row) => row.drug && row.dose).slice(0, 6);
        if (!items.length) return fail(400, 'empty_prescription', 'A prescription needs at least one medicine with a dose.');
      }
    }

    const now = new Date().toISOString();
    const prescription = {
      ...record.prescription,
      status: decision,
      items,
      reviewed_by: reviewer,
      reviewed_at: now,
      note,
      history: [...(record.prescription.history || []), {
        items: record.prescription.items,
        status: record.prescription.status,
        at: record.prescription.prepared_at,
        prepared_by: record.prescription.prepared_by,
        decision,
        reviewer,
        at_decision: now,
        note,
      }],
    };

    const updated = {
      ...record,
      prescription,
      // Approving the prescription is the clinical decision this case was
      // waiting for, so the case status follows it rather than lagging behind.
      status: decision === 'approved' ? 'approved' : record.status,
      review: decision === 'approved'
        ? { decision: 'approved', note: note || 'Prescription approved as written.', corrections: [], reviewer, at: now }
        : record.review,
      updated_at: now,
    };
    await putCase(env, updated);
    return json({ case: publicCase(updated) });
  } catch (error) {
    return guard(error);
  }
}
