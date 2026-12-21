// The clinical layer: what this presentation could be, and what would rule the
// dangerous possibilities out.
//
// Two calls, both drafted for a clinician and never presented as a diagnosis.
// The first reads the case and produces a severity class, a differential wide
// enough to be useful and the tests that would exclude the dangerous entries.
// The second takes the results back and narrows the differential to two or three,
// then decides between self-care and a prescription draft for the queue.
//
// Three rules hold this together:
//   - The model may raise the urgency the fixed screen set. It may never lower
//     it. A model that talks a red-flag presentation down is the failure mode
//     this whole page exists to prevent.
//   - Nothing reaches the patient as an answer. The differential is "what a
//     clinician will consider"; the prescription is a draft with a status.
//   - A partial answer is thrown away. If the shape is not the shape we asked
//     for, the case keeps the fields it had and the page says the check failed.
import {
  BadInput, currentClinician, getCase, getKV, guard, json, publicCase, putCase, readJson, sameOrigin, sha256Hex, timingSafeEqualHex, fail, isDemo, demoRefusal,
} from './_lib.mjs';
import { screen } from './redflags.mjs';
import { ask, extractJson, failureBody, modelReady, ModelError } from './model.mjs';

const LEVELS = ['emergency', 'urgent', 'routine'];
const KIND = ['imaging', 'lab', 'exam'];
const RANK = { routine: 0, urgent: 1, emergency: 2 };

/**
 * The higher of two urgency levels. The fixed screen is the floor: a model may
 * say a case is worse than the patterns suggest, and may never say it is better,
 * because the one failure that kills somebody is a red-flag presentation being
 * talked down to "wait for your appointment".
 */
export function floorLevel(screened, model) {
  const a = LEVELS.includes(screened) ? screened : 'routine';
  const b = LEVELS.includes(model) ? model : 'routine';
  return RANK[a] >= RANK[b] ? a : b;
}

/**
 * The decision stage's floor. An emergency stays an emergency; an urgent case
 * never ends in self-care; a differential that still lists something dangerous
 * cannot be reported as having nothing dangerous left.
 */
export function decideRecommendation(screened, shaped) {
  const stillDangerous = Boolean(shaped && shaped.dangerous_left)
    || Boolean(shaped && (shaped.differential || []).some((row) => row && row.dangerous));
  let recommendation = shaped && shaped.recommendation;
  if (screened === 'emergency') recommendation = 'emergency';
  else if (recommendation === 'otc' && (screened === 'urgent' || stillDangerous)) recommendation = 'prescription';
  return { recommendation, stillDangerous, raised: recommendation !== (shaped && shaped.recommendation) };
}

/**
 * When the model's prescription may become a draft in the queue. Main's decision,
 * and a clinical one rather than a technical one: a normal ECG and a negative
 * troponin do not buy a nitrate for exertional chest pain, so a case the screen
 * called urgent can reach a prescription only after a clinician has opened it.
 * Until then the draft is kept on the assessment, where the clinician sees it,
 * and nowhere else.
 */
/**
 * Whether a medicine may be named at all, to anyone. Main's rule after the QA
 * finding: no drug name and no dose in any recommendation unless allergies and
 * current medicines are both known and a clinician has opened the case. It is
 * the same gate for the self-care line and for the prescription draft, because a
 * dose is a dose whether it is printed under "usually safe" or under "draft".
 */
export function drugDetailsAllowed(record) {
  const allergies = String((record && record.intake && record.intake.allergies) || '').trim();
  const meds = record && record.intake && Array.isArray(record.intake.meds) ? record.intake.meds.filter(Boolean) : [];
  const opened = Boolean(record && record.clinician_opened_at);
  const missing = [];
  if (!allergies) missing.push('allergies');
  if (!meds.length) missing.push('medicines');
  if (!opened) missing.push('clinician');
  return { allowed: missing.length === 0, missing };
}

export function withholdPrescription(screened, stillDangerous, clinicianOpened) {
  if (clinicianOpened) return false;
  return screened === 'urgent' || screened === 'emergency' || Boolean(stillDangerous);
}

const clean = (value, max) => String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max);

async function loadAuthorised(env, request, body) {
  const clinician = await currentClinician(env, request);
  if (body && body.id) {
    const record = await getCase(env, body.id);
    if (!record) return null;
    if (body.token && record.token_hash && timingSafeEqualHex(await sha256Hex(String(body.token)), record.token_hash)) return record;
    if (clinician) return record;
    return null;
  }
  return null;
}

