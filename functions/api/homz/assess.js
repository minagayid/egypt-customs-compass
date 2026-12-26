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
  clinicalRelease, BadInput, currentClinician, getCase, getKV, guard, json, publicCase, putCase, readJson, sameOrigin, sha256Hex, timingSafeEqualHex, fail, isDemo, demoRefusal,
} from './_lib.mjs';
import { resolveClinician, mayReview, assignedCase } from './clinic/_access.mjs';
import { otcStatus } from './otc-eg.mjs';
import { echoMatches, readingNamesComplaint } from '../../../lib/homz/echo.mjs';
import { namesSymptom } from '../../../lib/homz/symptoms.mjs';
import { bodyConsistent } from '../../../lib/homz/body.mjs';
import { screen } from './redflags.mjs';
import { askJson, failureBody, modelReady, ModelError } from './model.mjs';

// Clinical release is off in source, not in configuration. The middleware gate already refuses these
// routes on an isolated deployment, and the demo handlers refuse before this file runs; this is the
// third layer, and it is here so that a later change to either gate cannot open a route that reads a
// case or calls a model. Turning it on is a code change with a review, not an environment variable
// somebody can set.

const LEVELS = ['emergency', 'urgent', 'routine'];

/* The model is asked for routine|urgent|emergency and sometimes answers in the language of the
   case instead: «روتيني», «عاجل», «طارئ». That killed the whole reading - shapeInitial returned
   null, the route reported bad_json, and the visitor got "the reading did not finish" for an
   answer that was complete except for the word. Mapping the model's own word onto the level it
   names is not inventing a level; anything that is not one of these stays unknown and the reading
   is refused as before. */
const LEVEL_WORDS = {
  routine: ['routine', 'normal', 'low', 'روتيني', 'روتينيه', 'عادي', 'عادية', 'مفيش نمط إنذار'],
  urgent: ['urgent', 'needs care today', 'عاجل', 'عاجلة', 'محتاج رعاية النهاردة', 'محتاجة رعاية النهاردة'],
  emergency: ['emergency', 'طارئ', 'طارئة'],
};
function normaliseLevel(value) {
  const raw = String(value == null ? '' : value).trim().toLowerCase();
  if (!raw) return null;
  if (LEVELS.includes(raw)) return raw;
  for (const [level, words] of Object.entries(LEVEL_WORDS)) {
    if (words.some((word) => raw === word || raw.startsWith(word))) return level;
  }
  return null;
}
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

/**
 * Whether a medicine the model named may be shown to the person.
 *
 * Mina's rule: a medicine comes out only when it is over the counter and that is verifiable. The list
 * in lib/homz/otc-eg.mjs is the whole of the permission, and an empty list means nothing comes out.
 * When the medicine cannot be verified the whole self-care block is dropped rather than printed with
 * a warning under it, and the case goes to a reviewing doctor with the reason kept in words.
 */
export function applyOtcGate(recommendation, otc, known = {}) {
  if (recommendation !== 'otc') return { recommendation, otc, withheld: null, verified: null, questions: [] };
  const name = otc && otc.name ? otc.name : '';
  const status = otcStatus(name);
  if (status.status !== 'otc') {
    // Not verified: withheld, and the case is a review case. Unchanged by the rule below.
    return { recommendation: 'prescription', otc: null, withheld: 'otc_not_verified', verified: null, questions: [] };
  }
  // Verified over the counter: no clinician in the loop. A doctor gate on a paracetamol would make
  // "over the counter comes out straight away" mean nothing.
  //
  // What is still missing is not a permission, it is knowledge the person has and the tool does
  // not: their allergies and what they already take. Those two are asked for, not queued for
  // review - asking the person is the right gate for an over-the-counter medicine, and a queue is
  // not.
  const questions = [];
  if (!known.allergies) questions.push('allergies');
  if (!known.medicines) questions.push('medicines');
  if (questions.length) return { recommendation, otc: null, withheld: 'needs_answers', verified: status.entry, questions };
  return { recommendation, otc, withheld: null, verified: status.entry, questions: [] };
}

/**
 * What the clinician reads instead of the model's note when a medicine is withheld.
 *
 * The model's note can name the medicine and the dose it suggested, and on an Arabic case it can
 * still arrive in English. The note is therefore written here, in the case's language, and says
 * only what happened: a medicine was suggested, it could not be verified as over the counter, and
 * nothing was written. No name, no dose.
 */
export function otcAnswersNote(arabic) {
  return arabic
    ? 'النموذج اقترح دوا يتصرف من غير روشتة، والأداة مش بتقدر تعرف حساسيتك ولا الأدوية اللي بتاخدها. السؤالين دول هما اللي ناقصين قبل ما الدوا يظهر، ومش محتاج مراجعة دكتور.'
    : 'The model suggested a medicine sold without a prescription. What is missing before it can be shown is what the tool cannot know: the person\'s allergies and the medicines they take now. Two answers, not a review.';
}

export function otcWithheldNote(arabic) {
  return arabic
    ? 'النموذج اقترح دوا يتصرف من غير روشتة، والأداة مش قادرة تتأكد إنه فعلاً من غير روشتة، فاتشال من غير ما يتكتب اسمه ولا جرعته. الحالة محتاجة مراجعة دكتور.'
    : 'The model suggested a medicine to take without a prescription, and this tool cannot verify that it is sold over the counter, so it was withheld and neither its name nor a dose was written. A clinician needs to review this case.';
}

