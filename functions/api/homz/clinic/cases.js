import { assignedClinician, assignedCases, clinicianView, clinicianCaseView } from './_access.mjs';
import { isDemo, demoRefusal, caseSummary, getKV, guard, json, fail } from '../_lib.mjs';

export async function onRequestGet({ request, env }) {
  if (isDemo(env)) return demoRefusal();
  try {
    getKV(env);
    const clinician = await assignedClinician(env, request);
    if (!clinician) return fail(401, 'signed_out', 'Sign in to read the waiting list.');
    const records = (await assignedCases(env, clinician)).map(clinicianCaseView);
    // Urgent first, then what the screening flagged, then the rest, newest
    // first inside each band. The queue is a queue for a reason.
    const rank = (r) => {
      const triage = r.triage && r.triage.level;
      if (triage === 'emergency') return 3;
      const assessed = r.assessment && r.assessment.severity_class;
      if (triage === 'urgent' || assessed === 'emergency' || assessed === 'urgent') return 2;
      return 1;
    };
    records.sort((a, b) => rank(b) - rank(a) || String(b.created_at || '').localeCompare(String(a.created_at || '')));
    return json({
      clinician: clinicianView(clinician),
      counts: {
        waiting: records.filter((r) => r.status === 'waiting').length,
        approved: records.filter((r) => r.status === 'approved').length,
        corrections: records.filter((r) => r.status === 'corrections').length,
        flagged: records.filter((r) => r.triage && r.triage.level && r.triage.level !== 'routine').length,
        prescriptions: records.filter((r) => r.prescription && r.prescription.status === 'draft').length,
      },
      cases: records.map(caseSummary),
    });
  } catch (error) {
    return guard(error);
  }
}
