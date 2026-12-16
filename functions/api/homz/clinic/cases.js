import { caseSummary, currentClinician, getKV, guard, json, listCases, fail } from '../_lib.mjs';

export async function onRequestGet({ request, env }) {
  try {
    getKV(env);
    const clinician = await currentClinician(env, request);
    if (!clinician) return fail(401, 'signed_out', 'Sign in to read the waiting list.');
    const records = await listCases(env);
    return json({
      clinician,
      counts: {
        waiting: records.filter((r) => r.status === 'waiting').length,
        approved: records.filter((r) => r.status === 'approved').length,
        corrections: records.filter((r) => r.status === 'corrections').length,
      },
      cases: records.map(caseSummary),
    });
  } catch (error) {
    return guard(error);
  }
}