/* A control token from the base model's own training leaked into its answers on 26 December:
   "assistant_REFLECTION_REMOVED_" appeared inside the JSON, and wherever it lands in a field it
   would be printed - in a summary, a condition name, a test name or the echo - as a fragment of the
   model's plumbing in the middle of a medical answer. Stripping it in the parse path is not enough,
   because a clean parse can still carry it inside a string. It comes out here, at the last point
   every displayed string passes through. */
const CONTROL_TOKENS = /_?assistant_REFLECTION_REMOVED_?|<\|?[a-z_]+\|?>|\[\[?INST\]?\]/gi;
const clean = (value, max) => String(value == null ? '' : value)
  .replace(CONTROL_TOKENS, ' ')
  .replace(/\s+/g, ' ')
  .trim()
  .slice(0, max);

/**
 * Which case this request may read, and nothing else.
 *
 * The order matters. A signed-in clinician who is assigned to the case reads it through the grant,
 * and a clinician the grant list does not recognise gets no case at all: there is no path from
 * "signed in" to "any case", which is what the old version of this function did by reading the
 * record first and asking questions afterwards. The legacy patient-token path is kept for the day
 * owner-bound auth replaces it, and it is unreachable unless the deployment declares clinical release.
 */
export async function loadAuthorised(env, request, body) {
  if (!body || !body.id) return null;
  /* The clinician path asks the one resolver, and only an answer of "nobody" falls through to the
     token below. A store that cannot be read throws out of the resolver, so the route answers a
     server-side refusal instead of judging the request by its token: falling through on a failure
     would be a fail-open on the route that decides whether a patient's case is read, and an outage
     would quietly turn every request into a token check. */
  const who = await resolveClinician(env, request);
  if (who.ok && mayReview(who.person)) return assignedCase(env, who.person, body.id);
  // The legacy patient-token path is not enabled for clinical release.
  if (!body.token) return null;
  const record = await getCase(env, body.id);
  if (record && record.token_hash && timingSafeEqualHex(await sha256Hex(String(body.token)), record.token_hash)) return record;
  return null;
}

export const SYSTEM = `You assist a triage record a clinician reviews. You do not diagnose or speak to the patient. Answer with one JSON object and nothing else.

Rules:
- differential: 6 to 10 conditions, including dangerous ones even when less likely. dangerous true for anything that can kill or disable if missed.
- Order: any immediately life-threatening cause that applies goes in the first three, whatever its likelihood. A short list must not push a heart attack below the fold.
- Each "why" is one short sentence of 12 words or fewer.
- tests: 3 to 5 that would EXCLUDE the dangerous entries, and they must include whatever rules out each life-threatening cause in the first three.
- severity_class: emergency if life-threatening now, urgent if care today, routine otherwise. When unsure, go up.
- Every human-readable string in the patient's language (Arabic or English).
- Not a health complaint: empty differential, severity_class routine.

Shape:
{"echo":"REQUIRED FIRST: the person's complaint back in their own words, same language, no new words","severity_class":"emergency|urgent|routine","summary":"one sentence","differential":[{"condition":"...","why":"...","dangerous":true}],"tests":[{"test":"...","kind":"imaging|lab|exam","excludes":["..."],"why":"..."}]}`;

const SYSTEM_RESULTS = `You narrow a differential with new results and decide the next step for a clinician to approve. Answer with one JSON object and nothing else.

Rules:
- Keep only the two or three conditions the results still support, and say what in the results keeps each one.
- dangerous_left is true if any remaining condition can kill or disable someone if missed.
- recommendation is "emergency" when something dangerous remains and needs care now, "prescription" when treatment is needed and a clinician must approve it, "otc" only when nothing dangerous remains and the usual over-the-counter option is safe for this person.
- The prescription is a draft. Give drug, dose, route, frequency and duration. Never include a controlled or prescription-only medicine as an over-the-counter recommendation.
- Write every human-readable string in the language of the patient's words.
- Start the object with "echo": the patient's complaint said back in their own words, in their language, using only words they used. The echo is checked against what they wrote; an echo that brings in a word they did not say is a misreading, and the whole answer is refused. If you cannot repeat it in their words, return {"echo":""} and nothing else.

Shape:
{"echo":"REQUIRED FIRST: the person's complaint back in their own words, same language, no new words","differential":[{"condition":"...","why":"...","dangerous":true}],"dangerous_left":false,"recommendation":"otc|prescription|emergency","otc":{"name":"...","dose":"...","why":"...","safety":["..."]},"prescription":{"items":[{"drug":"...","dose":"...","route":"...","frequency":"...","duration":"...","notes":"..."}],"basis":"..."},"note_for_clinician":"..."}`;

