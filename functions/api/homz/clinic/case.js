import { currentClinician, getCase, getKV, guard, json, publicCase, putCase, fail, isDemo, demoRefusal } from '../_lib.mjs';

// Opening a case is itself the gate for one thing: a prescription draft the model
// prepared for an urgent case is held back until a clinician has actually looked
// at it, and this is where "actually looked" happens. The draft then becomes a
// normal draft with a status, and the review endpoint is still the only thing
// that can approve it.
export async function onRequestGet({ request, env }) {
  // A demonstration deployment keeps nothing, so a write path says so before it does
  // anything else: a stale page gets a typed refusal rather than a silent success.
  if (isDemo(env)) return demoRefusal();
  try {
    getKV(env);
    const clinician = await currentClinician(env, request);
    if (!clinician) return fail(401, 'signed_out', 'Sign in to read this case.');
    const record = await getCase(env, new URL(request.url).searchParams.get('id'));
    if (!record) return fail(404, 'not_found', 'That case is not in the clinic queue.');

    const narrowed = record.assessment && record.assessment.narrowed;
    const proposed = narrowed && narrowed.prescription;
    const now = new Date().toISOString();
    let updated = record;
    if (proposed && !record.prescription && narrowed.withheld) {
      updated = {
        ...record,
        prescription: {
          status: 'draft',
          items: proposed.items,
          basis: proposed.basis,
          prepared_at: narrowed.at || now,
          prepared_by: 'model · ' + (narrowed.provider || '') + ' · ' + (narrowed.model || '') + ' · held until a clinician opened the case',
          reviewed_by: null,
          reviewed_at: null,
          note: '',
          history: [],
        },
        assessment: { ...record.assessment, narrowed: { ...narrowed, withheld: null, released_at: now } },
        updated_at: now,
        provenance: [...(record.provenance || []), {
          step: 'prescription-released',
          source: 'clinician opened the case',
          at: now,
          ok: true,
          detail: 'draft released to the queue after ' + clinician.name + ' opened the case',
        }],
      };
    }
    if (!updated.clinician_opened_at) {
      updated = { ...updated, clinician_opened_at: now, clinician_opened_by: clinician.name };
    }
    if (updated !== record) await putCase(env, updated);
    return json({ case: publicCase(updated), clinician });
  } catch (error) {
    return guard(error);
  }
}
