// The decisions waiting for the reviewing doctor, on the page they are reviewed from.
//
// These are not patient cases. They are questions about the tool's own clinical behaviour that
// only a clinician can answer, and they used to live in a project register, which meant asking a
// doctor to answer them in a chat thread. The reviewer surface is where a clinical decision belongs:
// the question, the options, one answer, recorded with who gave it and when.
//
// The list itself is stored by the owner (scripts/homz-decisions-seed.mjs) and read here. Nothing in
// this route invents a question, and an answer never overwrites an earlier one: the history stays.
import { resolveClinician, mayReview } from './_access.mjs';
import { clinicalRelease, getKV, guard, json, readJson, sameOrigin, fail } from '../_lib.mjs';

export const DECISIONS_KEY = 'homz_decisions';

const clean = (value, max) => String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max);

export function readDecisions(raw) {
  if (typeof raw !== 'string' || !raw) return [];
  let list;
  try { list = JSON.parse(raw); } catch { return []; }
  if (!Array.isArray(list)) return [];
  return list.filter((row) => row && typeof row.id === 'string' && row.id.length <= 40
    && row.question_en && row.question_ar && Array.isArray(row.options) && row.options.length >= 2);
}

/* Which rows this doctor may see and answer.
 *
 * Two conditions, both required: the row belongs to the doctor's tenant, and the row was raised for
 * this doctor. "Any assigned clinician in any tenant" was a tenant bug; "any clinician in the same
 * tenant" is still a bug when the row is about one patient's case. A row that names neither is
 * answerable by nobody: a seed that forgot to stamp it is closed, not open. */
export function rowsForClinician(rows, clinician) {
  if (!clinician || !clinician.clinicianId || !clinician.tenant) return [];
  return rows.filter((row) => row && row.tenant === clinician.tenant && row.clinician === clinician.clinicianId);
}

/** What the page shows: the question, the options, and what was decided if anything. */
export function decisionView(row) {
  return {
    id: row.id,
    ref: row.ref || '',
    question_en: row.question_en,
    question_ar: row.question_ar,
    options: row.options.map((option) => ({ value: option.value, label_en: option.label_en, label_ar: option.label_ar })),
    decided: row.decision || null,
    history: Array.isArray(row.history) ? row.history : [],
  };
}

export async function onRequestGet({ request, env }) {
  if (!clinicalRelease(env).clinical) return fail(403, 'clinical_release_disabled', 'Clinical decisions are unavailable.');
  return listDecisions(env, request);
}

export async function listDecisions(env, request) {
  try {
    getKV(env);
    const who = await resolveClinician(env, request);
    // One refusal for a stranger and for a signed-in account the grants do not name:
    // which of the two it is belongs to the page that can say it, and a store that
    // cannot be read is neither (it throws, and guard answers for it).
    if (!who.ok || !mayReview(who.person)) return fail(401, 'signed_out', 'Sign in to read the decisions waiting.');
    const clinician = who.person;
    const rows = rowsForClinician(readDecisions(await getKV(env).get(DECISIONS_KEY)), clinician);
    return json({ decisions: rows.map(decisionView), clinician: { name: clinician.name } });
  } catch (error) {
    return guard(error);
  }
}

export async function onRequestPost({ request, env }) {
  if (!clinicalRelease(env).clinical) return fail(403, 'clinical_release_disabled', 'Clinical decisions are unavailable.');
  if (!sameOrigin(request)) return fail(403, 'bad_origin', 'Cross-origin submissions are not accepted.');
  return recordDecision(env, request);
}

export async function recordDecision(env, request) {
  try {
    const kv = getKV(env);
    const who = await resolveClinician(env, request);
    // One refusal for a stranger and for a signed-in account the grants do not name:
    // which of the two it is belongs to the page that can say it, and a store that
    // cannot be read is neither (it throws, and guard answers for it).
    if (!who.ok || !mayReview(who.person)) return fail(401, 'signed_out', 'Sign in to answer a decision.');
    const clinician = who.person;
    const body = await readJson(request, 8000);
    const id = clean(body && body.id, 40);
    const value = clean(body && body.value, 40);
    const note = clean(body && body.note, 800);
    const rows = readDecisions(await kv.get(DECISIONS_KEY));
    /* The same refusal a stranger gets, whether the row does not exist, belongs to another tenant,
       or was raised for another doctor. The answer must not tell the caller which of those it was:
       "that row belongs to someone else" is a fact about a patient's case. */
    const row = rowsForClinician(rows, clinician).find((item) => item.id === id);
    if (!row) return fail(404, 'not_found', 'That decision is not waiting here.');
    const option = row.options.find((item) => item.value === value);
    if (!option) return fail(400, 'bad_choice', 'Choose one of the answers offered.');
    const now = new Date().toISOString();
    const decided = { value, note, by: { id: clinician.clinicianId, name: clinician.name }, at: now };
    const updated = rows.map((item) => item.id === id
      ? { ...item, decision: decided, history: [...(item.history || []), ...(item.decision ? [item.decision] : [])] }
      : item);
    await kv.put(DECISIONS_KEY, JSON.stringify(updated));
    return json({ decision: decisionView(updated.find((item) => item.id === id)) });
  } catch (error) {
    return guard(error);
  }
}
