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
  BadInput, currentClinician, getCase, getKV, guard, json, publicCase, putCase, readJson, sameOrigin, sha256Hex, timingSafeEqualHex, fail,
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

const SYSTEM = `You assist a triage record that a clinician reviews. You do not diagnose, you do not speak to the patient, and you answer with one JSON object and nothing else.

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
function casePrompt(record) {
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

async function run(env, messages) {
  const answer = await ask(env, messages, { max_tokens: 1600, temperature: 0.1 });
  const data = extractJson(answer.content);
  if (!data) throw new ModelError('bad_json', 'the answer was not JSON', answer.provider);
  return { data, provider: answer.provider, model: answer.model };
}

export async function onRequestPost({ request, env }) {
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
        { role: 'system', content: SYSTEM },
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
      { role: 'system', content: SYSTEM_RESULTS },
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

    const screened = record.triage && record.triage.level ? record.triage.level : 'routine';
    // An emergency stays an emergency, whatever the model recommends.
    const raised = screened === 'emergency' && shaped.recommendation !== 'emergency';
    const recommendation = raised ? 'emergency' : shaped.recommendation;
    const now = new Date().toISOString();
    const narrowed = {
      ...shaped,
      recommendation,
      // When the screen holds the case at emergency, the model's self-care
      // advice is dropped rather than shown next to "go now".
      otc: raised ? null : shaped.otc,
      prescription: raised ? null : shaped.prescription,
      findings,
      provider,
      model,
      at: now,
    };
    const assessment = { ...record.assessment, stage: 'results', narrowed, at: now };

    // A prescription exists as a draft with a status, so the queue has something
    // to approve and the patient has nothing to read until a clinician does.
    let prescription = record.prescription || null;
    if (recommendation === 'prescription' && shaped.prescription) {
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
        detail: recommendation + ' · ' + shaped.differential.length + ' conditions left' + (shaped.dangerous_left ? ' · something dangerous remains' : ''),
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
  try {
    const clinician = await currentClinician(env, request);
    return json({ configured: modelReady(env), clinician: Boolean(clinician) });
  } catch (error) {
    return guard(error);
  }
}
