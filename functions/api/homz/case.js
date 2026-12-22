import {
  BadInput, StoreMissing, caseSummary, completeness, deleteCase, getCase, getKV, guard, interpretLabs,
  deferredMedicines, isDemo, demoRefusal, json, lookupMedicines, publicCase, putCase, readJson, sameOrigin, scheduleMedicineRetry, sha256Hex, timingSafeEqualHex, validateIntake, validateLabs, fail,
} from './_lib.mjs';
import { screen } from './redflags.mjs';
import { readStory } from './story-parse.mjs';
import { reviewerSignedIn } from './clinic/_access.mjs';

async function loadAuthorised(env, id, token) {
  const record = await getCase(env, id);
  if (!record || !token) return null;
  return timingSafeEqualHex(await sha256Hex(String(token)), record.token_hash) ? record : null;
}

export async function onRequestGet({ request, env }) {
  if (isDemo(env)) return demoRefusal();
  try {
    getKV(env);
    const url = new URL(request.url);
    const record = await loadAuthorised(env, url.searchParams.get('id'), url.searchParams.get('token'));
    if (!record) return fail(404, 'not_found', 'No case matches that link.');
    return json({ case: publicCase(record), summary: caseSummary(record) });
  } catch (error) {
    return guard(error);
  }
}

// The person sends a corrected case back for review.
export async function onRequestPatch({ request, env, waitUntil }) {
  // A demonstration deployment keeps nothing, so a write path says so before it does
  // anything else: a stale page gets a typed refusal rather than a silent success.
  if (isDemo(env)) return demoRefusal();
  if (!sameOrigin(request)) return fail(403, 'bad_origin', 'Cross-origin submissions are not accepted.');
  // A reviewer does not edit the case they judge.
  if (await reviewerSignedIn(env, request)) {
    return fail(403, 'reviewer_cannot_edit', 'A reviewer account does not change a case; it accepts or rejects the output.');
  }
  try {
    getKV(env);
    const body = await readJson(request);
    const record = await loadAuthorised(env, body.id, body.token);
    if (!record) return fail(404, 'not_found', 'No case matches that link.');
    if (record.status === 'approved') return fail(409, 'already_approved', 'This case is already approved. Start a new case if something has changed.');
    const intake = validateIntake(body.intake);
    const labsInput = validateLabs(body.labs);
    const story = intake.story || intake.main;
    const triage = screen(story, { age: intake.age });
    const labs = labsInput.length ? interpretLabs(labsInput, intake) : null;
    // Same as create: the page can ask for the check to run after the case is
    // answered, so an edit does not wait on a lookup either.
    const meds = !intake.meds.length
      ? { rows: [], interactions: [], steps: [], timed_out: false }
      : body.medicines === 'defer' ? deferredMedicines() : await lookupMedicines(intake.meds);
    const now = new Date().toISOString();
    const previous = record.review;
    const updated = {
      ...record,
      intake,
      triage,
      story_read: readStory(story),
      labs,
      medicines: meds,
      revision: (record.revision || 1) + 1,
      status: 'waiting',
      updated_at: now,
      completeness: completeness(intake, labsInput, record.images || []),
      review: null,
      review_history: previous ? [...(record.review_history || []), previous] : (record.review_history || []),
    };
    await putCase(env, updated);
    // Same as create: a check that ran out of its budget is retried once behind the
    // response rather than lost.
    if (meds.timed_out || meds.pending) await scheduleMedicineRetry(env, record.id, waitUntil);
    return json({ case: publicCase(updated), summary: caseSummary(updated) });
  } catch (error) {
    return guard(error);
  }
}

export async function onRequestDelete({ request, env }) {
  // A demonstration deployment keeps nothing, so a write path says so before it does
  // anything else: a stale page gets a typed refusal rather than a silent success.
  if (isDemo(env)) return demoRefusal();
  try {
    getKV(env);
    const url = new URL(request.url);
    const record = await loadAuthorised(env, url.searchParams.get('id'), url.searchParams.get('token'));
    if (!record) return fail(404, 'not_found', 'No case matches that link.');
    await deleteCase(env, record.id);
    return json({ deleted: true });
  } catch (error) {
    return guard(error);
  }
}