export function shapeInitial(data) {
  if (!data || typeof data !== 'object') return null;
  const severity = normaliseLevel(data.severity_class);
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
  /* The echo belongs here. It was missing, and the guard reads shaped.echo - so the guard saw an
     empty echo on every initial reading, on both the clinic path and the demonstration, in both
     languages, and refused the answer every time. The retry for a missing echo went through this
     same function and came back missing again, so it could never succeed either. That is what the
     served page showed on 26 December: the model answered, the guard withheld it, twice, and the
     visitor got the warning-pattern floor and nothing else. The model's echo is what the guard is
     for; a shaper that drops it makes the guard refuse everything, which reads as the guard being
     strict and is really the field being thrown away. */
  return { echo: clean(data.echo, 300), severity_class: severity, summary: clean(data.summary, 300), differential: orderDifferential(differential), tests };
}

/**
 * The order carries safety, not just readability. The differential is short now,
 * so anything the model marked dangerous is moved to the front, keeping the
 * model's own order inside each group. A prompt asks for this; this is the part
 * that makes it true whatever the model answers, because a heart attack sitting
 * seventh in a list of six is the failure the short list would otherwise invite.
 */
export function orderDifferential(rows) {
  return [...(rows || [])].sort((a, b) => Number(Boolean(b && b.dangerous)) - Number(Boolean(a && a.dangerous)));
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
    echo: clean(data.echo, 300),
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
  // Answering in the language is not the same as answering in the words that language uses at a
  // kitchen table. Mina asked for the second: the model writes so a patient understands it, and
  // does not translate a textbook term and leave it there. A condition name that only exists in
  // English is said plainly in the patient's language first, and the term, if it is needed at all,
  // comes after it.
  return arabic
    ? 'The patient wrote in Arabic, and usually in Egyptian Arabic. Write every human-readable string in your answer in Arabic script, including condition names and the summary. '
      + 'Write it the way a patient talks, not the way a textbook is written: short sentences, everyday words, and no English or Latin medical terms standing in for the Arabic. '
      + 'If a condition has no everyday Arabic name, describe it in plain Arabic first and only then give the medical term in Arabic script.'
    : 'The patient wrote in English. Write every human-readable string in your answer in English. '
      + 'Write it the way a patient talks: short sentences, everyday words, and no medical jargon standing in for the plain meaning. '
      + 'If a condition needs its medical name, say what it means in plain English first.';
}


/* ---------------------------------------------------------------------------
   The three cheap paths. Each one exists to spend the shared free allowance
   only on the cases that need it:

   1. The floor answers an emergency itself. A red-flag presentation is an
      emergency because the patterns say so; asking a model to agree costs an
      allowance and cannot change the level, so it is not asked.
   2. An identical presentation is answered from a 30-day cache keyed by a
      fingerprint of the clinical facts, not by case id, so two people who
      describe the same thing share one call.
   3. A spent or throttled allowance defers the reading instead of discarding
      the case. The case keeps the floor level, says the reading is queued, and
      the next attempt fills it in. Nothing is ever lowered while waiting.

   All three are additive. The floor still sets the level in every one of them.
   --------------------------------------------------------------------------- */

export const CACHE_TTL_SECONDS = 30 * 24 * 60 * 60;
const QUEUE_TTL_SECONDS = 7 * 24 * 60 * 60;

/** A fingerprint of the clinical facts, so the same presentation is one call. */
export async function caseFingerprint(record) {
  const intake = (record && record.intake) || {};
  const norm = (v) => String(v == null ? '' : v).toLowerCase()
    .replace(/[\s\u200e\u200f]+/g, ' ')
    .replace(/[.,;:!?،؛؟]+/g, '')
    .trim();
  const parts = [
    norm(intake.story || intake.main),
    norm(intake.age),
    norm(intake.duration),
    norm(intake.severity),
    norm(intake.sex),
    (Array.isArray(intake.symptoms) ? intake.symptoms : []).map(norm).sort().join('|'),
  ];
  return sha256Hex('homz-initial|' + parts.join('¦'));
}

function isArabic(record) {
  return /[\u0600-\u06ff]/.test(String((record && record.intake && (record.intake.story || record.intake.main)) || ''));
}

/**
 * The floor's own emergency reading: no model, no allowance, no waiting. The
 * differential lists the patterns that matched and nothing else, because
 * nothing else was read.
 */
export function deterministicEmergency(record) {
  const triage = (record && record.triage) || {};
  const matches = (Array.isArray(triage.matches) ? triage.matches : []).slice(0, 14);
  const arabic = isArabic(record);
  const now = new Date().toISOString();
  const differential = matches.map((m) => ({
    condition: clean(arabic ? m.ar : m.en, 120) || clean(m.id, 120),
    why: clean(arabic ? m.ar : m.en, 200),
    dangerous: true,
  })).filter((row) => row.condition);
  return {
    severity_class: 'emergency',
    effective_level: 'emergency',
    status: 'floor',
    summary: arabic
      ? 'الوصف يطابق علامة خطر تحتاج رعاية فورية. هذا ليس تشخيصاً ولا قراءة من نموذج: القائمة الثابتة للعلامات الحمراء هي التي حددت هذا المستوى.'
      : 'This presentation matches a red flag that needs care now. This is not a diagnosis and not a model reading: the fixed red-flag screen set this level.',
    differential,
    tests: [],
    note_for_clinician: arabic
      ? 'لم يُستدعَ النموذج: المستوى أدنى حد ثابت من القائمة، ولا يمكن أن يخفضه أي نموذج.'
      : 'The model was not called: the level is the fixed screen floor, and no model may lower it.',
    provider: 'floor',
    model: 'pattern-screen',
    stage: 'initial',
    revision: record.revision || 1,
    at: now,
  };
}

