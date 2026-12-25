import { clinicalRelease, getKV, guard, json, fail, isDemo } from '../_lib.mjs';
import { DEMO_CASE_ID, DEMO_REVIEWER, demoClinicCaseView, demoLang } from './demo-queue.mjs';
import { resolveClinician, assignedCase, clinicianView, clinicianCaseView, mayReview } from './_access.mjs';

// Off in source, like the assessment and prescription layers. This route answers 401 on its own
// session check, which meant a single check stood between a stranger and clinical case data; the
// session check stays, and this is the outer one, so it takes both to get in.

export async function onRequestGet({ request, env }) {
  // The demonstration case is answered from the pipeline, not from a store, and only under its
  // own id: any other id is not in this queue, exactly as on a clinic deployment.
  if (isDemo(env)) {
    const id = new URL(request.url).searchParams.get('id');
    if (id !== DEMO_CASE_ID) return fail(404, 'not_found', 'That case is not in your assigned queue.');
    return json({ case: demoClinicCaseView(new Date().toISOString(), demoLang(request)), clinician: { name: DEMO_REVIEWER.name, demo: true }, demo: true });
  }
  if (!clinicalRelease(env).clinical) return fail(403, 'clinical_release_disabled', 'Clinical case records are unavailable.');
  return readAssignedCase(env, request);
}

/**
 * What the route does once the release layer allows it: the session check, then the grant, then the
 * case. Kept exported so the behaviour behind the gate can be tested while the gate is shut, which
 * is the only way to show that closing the gate changed nothing underneath it.
 */
export async function readAssignedCase(env, request) {
  try {
    getKV(env);
    const who = await resolveClinician(env, request);
    // One refusal for a stranger and for a signed-in account the grants do not name:
    // which of the two it is belongs to the page that can say it, and a store that
    // cannot be read is neither (it throws, and guard answers for it).
    if (!who.ok || !mayReview(who.person)) return fail(401, 'signed_out', 'Sign in with an assigned clinic account.');
    const clinician = who.person;
    const record = await assignedCase(env, clinician, new URL(request.url).searchParams.get('id'));
    if (!record) return fail(404, 'not_found', 'That case is not in your assigned queue.');
    // Reading a case never changes it or releases an old draft.
    return json({ case: clinicianCaseView(record), clinician: clinicianView(clinician) });
  } catch (error) { return guard(error); }
}
