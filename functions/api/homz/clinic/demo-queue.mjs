// The one case a demonstration clinic page puts in front of a clinician.
//
// QA's walk found the clinician page empty on arrival: on a demonstration deployment every
// clinic route answers "this deployment does not store cases", so a doctor who opens the page
// has nothing to read, nothing to correct, and no way to see what the pipeline does.
//
// The case below is not a fixture written by hand. It is one sentence that goes through the
// same functions a real case goes through — validateIntake, the fixed warning-pattern screen,
// the disposition, the lab interpretation, the completeness count — so what the page shows is
// the pipeline's output. The only thing that is fixed is the input sentence, and it says it is
// fictional in its first word.
//
// Nothing here writes. The case has an id so the page can open it, and that id is answered from
// this file on every request, never from a store. A review of it is returned to the page and
// kept nowhere, which is what "this deployment keeps no cases" has to mean if it is true.
import { caseSummary, completeness, demoIntakeFill, interpretLabs, validateIntake, validateLabs } from '../_lib.mjs';
import { screen } from '../redflags.mjs';
import { disposition } from '../disposition.mjs';
import { readStory } from '../story-parse.mjs';
import { clinicianCaseView } from './_access.mjs';

/** Stable, so a page that opened the case can review the case it opened. */
export const DEMO_CASE_ID = 'd3c0a000-0000-4000-8000-000000000001';

/* A demonstration has no account to attribute a decision to, and an unattributed decision is the
   thing the reviewer patch refuses. So the demonstration reviewer is a named, numbered identity
   that exists only here, and every page that shows it says it is a demonstration. It is not a
   session, it cannot sign in, and no route outside this file accepts it. */
export const DEMO_REVIEWER = Object.freeze({
  id: 'demo-reviewer',
  role: 'clinician',
  name: 'Demonstration reviewer',
});

/* The sentence a person would type, in the language of the page that asks for it. Both sentences
   trip the swelling-with-a-tooth-problem rule, so the case arrives urgent with a named pattern
   rather than as a blank card: the page shows the pipeline deciding something, which is the point
   of showing a case at all. The Arabic page gets an Arabic case, because a doctor reading Arabic
   and finding an English case would be looking at a half-built demonstration. */
const DEMO_STORY = {
  en: 'Fictional demonstration: my lower left back tooth has hurt for four days and my cheek is swollen.',
  ar: 'عرض توضيحي: ضرسي اللي ورا تحت على الشمال بيوجعني من أربع أيام وخدي وارم.',
};
const DEMO_MAIN = { en: 'Toothache and a swollen cheek', ar: 'وجع ضرس وخد وارم' };

const pick = (lang) => (lang === 'ar' ? 'ar' : 'en');

const DEMO_LABS = [{ name: 'wbc', value: '11.4', unit: '10^9/L', ref_low: 4, ref_high: 11 }];

/** The record, built by the pipeline, every time it is asked for. */
export function demoClinicCase(now = new Date().toISOString(), lang = 'en') {
  const which = pick(lang);
  const read = readStory(DEMO_STORY[which]);
  const intake = validateIntake(demoIntakeFill({
    story: DEMO_STORY[which],
    main: DEMO_MAIN[which],
    age: '18-64',
    // The duration is read out of the sentence rather than set here: "for four days" is the
    // 1–7 day band, and a card that says four days beside "longer than a month" is a card a
    // clinician stops trusting at the first line.
    severity: 6,
  }, read));
  const labsInput = validateLabs(DEMO_LABS);
  const labs = labsInput.length ? interpretLabs(labsInput, intake) : null;
  const triage = screen(intake.story || intake.main, { age: intake.age });
  const decided = disposition(intake, triage);
  return {
    id: DEMO_CASE_ID,
    created_at: now,
    updated_at: now,
    revision: 0,
    status: 'waiting',
    clinic_tenant: 'demo',
    fixture_class: 'operator_seeded_synthetic',
    intake,
    triage,
    disposition: decided,
    story_read: read,
    labs,
    medicines: { rows: [], interactions: [], steps: [], timed_out: false, pending: false },
    images: [],
    completeness: completeness(intake, labsInput, []),
    provenance: [
      { step: 'intake', source: 'one fixed fictional sentence', at: now, ok: true, detail: 'validated on the server' },
      { step: 'red-flags', source: 'fixed warning-pattern list, Arabic and English', at: now, ok: true, detail: triage.level + ' · ' + triage.matches.length + ' pattern' + (triage.matches.length === 1 ? '' : 's') },
      { step: 'labs', source: 'typical adult reference intervals', at: now, ok: Boolean(labs), detail: labs ? labs.rows.length + ' values interpreted' : 'no values supplied' },
      { step: 'storage', source: 'this deployment', at: now, ok: false, detail: 'demonstration: nothing was written' },
    ],
    review: null,
    review_history: [],
  };
}

/** What the queue shows: the same summary shape a stored case produces. */
export function demoClinicQueue(now = new Date().toISOString(), lang = 'en') {
  const record = demoClinicCase(now, lang);
  return {
    demo: true,
    clinician: { name: DEMO_REVIEWER.name, demo: true },
    counts: {
      waiting: record.status === 'waiting' ? 1 : 0,
      approved: 0,
      corrections: 0,
      flagged: record.triage && record.triage.level !== 'routine' ? 1 : 0,
      prescriptions: 0,
    },
    cases: [caseSummary(record)],
  };
}

/** The case as a clinician reads it. */
export function demoClinicCaseView(now = new Date().toISOString(), lang = 'en') {
  return clinicianCaseView(demoClinicCase(now, lang));
}

/**
 * A decision on the demonstration case, kept nowhere.
 *
 * The record it returns is the whole answer: the page shows it, and the next request starts from
 * the waiting case again, because there is nothing to remember it in.
 */
export function demoClinicReview({ decision, note, corrections }, now = new Date().toISOString(), lang = 'en') {
  const record = demoClinicCase(now, lang);
  const review = { decision, note, corrections, reviewer: { ...DEMO_REVIEWER }, at: now };
  const reviewed = { ...record, status: decision, review, updated_at: now };
  return { case: clinicianCaseView(reviewed), demo: true, stored: false };
}

/** Which language the demonstration case is asked for in. Only the two the clinic speaks. */
export function demoLang(request, body = null) {
  try {
    if (body && body.lang === 'ar') return 'ar';
    return new URL(request.url).searchParams.get('lang') === 'ar' ? 'ar' : 'en';
  } catch { return 'en'; }
}