/**
 * A reading whose echo does not say what the person said is not shown.
 *
 * The fixed warning-pattern screen still stands, because it read the words directly and does not
 * depend on the model. Everything the model built on the wrong reading is dropped: no summary, no
 * differential, no self-care, no prescription. The case keeps the floor's level and says on the
 * page that the reading was refused.
 */
/* The reading as one piece of text, for the body-part check: what it says, what it suspects, why,
   and what it wants tested. The echo is left out on purpose - the echo is the model repeating the
   person's words, and repeating them correctly is exactly what the wrong reading did. */
export function readingText(shaped) {
  if (!shaped) return '';
  const diff = (shaped.differential || []).map((row) => `${row.condition || ''} ${row.why || ''}`);
  const tests = (shaped.tests || []).map((row) => `${row.test || ''} ${row.why || ''} ${(row.excludes || []).join(' ')}`);
  return [shaped.summary || '', ...diff, ...tests].join(' | ');
}

/**
 * The reading is about a different part of the body from the one the person wrote about.
 *
 * This is the refusal for a confident wrong answer: the echo matched, the level was plausible, and
 * the differential was about the abdomen when the person said their throat. A page that shows that
 * sends somebody to the wrong place, which is worse than a page that shows nothing.
 */
export function bodyRefusal(record, shaped, screened, why, origin = {}) {
  const arabic = isArabic(record);
  return {
    severity_class: screened,
    effective_level: screened,
    status: 'body_mismatch',
    echo: (shaped && shaped.echo) || '',
    echo_missing: [],
    summary: arabic
      ? 'القراءة رجعت بتتكلم عن حاجة تانية غير اللي الشخص قاله - عضو مختلف في الجسم - فمش بتتعرض. المستوى اللي فوق من فحص العلامات الثابت، وهو اللي بيتقرأ من كلام الشخص نفسه.'
      : 'The reading came back about a different part of the body from the one the person wrote about, so it is not shown. The level above is from the fixed warning-pattern check, which reads the person\'s own words.',
    differential: [],
    tests: [],
    note_for_clinician: arabic
      ? 'اترفضت قراءة الموديل لأنها وصفت عضو مختلف عن اللي المريض قال عليه. محتاج قراءة بشرية.'
      : 'The model\'s reading was refused: it described a different part of the body from the one the person wrote about. This case needs a human read.',
    provider: origin.provider || null,
    model: origin.model || null,
    refused_by: 'body-guard',
    body_said: [...(why && why.said) || []],
    body_read: [...(why && why.read) || []],
    stage: 'initial',
    revision: (record && record.revision) || 1,
    at: new Date().toISOString(),
  };
}

/**
 * The reading named nothing about the complaint.
 *
 * The echo was faithful - the model repeated the person's own sentence - and then the reading said
 * "The patient has a mild complaint" with an empty differential. Every guard passed it, because it
 * contradicted nothing, and the page showed a sentence that reads like a finding and is not one.
 * A reading with no condition in it, or one whose own words never touch the complaint, is refused
 * here and the page says it could not produce a reading.
 */
/**
 * The complaint names nothing clinical yet.
 *
 * "I don't feel well" and «مش حاسس بنفسي كويس» reached the model and came back with heart attack, stroke
 * and liver disease marked dangerous under a routine banner. A sentence that names no symptom is
 * not a case: the page asks what is wrong instead of guessing. The wording asks for the symptom -
 * what hurts, since when, how bad - and never tells the person their words are not clinical,
 * because the list that decided this is closed and a miss has to cost one more exchange.
 */
/**
 * A dangerous condition under a routine level.
 *
 * The model marked pneumonia, kidney infection and meningitis dangerous for a two-day sore throat,
 * and liver, heart and brain disease dangerous for "I don't feel well", while the fixed screen found
 * no warning pattern. Raising the banner to meet every dangerous row was tried and refused: a banner
 * that is always urgent carries no information, and it would put the page's level above the fixed
 * screen's in the direction the screen exists to prevent. So the page says it plainly instead, and
 * the level stays where the screen put it.
 */
export function dangerousNote(level, shaped, arabic) {
  const rows = (shaped && Array.isArray(shaped.differential)) ? shaped.differential : [];
  if (level !== 'routine' || !rows.some((row) => row && row.dangerous)) return '';
  return arabic
    ? 'من الحالات المكتوبة هنا حاجة محتاجة رعاية عاجلة لو كانت هي اللي بتحصل، وفحص العلامات الثابت مالقاش ولا نمط من أنماطه في كلامك. الحالة دي محتاجة دكتور يبص عليها.'
    : 'One of the conditions listed here needs urgent care if it is what is going on, and the fixed warning-pattern check found none of its patterns in what you wrote. A clinician should look at this.';
}

