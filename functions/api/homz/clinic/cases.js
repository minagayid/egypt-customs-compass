import { assignedClinician, assignedCases, clinicianView, clinicianCaseView } from './_access.mjs';
import { isDemo, caseSummary, getKV, guard, json, fail } from '../_lib.mjs';
import { demoClinicQueue, demoLang } from './demo-queue.mjs';

// The same release layer as the case route: the waiting list is clinical data, and it answered 401
// on its own session check while the layer was off.
const CLINICAL_RELEASE_ENABLED = false;

export async function onRequestGet({ request, env }) {
  // A demonstration deployment keeps no cases, but an empty queue demonstrates nothing: the
  // page is shown the one case the pipeline builds from a fixed fictional sentence, and it says
  // on the page that nothing was stored. See clinic/demo-queue.mjs.
  if (isDemo(env)) return json(demoClinicQueue(new Date().toISOString(), demoLang(request)));
  if (!CLINICAL_RELEASE_ENABLED) return fail(403, 'clinical_release_disabled', 'Clinical case records are unavailable.');
  return readAssignedCases(env, request);
}

/** What the queue does once the release layer allows it. Exported so the gate can be shut in a test. */
export async function readAssignedCases(env, request) {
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