export const SYSTEM = `You assist a triage record that a clinician reviews. You do not diagnose, you do not speak to the patient, and you answer with one JSON object and nothing else.

Rules:
- The differential lists 8 to 14 possible conditions, including the dangerous ones even when they are less likely. Mark dangerous true for anything that can kill or disable someone if it is missed.
- Every "why" is one short sentence saying what in this presentation points to that condition.
- The tests are the ones that would EXCLUDE the dangerous entries, not confirm a favourite. Name which conditions each test excludes. Prefer tests that are cheap, available and would change what happens next.
- severity_class is emergency if this could be life-threatening now, urgent if it needs care today, routine otherwise. Be conservative: when unsure, go up.
- Write every human-readable string in the language of the patient's words (Arabic or English).
- If the text is not a health complaint, return an empty differential and severity_class routine.

Shape:
{"severity_class":"emergency|urgent|routine","summary":"one sentence","differential":[{"condition":"...","why":"...","dangerous":true}],"tests":[{"test":"...","kind":"imaging|lab|exam","excludes":["..."],"why":"..."}]}`;

const SYSTEM_RESULTS = `You narrow a differential with new results and decide the next step for a clinician to approve. Answer with one JSON object and nothing else.

Rules:
- Keep only the two or three conditions the results still support, and say what in the results keeps each one.
- dangerous_left is true if any remaining condition can kill or disable someone if missed.
- recommendation is "emergency" when something dangerous remains and needs care now, "prescription" when treatment is needed and a clinician must approve it, "otc" only when nothing dangerous remains and the usual over-the-counter option is safe for this person.
- The prescription is a draft. Give drug, dose, route, frequency and duration. Never include a controlled or prescription-only medicine as an over-the-counter recommendation.
- Write every human-readable string in the language of the patient's words.

Shape:
{"differential":[{"condition":"...","why":"...","dangerous":true}],"dangerous_left":false,"recommendation":"otc|prescription|emergency","otc":{"name":"...","dose":"...","why":"...","safety":["..."]},"prescription":{"items":[{"drug":"...","dose":"...","route":"...","frequency":"...","duration":"...","notes":"..."}],"basis":"..."},"note_for_clinician":"..."}`;

export function shapeInitial(data) {
  if (!data || typeof data !== 'object') return null;
  const severity = LEVELS.includes(data.severity_class) ? data.severity_class : null;
  const differential = (Array.isArray(data.differential) ? data.differential : [])
    .map((row) => ({
      condition: clean(row && row.condition, 120),
      why: clean(row && row.why, 200),
      dangerous: Boolean(row && row.dangerous),
    }))
    .filter((row) => row.condition)
    .slice(0, 14);
  const tests = (Array.isArray(data.tests) ? data.tests : [])
    .map((row) => ({
      test: clean(row && row.test, 120),
      kind: KIND.includes(row && row.kind) ? row.kind : 'exam',
      excludes: (Array.isArray(row && row.excludes) ? row.excludes : []).map((x) => clean(x, 120)).filter(Boolean).slice(0, 8),
      why: clean(row && row.why, 200),
    }))
    .filter((row) => row.test)
    .slice(0, 10);
  if (!severity) return null;
  return { severity_class: severity, summary: clean(data.summary, 300), differential, tests };
}

export function shapeResults(data) {
  if (!data || typeof data !== 'object') return null;
  const recommendation = ['otc', 'prescription', 'emergency'].includes(data.recommendation) ? data.recommendation : null;
  if (!recommendation) return null;
  const differential = (Array.isArray(data.differential) ? data.differential : [])
    .map((row) => ({ condition: clean(row && row.condition, 120), why: clean(row && row.why, 220), dangerous: Boolean(row && row.dangerous) }))
    .filter((row) => row.condition)
    .slice(0, 4);
  const otc = data.otc && recommendation === 'otc' ? {
    name: clean(data.otc.name, 120),
    dose: clean(data.otc.dose, 160),
    why: clean(data.otc.why, 240),
    safety: (Array.isArray(data.otc.safety) ? data.otc.safety : []).map((s) => clean(s, 160)).filter(Boolean).slice(0, 5),
  } : null;
  const items = data.prescription && Array.isArray(data.prescription.items) ? data.prescription.items : [];
  const prescription = recommendation === 'prescription' ? {
    items: items.map((row) => ({
      drug: clean(row && row.drug, 120),
      dose: clean(row && row.dose, 80),
      route: clean(row && row.route, 40),
      frequency: clean(row && row.frequency, 60),
      duration: clean(row && row.duration, 60),
      notes: clean(row && row.notes, 200),
    })).filter((row) => row.drug && row.dose).slice(0, 6),
    basis: clean(data.prescription && data.prescription.basis, 400),
  } : null;
  if (recommendation === 'prescription' && (!prescription || !prescription.items.length)) return null;
  if (recommendation === 'otc' && (!otc || !otc.name)) return null;
  return {
    differential,
    dangerous_left: Boolean(data.dangerous_left),
    recommendation,
    otc,
    prescription,
    note_for_clinician: clean(data.note_for_clinician, 600),
  };
}