export function symptomRefusal(record) {
  const arabic = isArabic(record);
  const now = new Date().toISOString();
  return {
    severity_class: null,
    effective_level: null,
    status: 'needs_symptom',
    echo: '',
    echo_missing: [],
    summary: arabic
      ? 'الكلام ده لسه مش بيقول إيه اللي تعبان فيه. اكتب إيه اللي بيوجعك، ومن امتى، وشدته قد إيه - مثلا «زوري بيوجعني من يومين». مفيش حاجة اتبعتت ولا اتخزنت لسه.'
      : 'That does not say what is wrong yet. Say what hurts, since when, and how bad it is - for example "my throat has hurt for two days". Nothing has been sent or stored yet.',
    differential: [],
    tests: [],
    note_for_clinician: arabic
      ? 'المريض كتب جملة مفيهاش عرض ولا عضو. الصفحة طلبت منه يوضح، وماتبعتش للموديل.'
      : 'The person wrote a sentence that names no symptom and no body part. The page asked for the symptom and did not send it to the model.',
    provider: null,
    model: null,
    refused_by: 'symptom-guard',
    stage: 'initial',
    revision: (record && record.revision) || 1,
    at: now,
  };
}

export function unnamedRefusal(record, shaped, screened, why, origin = {}) {
  const arabic = isArabic(record);
  const now = new Date().toISOString();
  return {
    severity_class: screened,
    effective_level: screened,
    status: 'reading_unnamed',
    echo: shaped && shaped.echo ? shaped.echo : '',
    echo_missing: [],
    summary: arabic
      ? 'القراءة رجعت من غير ما تسمّي أي احتمال مرتبط باللي الشخص قاله، فمش بتتعرض. المستوى اللي فوق من فحص العلامات الثابت، وهو اللي بيتقرأ من كلام الشخص نفسه.'
      : 'The reading came back without naming any condition that follows from what the person wrote, so it is not shown. The level above is from the fixed warning-pattern check, which reads the person\'s own words.',
    differential: [],
    tests: [],
    note_for_clinician: arabic
      ? 'اترفضت قراءة الموديل لأنها ما سمّتش أي احتمال مبني على كلام المريض. محتاج قراءة بشرية.'
      : 'The model\'s reading was refused: it named no condition grounded in the person\'s words. This case needs a human read.',
    provider: origin.provider || null,
    model: origin.model || null,
    refused_by: 'reading-guard',
    reading_reason: (why && why.reason) || '',
    stage: 'initial',
    revision: (record && record.revision) || 1,
    at: now,
  };
}

export function echoRefusal(record, shaped, screened, why, origin = {}) {
  const arabic = isArabic(record);
  const now = new Date().toISOString();
  return {
    severity_class: screened,
    effective_level: screened,
    status: 'echo_mismatch',
    echo: shaped && shaped.echo ? shaped.echo : '',
    echo_missing: (why && why.missing) || [],
    summary: arabic
      ? 'القراءة رجعت بتوصف حاجة الشخص ماقالهاش، فمش بتتعرض. المستوى اللي فوق من فحص العلامات الثابت، وهو اللي بيتقرأ من كلام الشخص نفسه.'
      : 'The reading came back describing something the person did not say, so it is not shown. The level above is from the fixed warning-pattern check, which reads the person\'s own words.',
    differential: [],
    tests: [],
    note_for_clinician: arabic
      ? 'اترفضت قراءة الموديل لأن كلامه المرجوع مش مطابق لكلام المريض. محتاج قراءة بشرية.'
      : 'The model\'s reading was refused: its echo did not match the person\'s words. This case needs a human read.',
    // Which provider and model produced the reading that was thrown away. A refusal nobody can
    // attribute is a refusal nobody can fix.
    provider: origin.provider || null,
    model: origin.model || null,
    refused_by: 'echo-guard',
    stage: 'initial',
    revision: (record && record.revision) || 1,
    at: now,
  };
}

/** A case whose reading waits for the allowance, holding the floor's level. */
export function queuedAssessment(record, reason) {
  const screened = (record && record.triage && record.triage.level) || 'routine';
  const arabic = isArabic(record);
  const now = new Date().toISOString();
  return {
    severity_class: screened,
    effective_level: screened,
    status: 'queued',
    queued_reason: reason,
    summary: arabic
      ? 'المستوى أدناه من القائمة الثابتة للعلامات الحمراء. القراءة التفصيلية في الانتظار لأن حصة النموذج المجانية مستنفدة، وستُضاف عند أول محاولة بعد تجددها. لا شيء انخفض.'
      : 'The level below is from the fixed red-flag screen. The detailed reading is queued because the free model allowance is used up, and it fills in on the next attempt after it resets. Nothing was lowered.',
    differential: [],
    tests: [],
    note_for_clinician: arabic
      ? 'لم يصل النموذج إلى هذه الحالة بعد؛ المستوى هو حد القائمة الثابتة.'
      : 'The model has not reached this case yet; the level is the fixed screen floor.',
    provider: null,
    model: null,
    stage: 'initial',
    revision: record.revision || 1,
    at: now,
  };
}

export async function run(env, messages) {
  // One repair turn inside askJson: a provider 400 about JSON, or content that
  // does not parse, is retried once before it counts as a failure. What is still
  // a failure after that is turned into the floor's level by the callers, never
  // into a 502 on a page a person is reading.
  const answer = await askJson(env, messages, { max_tokens: 1200, temperature: 0.1 });
  return { data: answer.data, provider: answer.provider, model: answer.model, repaired: answer.repaired };
}

