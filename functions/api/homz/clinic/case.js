import { getKV, guard, json, fail, isDemo, demoRefusal } from '../_lib.mjs';
import { assignedClinician, assignedCase, clinicianView, clinicianCaseView } from './_access.mjs';

export async function onRequestGet({ request, env }) {
  if (isDemo(env)) return demoRefusal();
  try {
    getKV(env);
    const clinician = await assignedClinician(env, request);
    if (!clinician) return fail(401, 'signed_out', 'Sign in with an assigned clinic account.');
    const record = await assignedCase(env, clinician, new URL(request.url).searchParams.get('id'));
    if (!record) return fail(404, 'not_found', 'That case is not in your assigned queue.');
    // Reading a case never changes it or releases an old draft.
    return json({ case: clinicianCaseView(record), clinician: clinicianView(clinician) });
  } catch (error) { return guard(error); }
}