// The case, as the model sees it: the person's own words first, then the fields
// that were read out of them, then what the page already computed.
export function casePrompt(record) {
  const intake = record.intake || {};
  return JSON.stringify({
    words: intake.story || intake.main || '',
    age_band: intake.age || '',
    sex: intake.sex || '',
    duration: intake.duration || '',
    severity_0_to_10: intake.severity,
    symptoms: intake.symptoms || [],
    medicines: intake.meds || [],
    allergies: intake.allergies || '',
    long_term_conditions: intake.history || '',
    labs: ((record.labs && record.labs.rows) || []).map((r) => ({ name: r.name, value: r.value, unit: r.unit, reading: r.flag })),
    red_flag_screen: record.triage ? { level: record.triage.level, patterns: (record.triage.matches || []).map((m) => m.id) } : null,
  }, null, 0);
}

// The patient's language is a fact about the input, so it is stated in the
// instruction instead of being inferred. The first deployed run answered an
// Arabic case in English, which is a correct differential nobody can read.
export function languageRule(story) {
  const arabic = /[\u0600-\u06ff]/.test(String(story || ''));
  return arabic
    ? 'The patient wrote in Arabic. Write every human-readable string in your answer in Arabic script, including condition names and the summary.'
    : 'The patient wrote in English. Write every human-readable string in your answer in English.';
}

export async function run(env, messages) {
  const answer = await ask(env, messages, { max_tokens: 1600, temperature: 0.1 });
  const data = extractJson(answer.content);
  if (!data) throw new ModelError('bad_json', 'the answer was not JSON', answer.provider);
  return { data, provider: answer.provider, model: answer.model };
}

