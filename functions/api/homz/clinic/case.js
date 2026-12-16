import { currentClinician, getCase, getKV, guard, json, publicCase, fail } from '../_lib.mjs';

export async function onRequestGet({ request, env }) {
  try {
    getKV(env);
    const clinician = await currentClinician(env, request);
    if (!clinician) return fail(401, 'signed_out', 'Sign in to read this case.');
    const record = await getCase(env, new URL(request.url).searchParams.get('id'));
    if (!record) return fail(404, 'not_found', 'That case is not in the clinic queue.');
    return json({ case: publicCase(record), clinician });
  } catch (error) {
    return guard(error);
  }
}