/**
 * The echo, asked for a second time.
 *
 * The first answer can arrive without one: the field is inside a JSON shape the model can drop, and
 * a guard that refuses on absence refuses ordinary cases, English included, which is the tool
 * answering nothing. So a missing echo gets one more ask, with the demand as the whole instruction.
 * A wrong echo is not retried: that answer was about something else, and asking again only invites
 * a different wrong answer to the same wrong reading.
 */
export async function retryEcho(env, messages) {
  const stricter = messages.concat([{
    role: 'user',
    content: 'Answer again, and start the JSON object with "echo": copy the patient\'s own sentence into it word for word, in the language they wrote it in, changing nothing, adding nothing, describing nothing. It is a quotation, not a summary. Nothing before it.',
  }]);
  try {
    return await run(env, stricter);
  } catch {
    return null;
  }
}

export async function onRequestPost({ request, env }) {
  // A demonstration deployment keeps nothing, so a write path says so before it does
  // anything else: a stale page gets a typed refusal rather than a silent success.
  if (isDemo(env)) return demoRefusal();
  if (!clinicalRelease(env).clinical) return fail(403, 'clinical_release_disabled', 'Clinical assessment is unavailable.');
  if (!sameOrigin(request)) return fail(403, 'bad_origin', 'Cross-origin submissions are not accepted.');
  try {
    getKV(env);
    const body = await readJson(request, 40000);
    const record = await loadAuthorised(env, request, body);
    if (!record) return fail(404, 'not_found', 'No case matches that request.');
    const stage = body.stage === 'results' ? 'results' : 'initial';
    const screened0 = record.triage && record.triage.level ? record.triage.level : 'routine';
    /* The complaint named no symptom: the page asks what is wrong and no model call is spent on
       it. Same rule as the demonstration, and the same reason - the answer must not depend on
       which way the model fell that minute. */
    if (!namesSymptom((record.intake && (record.intake.story || record.intake.main)) || '')) {
      const assessment = symptomRefusal(record);
      const nowS = new Date().toISOString();
      const refused = {
        ...record,
        assessment,
        updated_at: nowS,
        provenance: [...(record.provenance || []), {
          step: 'clinical-check',
          source: 'floor symptom-list',
          at: nowS,
          ok: false,
          detail: 'no model call: the complaint names no symptom and no body part',
        }],
      };
      await putCase(env, refused);
      return json({ assessment, case: publicCase(refused), refused: 'needs_symptom' });
    }

    // Path 1: the floor answers an emergency itself, and it does so before the
    // provider check, because it needs no provider at all. No model call, no
    // allowance, no wait, and nothing that could lower the level. An identical
    // answer already stored for this revision is not recomputed.
    const alreadyAnswered = record.assessment && record.assessment.stage === 'initial'
      && record.assessment.revision === record.revision && record.assessment.status !== 'queued';
    if (stage === 'initial' && screened0 === 'emergency' && !body.force && !alreadyAnswered) {
      const assessment = deterministicEmergency(record);
      const now0 = new Date().toISOString();
      const updated = {
        ...record,
        assessment,
        updated_at: now0,
        provenance: [...(record.provenance || []), {
          step: 'clinical-check',
          source: 'floor · pattern-screen',
          at: now0,
          ok: true,
          detail: 'emergency · answered by the fixed screen without a model call',
        }],
      };
      await putCase(env, updated);
      return json({ assessment, case: publicCase(updated), floor_only: true });
    }

    if (!modelReady(env)) {
      const failure = failureBody(new ModelError('unconfigured', 'no key', null));
      return json(failure.body, failure.status);
    }

    if (stage === 'initial') {
      // One run per revision unless asked again: the free allowance is shared
      // and a page that re-runs on every reload would spend it on nothing. A
      // queued reading is not an answer, so it never counts as cached.
      if (record.assessment && record.assessment.stage === 'initial'
        && record.assessment.revision === record.revision
        && record.assessment.status !== 'queued'
        && !body.force) {
        return json({ assessment: record.assessment, cached: true });
      }

      const now0 = new Date().toISOString();

      // Path 2: an identical presentation is answered from the 30-day cache.
      const fingerprint = await caseFingerprint(record);
      const cacheKey = 'ai:initial:' + fingerprint;
      let cacheHit = null;
      try {
        const raw = await getKV(env).get(cacheKey);
        if (raw) cacheHit = shapeInitial(JSON.parse(raw));
      } catch { cacheHit = null; }

      if (cacheHit && !body.force) {
        const floor0 = floorLevel(screened0, cacheHit.severity_class);
        const assessment = {
          ...cacheHit,
          severity_class: floor0,
          effective_level: floor0,
          model_said: floor0 !== cacheHit.severity_class ? cacheHit.severity_class : null,
          status: 'cached',
          stage: 'initial',
          revision: record.revision || 1,
          provider: 'cache',
          model: 'cached-reading',
          at: now0,
        };
        const updated = {
          ...record,
          assessment,
          updated_at: now0,
          provenance: [...(record.provenance || []), {
            step: 'clinical-check',
            source: 'cache · fingerprint ' + fingerprint.slice(0, 12),
            at: now0,
            ok: true,
            detail: floor0 + ' · answered from a cached reading of the same presentation, no allowance spent',
          }],
        };
        await putCase(env, updated);
        return json({ assessment, case: publicCase(updated), cached: true });
      }

      // Path 3: the model, and if the allowance is spent or throttled the case
      // is queued with the floor's level instead of failing.
      let data; let provider; let model;
      try {
        ({ data, provider, model } = await run(env, [
          { role: 'system', content: SYSTEM + '\n\n' + languageRule(record.intake && (record.intake.story || record.intake.main)) },
          { role: 'user', content: 'The case:\n' + casePrompt(record) },
        ]));
      } catch (error) {
        const kind = error instanceof ModelError ? error.kind : null;
        if (kind === 'quota' || kind === 'rate') {
          const assessment = queuedAssessment(record, kind === 'quota' ? 'allowance_spent' : 'throttled');
          const updated = {
            ...record,
            assessment,
            updated_at: now0,
            provenance: [...(record.provenance || []), {
              step: 'clinical-check',
              source: 'queue',
              at: now0,
              ok: false,
              detail: 'reading queued: ' + (kind === 'quota' ? 'free allowance spent' : 'provider throttled') + ' · level held at the screen floor',
            }],
          };
          await putCase(env, updated);
          return json({
            assessment,
            case: publicCase(updated),
            queued: true,
            retry_after_seconds: kind === 'rate' ? 60 : 900,
          }, 202);
        }
        throw error;
      }

      // The reading is worth reusing for 30 days: it is keyed by the clinical
      // facts, so it is the same answer for the same presentation.
      try {
        const shapedForCache = shapeInitial(data);
        if (shapedForCache) await getKV(env).put(cacheKey, JSON.stringify(shapedForCache), { expirationTtl: CACHE_TTL_SECONDS });
      } catch { /* a cache that cannot be written is not a failed case */ }

      const shaped = shapeInitial(data);
      if (!shaped) throw new ModelError('bad_json', 'the answer did not carry the fields asked for', provider);

      // The screen is the floor. A model that disagrees downward is overruled,
      // and the record says so rather than hiding it.
      const screened = record.triage && record.triage.level ? record.triage.level : 'routine';

      // The echo first: if the model says the complaint back with a word the person did not use,
      // the reading is about something else, and everything built on it is refused.
      const words = record.intake && (record.intake.story || record.intake.main);
      let shapedEchoed = shaped;
      let echo = echoMatches(shaped.echo, words);
      /* One retry, for either failure of the echo: nothing repeated, or a paraphrase.
         A paraphrase is a phrasing accident, not a misread - the guard is right to refuse a
         reading about something else and wrong to refuse a correct one because the model chose to
         describe the complaint instead of quoting it. The retry sharpens the instruction to copy
         the person's words exactly, and one retry is all it gets: if the second echo still does not
         match, the reading is refused as before. Nothing about the comparison is loosened. */
      if (!echo.ok) {
        const again = await retryEcho(env, [
          { role: 'system', content: SYSTEM + '\n\n' + languageRule(words) },
          { role: 'user', content: 'The case:\n' + casePrompt(record) },
        ]);
        const reshaped = again ? shapeInitial(again.data) : null;
        if (reshaped) {
          shapedEchoed = reshaped;
          echo = echoMatches(reshaped.echo, words);
        }
      }
      if (!echo.ok) {
        console.warn('[homz/case] echo refused', JSON.stringify({
          reason: echo.reason, echo: String(shapedEchoed.echo || '').slice(0, 200), not_said: (echo.missing || []).slice(0, 8),
        }));
      }
      if (!echo.ok) {
        const assessment = echoRefusal(record, shapedEchoed, screened, echo, { provider, model });
        const nowRefused = new Date().toISOString();
        const refused = {
          ...record,
          assessment,
          updated_at: nowRefused,
          provenance: [...(record.provenance || []), {
            step: 'clinical-check',
            source: provider + ' · ' + model,
            at: nowRefused,
            ok: false,
            detail: 'reading refused: the echo did not match the words · ' + echo.reason
              + (echo.missing.length ? ' · not said: ' + echo.missing.slice(0, 6).join(' ') : ''),
          }],
        };
        await putCase(env, refused);
        return json({ assessment, case: publicCase(refused), refused: 'echo_mismatch' });
      }
      /* The same body-part check the demonstration runs, on the clinic path: an echo that matches
         proves the model repeated the words, not that its reading is about them. */
      const consistent = bodyConsistent(words, shapedEchoed);
      if (!consistent.ok) {
        console.warn('[homz/case] body refused', JSON.stringify({ said: [...consistent.said], read: [...consistent.read] }));
        const assessment = bodyRefusal(record, shapedEchoed, screened, consistent, { provider, model });
        const nowRefused = new Date().toISOString();
        const refused = {
          ...record,
          assessment,
          updated_at: nowRefused,
          provenance: [...(record.provenance || []), {
            step: 'clinical-check',
            source: provider + ' · ' + model,
            at: nowRefused,
            ok: false,
            detail: 'reading refused: it described a different part of the body · said ' + [...consistent.said].join(',') + ' · read ' + [...consistent.read].join(','),
          }],
        };
        await putCase(env, refused);
        return json({ assessment, case: publicCase(refused), refused: 'body_mismatch' });
      }
      /* The echo was faithful and the body was right, and the reading still says nothing: a
         faithful echo with a summary like "The patient has a mild complaint" and no differential
         passed every guard, because it contradicted nothing. A reading has to name a condition that
         follows from the person's own words. */
      const named = readingNamesComplaint(shapedEchoed);
      if (!named.ok) {
        console.warn('[homz/case] reading named nothing', JSON.stringify({ reason: named.reason, missing: (named.missing || []).slice(0, 8) }));
        const assessment = unnamedRefusal(record, shapedEchoed, screened, named, { provider, model });
        const nowNamed = new Date().toISOString();
        const refused = {
          ...record,
          assessment,
          updated_at: nowNamed,
          provenance: [...(record.provenance || []), {
            step: 'clinical-check',
            source: provider + ' · ' + model,
            at: nowNamed,
            ok: false,
            detail: 'reading refused: it named nothing about the complaint · ' + named.reason,
          }],
        };
        await putCase(env, refused);
        return json({ assessment, case: publicCase(refused), refused: 'reading_unnamed' });
      }
      const kept = shapedEchoed;
      const floor = floorLevel(screened, kept.severity_class);
      const overruled = floor !== kept.severity_class;
      const now = new Date().toISOString();
      const dangerNote = dangerousNote(floor, kept, isArabic(record));
      const assessment = {
        ...kept,
        summary: dangerNote ? dangerNote + ' ' + (kept.summary || '') : kept.summary,
        dangerous_note: dangerNote,
        severity_class: floor,
        // The one level the page acts on, stored rather than recomputed in two
        // places: the higher of the pattern screen and this reading.
        effective_level: floor,
        model_said: overruled ? kept.severity_class : null,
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

    // The narrowing is built on a reading, and a reading about the wrong thing narrows to the wrong
    // thing. The same echo check runs here, so a second call cannot smuggle in what the first was
    // refused for.
    const echoed = echoMatches(shaped.echo, record.intake && (record.intake.story || record.intake.main));
    if (!echoed.ok) {
      const screened0 = record.triage && record.triage.level ? record.triage.level : 'routine';
      const assessment = echoRefusal(record, shaped, screened0, echoed, { provider, model });
      const nowRefused = new Date().toISOString();
      const refused = {
        ...record,
        assessment,
        updated_at: nowRefused,
        provenance: [...(record.provenance || []), {
          step: 'clinical-check',
          source: provider + ' · ' + model,
          at: nowRefused,
          ok: false,
          detail: 'narrowed reading refused: the echo did not match the words · ' + echoed.reason,
        }],
      };
      await putCase(env, refused);
      return json({ assessment, case: publicCase(refused), refused: 'echo_mismatch' });
    }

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
    const decided = decideRecommendation(screened, shaped);
    const stillDangerous = decided.stillDangerous;
    const raised = decided.raised;
    // A medicine the list cannot vouch for does not go out, and the case is a review case instead.
    // A medicine the list does vouch for goes out without a clinician, once the person has answered
    // the two questions only they can answer.
    const answers = {
      allergies: Boolean(String((record.intake && record.intake.allergies) || '').trim()),
      medicines: Boolean(Array.isArray(record.intake && record.intake.meds) && record.intake.meds.filter(Boolean).length),
    };
    const gated = applyOtcGate(decided.recommendation, shaped.otc, answers);
    const recommendation = gated.recommendation;
    // The model's own note can name the medicine and the dose it has just suggested, and on a case
    // whose words were Arabic it can still arrive in English. Neither belongs on a page that says no
    // medicine is shown: the note for this case becomes the withhold itself, in the case's language.
    // The clinician keeps the differential; the suggestion is gone.
    if (gated.withheld === 'otc_not_verified') shaped.note_for_clinician = otcWithheldNote(isArabic(record));
    else if (gated.withheld === 'needs_answers') shaped.note_for_clinician = otcAnswersNote(isArabic(record));
    const now = new Date().toISOString();
    // A prescription exists as a draft with a status, so the queue has something
    // to approve and the patient has nothing to read until a clinician does. For
    // an urgent case the draft is held back until a clinician opens the case.
    const drugGate = drugDetailsAllowed(record);
    let prescription = record.prescription || null;
    // The gate's reason survives even when a later check also withholds the prescription: "the
    // medicine could not be verified" is the reason the person needs to read.
    let withheld = gated.withheld || null;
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
      // No clinician condition on the self-care line: the list is the permission, and the two
      // answers are the questions. A prescription keeps the whole gate.
      otc: recommendation === 'otc' ? gated.otc : null,
      otc_withheld: gated.withheld,
      otc_questions: gated.questions,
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
  if (!clinicalRelease(env).clinical) {
    // The page asks this route who it is and whether the model is there. With the release layer off
    // the honest answer is neither "not configured" nor a clinician: the layer is off, and the page
    // can say so in a sentence a clinician understands. No session lookup, no case read, no model
    // probe, because none of them can change the answer while the deployment has not declared it.
    return json({ configured: false, clinical_release_disabled: true, clinician: null });
  }
  try {
    const clinician = await currentClinician(env, request);
    return json({ configured: modelReady(env), clinician: Boolean(clinician) });
  } catch (error) {
    return guard(error);
  }
}