export async function onRequestPost({ request, env }) {
  // A demonstration deployment keeps nothing, so a write path says so before it does
  // anything else: a stale page gets a typed refusal rather than a silent success.
  if (isDemo(env)) return demoRefusal();
  if (!sameOrigin(request)) return fail(403, 'bad_origin', 'Cross-origin submissions are not accepted.');
  try {
    getKV(env);
    const body = await readJson(request, 40000);
    const record = await loadAuthorised(env, request, body);
    if (!record) return fail(404, 'not_found', 'No case matches that request.');
    if (!modelReady(env)) {
      const failure = failureBody(new ModelError('unconfigured', 'no key', null));
      return json(failure.body, failure.status);
    }

    const stage = body.stage === 'results' ? 'results' : 'initial';

    if (stage === 'initial') {
      // One run per revision unless asked again: the free allowance is shared
      // and a page that re-runs on every reload would spend it on nothing.
      if (record.assessment && record.assessment.stage === 'initial' && record.assessment.revision === record.revision && !body.force) {
        return json({ assessment: record.assessment, cached: true });
      }
      const { data, provider, model } = await run(env, [
        { role: 'system', content: SYSTEM + '\n\n' + languageRule(record.intake && (record.intake.story || record.intake.main)) },
        { role: 'user', content: 'The case:\n' + casePrompt(record) },
      ]);
      const shaped = shapeInitial(data);
      if (!shaped) throw new ModelError('bad_json', 'the answer did not carry the fields asked for', provider);

      // The screen is the floor. A model that disagrees downward is overruled,
      // and the record says so rather than hiding it.
      const screened = record.triage && record.triage.level ? record.triage.level : 'routine';
      const floor = floorLevel(screened, shaped.severity_class);
      const overruled = floor !== shaped.severity_class;
      const now = new Date().toISOString();
      const assessment = {
        ...shaped,
        severity_class: floor,
        // The one level the page acts on, stored rather than recomputed in two
        // places: the higher of the pattern screen and this reading.
        effective_level: floor,
        model_said: overruled ? shaped.severity_class : null,
        stage: 'initial',
        revision: record.revision || 1,
        provider,
        model,
        at: now,
      };
      const updated = {
        ...record,
        assessment,
        updated_at: now,
        provenance: [...(record.provenance || []), {
          step: 'clinical-check',
          source: provider + ' · ' + model,
          at: now,
          ok: true,
          detail: floor + ' · ' + assessment.differential.length + ' conditions · ' + assessment.tests.length + ' tests' + (overruled ? ' · model answer raised to the screened level' : ''),
        }],
      };
      await putCase(env, updated);
      return json({ assessment, case: publicCase(updated) });
    }

    // Second call: the results came back, so narrow and decide the next step.
    if (!record.assessment || record.assessment.stage !== 'initial') {
      return fail(409, 'no_assessment', 'Run the first clinical check before sending results back.');
    }
    const findings = (Array.isArray(body.findings) ? body.findings : [])
      .map((row) => ({ test: clean(row && row.test, 120), result: clean(row && row.result, 300) }))
      .filter((row) => row.test && row.result)
      .slice(0, 12);
    if (!findings.length) return fail(400, 'no_findings', 'Add at least one result before narrowing.');

    const { data, provider, model } = await run(env, [
      { role: 'system', content: SYSTEM_RESULTS + '\n\n' + languageRule(record.intake && (record.intake.story || record.intake.main)) },
      {
        role: 'user',
        content: 'The case:\n' + casePrompt(record)
          + '\n\nThe differential so far:\n' + JSON.stringify(record.assessment.differential)
          + '\n\nThe tests that were asked for:\n' + JSON.stringify(record.assessment.tests)
          + '\n\nThe results that came back:\n' + JSON.stringify(findings),
      },
    ]);
    const shaped = shapeResults(data);
    if (!shaped) throw new ModelError('bad_json', 'the answer did not carry the fields asked for', provider);

    // The decision uses the same level the page shows. When the clinical check
    // raised a routine screen to urgent, the raise belongs to this call too,
    // otherwise the page says "needs care today" in one line and hands out
    // self-care advice in the next.
    const screened = floorLevel(
      record.triage && record.triage.level ? record.triage.level : 'routine',
      record.assessment && record.assessment.severity_class,
    );
    // The same floor as the first call, applied to the decision: an emergency
    // stays an emergency, an urgent case never ends in self-care, and a
    // differential that still lists something dangerous cannot report that
    // nothing dangerous is left.
    const { recommendation, stillDangerous, raised } = decideRecommendation(screened, shaped);
    const now = new Date().toISOString();
    // A prescription exists as a draft with a status, so the queue has something
    // to approve and the patient has nothing to read until a clinician does. For
    // an urgent case the draft is held back until a clinician opens the case.
    const drugGate = drugDetailsAllowed(record);
    let prescription = record.prescription || null;
    let withheld = null;
    if (recommendation === 'prescription') {
      if (!drugGate.allowed) {
        withheld = 'needs_' + drugGate.missing.join('_');
      } else if (!shaped.prescription) {
        // The floor raised the decision to a prescription the model did not
        // write. Nothing is invented here: a clinician prepares it.
        withheld = 'needs_clinician_to_prepare';
      } else if (withholdPrescription(screened, stillDangerous, Boolean(record.clinician_opened_at))) {
        withheld = 'urgent_requires_clinician_review';
      } else {
        prescription = {
          status: 'draft',
          items: shaped.prescription.items,
          basis: shaped.prescription.basis,
          prepared_at: now,
          prepared_by: 'model · ' + provider + ' · ' + model,
          reviewed_by: null,
          reviewed_at: null,
          note: '',
          history: record.prescription && record.prescription.history ? record.prescription.history : [],
        };
      }
    }

    const narrowed = {
      ...shaped,
      recommendation,
      withheld,
      // When the screen or a dangerous entry overrules the model's self-care
      // advice, the advice is dropped rather than shown next to it.
      // No drug name or dose to the person unless allergies, medicines and a
      // clinician are all in place. What is left is advice without a product.
      otc: recommendation === 'otc' && drugGate.allowed ? shaped.otc : null,
      otc_withheld: recommendation === 'otc' && !drugGate.allowed ? drugGate.missing : null,
      prescription: recommendation === 'prescription' ? shaped.prescription : null,
      findings,
      provider,
      model,
      at: now,
    };
    const assessment = {
      ...record.assessment,
      stage: 'results',
      narrowed,
      at: now,
      effective_level: floorLevel(screened, narrowed.recommendation === 'emergency' ? 'emergency' : record.assessment.severity_class),
    };


    const updated = {
      ...record,
      assessment,
      prescription,
      updated_at: now,
      provenance: [...(record.provenance || []), {
        step: 'clinical-narrowing',
        source: provider + ' · ' + model,
        at: now,
        ok: true,
        detail: recommendation + ' · ' + shaped.differential.length + ' conditions left'
        + (stillDangerous ? ' · something dangerous remains' : '')
        + (withheld ? ' · prescription held until a clinician opens the case' : ''),
      }],
    };
    await putCase(env, updated);
    return json({ assessment, prescription, case: publicCase(updated) });
  } catch (error) {
    if (error instanceof ModelError) {
      const failure = failureBody(error);
      return json(failure.body, failure.status);
    }
    if (error instanceof BadInput) return fail(400, 'bad_input', error.message);
    return guard(error);
  }
}

// The page asks whether a check can run before offering it, so a deployment with
// no key says so once instead of failing after the person has waited.
export async function onRequestGet({ request, env }) {
  if (isDemo(env)) return demoRefusal();
  try {
    const clinician = await currentClinician(env, request);
    return json({ configured: modelReady(env), clinician: Boolean(clinician) });
  } catch (error) {
    return guard(error);
  }
}
