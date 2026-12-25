// The reviewing doctor: the person who makes an output count.
//
// A reviewer signs in with their own account, sees the output of a case they were granted,
// and accepts or rejects it with a reason. They cannot file a case and they cannot edit one;
// they cannot see a case they were not granted, or one another reviewer has already decided.
// Every decision is recorded against the case with who and when, and nothing is overwritten:
// the previous decision moves into the case's review history.
//
// This is not an admin. An admin changes the system; a reviewer answers one question about
// one output, and the answer is the thing the clinic is waiting for.
import { reviewerPerson, reviewerCase, reviewerCases, clinicianCaseView } from './clinic/_access.mjs';
import { getKV, guard, json, putCase, readJson, sameOrigin, fail, isDemo, demoRefusal } from './_lib.mjs';
import { canonicalDecision } from './clinic/_review-vocabulary.mjs';

/* The same two answers the clinic route records. `accepted` and `rejected` are read as aliases so a
   page written against this route's older wording still works; the record says `approved` or
   `corrections`, which are the statuses the queue counts. */
const DECISIONS = ['approved', 'corrections'];

/* One account, named by id.
 *
 * The role says a person may review; it does not say which person, and a role-wide match would
 * mean any account that ever carries `reviewer` can decide an output. This route opens for the
 * one account the owner named in HOMZ_REVIEWER_ACCOUNT and refuses every other, including an
 * account that carries the role. With the variable unset it refuses everyone: a route that opens
 * because a deployment forgot to name anybody is the failure this exists to prevent.
 *
 * What it does not do is claim clinical validation. The owner and the reviewer are one person, so
 * this is an operational review of an output - it stands, or it does not - and the clinical release
 * stays closed in the same build. A person cannot independently validate what they built. */
export function reviewerAccount(env) {
  const named = String((env && env.HOMZ_REVIEWER_ACCOUNT) || '').trim();
  return named || null;
}

function namedReviewer(env, person) {
  const named = reviewerAccount(env);
  if (!named || !person || !person.user) return false;
  return String(person.user.id) === named;
}

export async function onRequestGet({ request, env }) {
  if (isDemo(env)) return demoRefusal();
  try {
    getKV(env);
    const person = await reviewerPerson(env, request);
    if (!person) return fail(401, 'not_reviewer', 'Sign in with a reviewer account to open this list.');
    if (!namedReviewer(env, person)) return fail(403, 'not_the_named_reviewer', 'This page belongs to the one reviewer the owner named.');
    const cases = await reviewerCases(env, person);
    /* A case another reviewer has already decided leaves this list, even if the grant is
       shared. Two people looking at the same output and both calling it is the confusion this
       avoids; if we ever want a second opinion, that is a different feature. */
    const waiting = cases.filter((c) => !c.review || (c.review.reviewer && c.review.reviewer.id === person.user.id));
    return json({
      reviewer: { name: person.name },
      waiting: waiting.length,
      cases: waiting.map(clinicianCaseView),
    });
  } catch (error) {
    return guard(error);
  }
}

export async function onRequestPost({ request, env }) {
  if (isDemo(env)) return demoRefusal();
  if (!sameOrigin(request)) return fail(403, 'bad_origin', 'Cross-origin submissions are not accepted.');
  try {
    getKV(env);
    const person = await reviewerPerson(env, request);
    if (!person) return fail(401, 'not_reviewer', 'Sign in with a reviewer account to review a case.');
    if (!namedReviewer(env, person)) return fail(403, 'not_the_named_reviewer', 'This page belongs to the one reviewer the owner named.');
    const body = await readJson(request, 20000);
    const record = await reviewerCase(env, person, body && body.id);
    if (!record) return fail(404, 'not_found', 'That case is not in your review list.');

    const decision = canonicalDecision(body.decision);
    if (!decision) return fail(400, 'bad_decision', 'Accept the output or reject it.');
    const reason = String(body.reason || '').replace(/\s+/g, ' ').trim().slice(0, 1200);
    // An acceptance may stand without a note. A rejection without a reason is a verdict the
    // clinic cannot act on, so it is refused rather than stored empty.
    if (decision === 'corrections' && !reason) return fail(400, 'reason_required', 'Say what is wrong with the output.');

    const at = new Date().toISOString();
    const updated = {
      ...record,
      status: decision,
      review: {
        decision,
        reason,
        reviewer: { id: person.user.id, name: person.name },
        at,
      },
      review_history: [...(record.review_history || []), ...(record.review ? [record.review] : [])],
      updated_at: at,
    };
    await putCase(env, updated);
    return json({ case: clinicianCaseView(updated) });
  } catch (error) {
    return guard(error);
  }
}
