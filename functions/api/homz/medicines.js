// The medicine check, on its own request.
//
// It used to run inside the create request, which meant a person waited for a
// lookup before seeing a case they had already written. Now the case comes back at
// once with the check marked pending, and the page asks for it here. A wall on this
// request costs a warning line, never the case.
import {
  getCase, json, lookupMedicines, publicCase, putCase, readJson, sameOrigin, sha256Hex, timingSafeEqualHex, fail, guard, isDemo, demoRefusal,
  lateMedicineMerge, scheduleMedicineRetry,
} from './_lib.mjs';

const BUDGET_MS = 8000;

export async function onRequestPost({ request, env, waitUntil }) {
  // A demonstration deployment keeps nothing, so a write path says so before it does
  // anything else: a stale page gets a typed refusal rather than a silent success.
  if (isDemo(env)) return demoRefusal();
  if (!sameOrigin(request)) return fail(403, 'bad_origin', 'Cross-origin submissions are not accepted.');
  try {
    const body = await readJson(request);
    const record = await getCase(env, body.id);
    if (!record || !body.token) return fail(404, 'not_found', 'That case is not here.');
    if (!timingSafeEqualHex(await sha256Hex(String(body.token)), record.token_hash)) {
      return fail(403, 'bad_token', 'That case is not yours.');
    }
    if (record.review) {
      // A clinician has already decided on what they had. New information after
      // that decision is worse than the gap, so the case is returned as it is.
      return json({ case: publicCase(record), skipped: 'reviewed' });
    }
    const meds = record.intake.meds.length
      ? await lookupMedicines(record.intake.meds, { budgetMs: BUDGET_MS })
      : { rows: [], interactions: [], steps: [], timed_out: false };
    const merged = lateMedicineMerge(record, meds, new Date().toISOString());
    if (merged) {
      await putCase(env, merged);
      return json({ case: publicCase(merged), timed_out: false });
    }
    // The check did not finish: the case keeps its unconfirmed state, and one
    // background retry is left behind it.
    const stored = {
      ...record,
      medicines: { ...record.medicines, ...meds, pending: false, timed_out: true, completed_at: new Date().toISOString() },
    };
    await putCase(env, stored);
    await scheduleMedicineRetry(env, record.id, waitUntil);
    return json({ case: publicCase(stored), timed_out: true });
  } catch (error) {
    return guard(error);
  }
}
