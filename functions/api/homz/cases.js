import {
  BadInput, demoIntakeFill, medicineProvenance, StoreMissing, caseSummary, completeness, getKV, interpretLabs, json, lookupMedicines,
  deferredMedicines, isDemo, publicCase, putCase, putImage, randomId, randomToken, readJson, sameOrigin,
  scheduleMedicineRetry, sha256Hex, validateImages, validateIntake, validateLabs, fail, guard,
} from './_lib.mjs';
import { normaliseTriage, screen } from './redflags.mjs';
import { readableByPatternList } from '../../../lib/homz/language-guard.mjs';
import { disposition } from './disposition.mjs';
import { readStory } from './story-parse.mjs';
import { demoCase } from './demo-case.mjs';

// The line the page shows under the case. It is written here, in the language the page is
// being read in, because it is the one sentence on a demonstration that says what did not
// happen to the person's words: an Arabic page printing it in English was a defect of its own.
const DEMO_NOTICE = {
  en: 'Demonstration: this case was prepared and shown, and it was not saved as a case in this site\'s storage. No case id exists, so it cannot be opened again, reviewed by a clinician, or deleted, because there is nothing to delete here.',
  ar: 'ده عرض تجريبي: الحالة اتجهزت واتعرضت، ومااتحفظتش كحالة في تخزين الموقع. مفيش معرّف للحالة، يعني مش هينفع تتفتح تاني، ولا دكتور يراجعها، ولا تتحذف، لأن مفيش حاجة تتحذف هنا.',
};
/* Which language the page is being read in. The body says so; a client that does not say so is
 * still on a page that does - the referer carries /ar/, and Accept-Language is the reader's own
 * setting - and the notice must not fall back to English for an Arabic reader, because this is
 * the sentence that tells them their words were not kept. */
export function pageLanguage(body, request) {
  const said = String((body && body.lang) || (body && body.consent && body.consent.lang) || '').toLowerCase();
  if (said.startsWith('ar')) return 'ar';
  if (said) return 'en';
  try {
    const ref = new URL(request.headers.get('referer') || '');
    if (/^\/ar(\/|$)/.test(ref.pathname)) return 'ar';
  } catch { /* no referer */ }
  const accept = String(request.headers.get('accept-language') || '').toLowerCase();
  if (accept.startsWith('ar')) return 'ar';
  return 'en';
}
export function demoNotice(body, request) {
  return pageLanguage(body, request) === 'ar' ? DEMO_NOTICE.ar : DEMO_NOTICE.en;
}
import { caseOwner, reviewerSignedIn } from './clinic/_access.mjs';

// Create a case: validate, interpret the labs, resolve the medicines, store it.
/* A consent record, as the request gave it. It is the person's own statement, so the server does
   not invent one: an absent acknowledgement is recorded as absent, and whether that is enough to
   keep a case is a deployment declaration (`HOMZ_REQUIRE_CONSENT=on`), not a code decision. */
export function consentRecord(body, now) {
  const given = body && body.consent && typeof body.consent === 'object' ? body.consent : null;
  const acknowledged = Boolean(given && (given.acknowledged === true || given.given === true));
  return {
    acknowledged,
    at: acknowledged ? now : null,
    wording: acknowledged ? String(given.wording || given.version || '').slice(0, 40) : null,
    lang: acknowledged ? String(given.lang || '').slice(0, 8) : null,
  };
}

export async function onRequestPost({ request, env, waitUntil }) {
  // Public free-text assessment is suspended: do not read a story, images, or labs.
  if (isDemo(env)) return fail(403, 'demo_read_only', 'Public free-text intake and assessment are unavailable. No case was assessed or saved. Use fixed fictional research examples only.');
  if (!sameOrigin(request)) return fail(403, 'bad_origin', 'Cross-origin submissions are not accepted.');
  // A reviewer reviews. Filing a case under a reviewer account would put the person who
  // accepts an output on both sides of it.
  if (await reviewerSignedIn(env, request)) {
    return fail(403, 'reviewer_cannot_file', 'A reviewer account reviews outputs; it does not file cases.');
  }
  try {
    getKV(env);
    // Who filed it, when the person is signed in. Recording the author is not the same as
    // enforcing it: HOMZ_CASE_OWNERSHIP decides whether the account is required to read.
    const owner = await caseOwner(env, request);
    let body = await readJson(request);
    // The landing page has one field. This demonstration reads the age band, the
    // duration and the severity out of the sentence, the same reader the case page
    // uses, so a person who typed one sentence and nothing else still gets a case
    // rather than a form to fill in. A clinic case is not built this way: it asks the
    // person to state them, because a case a clinician will act on must not carry a
    // number nobody chose.
    if (isDemo(env)) {
      const storyText = String(body.intake && body.intake.story != null ? body.intake.story : '');
      body = { ...body, intake: demoIntakeFill(body.intake, readStory(storyText)) };
    }
    const intake = validateIntake(body.intake);
    const labsInput = validateLabs(body.labs);
    // A demonstration refuses the attachment itself, before looking at its bytes: what
    // it will not do is store a photograph, and that is true of any photograph.
    if (isDemo(env) && Array.isArray(body.images) && body.images.length) {
      return fail(400, 'attachments_refused', 'Photographs are not accepted on this demonstration, and nothing was stored. Run it with HOMZ_MODE=clinic to attach a photograph.');
    }
    const images = await validateImages(body.images);
    // Screening runs on the person's own words, before anything else about the
    // case is built, and its verdict is stored with the case rather than shown
    // once and forgotten.
    const story = intake.story || intake.main;
    /* The pattern list reads Arabic and English. A sentence in any other language screens to
       "routine, nothing matched", which is not a finding - it is a check that could not read the
       words, and it tells the reader a check happened that did not. The guard fails closed: when
       it cannot place the sentence, the case is recorded as not screened and the page says so. */
    const guard = readableByPatternList(story, body.lang || intake.lang || body.locale);
    /* One shape either way. A record that says routine beside screened: false is a clean result to
       anyone skimming it, and the record outlives the page that could have been corrected. */
    const triage = normaliseTriage(guard.readable
      ? screen(story, { age: intake.age })
      : { screened: false, reason: guard.reason, languages: guard.languages });
    // The step the page was missing: from the patterns and the numbers to a disposition with
    // the sentence that produced it. Stored with the case so the clinician reads the same
    // reason the person did.
    const decided = disposition(intake, triage);
    const storyRead = readStory(story);
    const labs = labsInput.length ? interpretLabs(labsInput, intake) : null;
    // The case is the product; the medicine check is an addition. It runs with a
    // budget and reports whether it finished, and the create request answers either
    // way.
    // The page asks for the check to be deferred: the case comes back at once and
    // the medicines fill in behind it. A lookup must never be the reason a person
    // waits to see their own case.
    const defer = body.medicines === 'defer';

    // A demonstration deployment answers the same request without keeping it. The
    // screening, the reading of the sentence, the lab interpretation and the shape of
    // the case are all computed, so the page shows what it would show, and the
    // response says plainly that nothing was stored and hands out no token, because a
    // token would imply a case that can be fetched later.
    if (isDemo(env)) {
      const now = new Date().toISOString();
      const preview = demoCase({ intake, triage, decided, storyRead, labs, labsInput, completeness, now });
      return json({
        demo: true,
        persisted: false,
        notice: demoNotice(body, request),
        case: publicCase(preview),
        summary: caseSummary(preview),
      });
    }

    const meds = !intake.meds.length
      ? { rows: [], interactions: [], steps: [], timed_out: false }
      : defer ? deferredMedicines() : await lookupMedicines(intake.meds);

    const id = randomId();
    const token = randomToken(24);
    const now = new Date().toISOString();
    const provenance = [
      { step: 'intake', source: 'the sentence you wrote', at: now, ok: true, detail: 'validated on the server' },
      guard.readable
        ? { step: 'red-flags', source: 'fixed warning-pattern list, Arabic and English', at: now, ok: true, detail: triage.level + ' · ' + triage.matches.length + ' pattern' + (triage.matches.length === 1 ? '' : 's') }
        : { step: 'red-flags', source: 'fixed warning-pattern list, Arabic and English', at: now, ok: false, detail: 'not screened: the words are not in a language the list reads (' + guard.languages.join(', ') + ')' },
      { step: 'labs', source: 'typical adult reference intervals', at: now, ok: Boolean(labs), detail: labs ? labs.rows.length + ' values interpreted' : 'no values supplied' },
      ...medicineProvenance(meds.steps, now),
      { step: 'medicines-budget', source: 'rxnav.nlm.nih.gov', at: now, ok: !meds.timed_out && !meds.pending, detail: meds.pending ? 'the check is deferred and runs after the case is answered' : meds.timed_out ? 'the check ran out of its budget; interactions are not confirmed' : 'the check finished' },
      { step: 'images', source: 'uploaded photographs', at: now, ok: images.length > 0, detail: images.length + ' stored' },
    ];

    const record = {
      id,
      token_hash: await sha256Hex(token),
      by_user: owner ? owner.id : null,
      /* What the person agreed to, and when. The page has had a checkbox for a while; nothing
         recorded it, so a case could not say what the person had been told. The wording is named
         by version, so a later change to the sentence is visible rather than silent. */
      consent: consentRecord(body, now),
      created_at: now,
      updated_at: now,
      revision: 1,
      status: 'waiting',
      intake,
      triage,
      disposition: decided,
      story_read: storyRead,
      labs,
      medicines: meds,
      images: images.map(({ data, ...rest }) => rest),
      completeness: completeness(intake, labsInput, images),
      provenance,
      review: null,
      review_history: [],
    };
    /* An acknowledgement is required by default on any deployment that keeps a case, and
       `HOMZ_REQUIRE_CONSENT=off` is the explicit escape. A safety default that depends on someone
       remembering to set a variable is not a default: the deployment that forgets is the one that
       keeps a record nobody agreed to. The check is here, before anything is written, because a
       photograph stored and then refused is a record kept without consent. */
    const declared = String((env && env.HOMZ_REQUIRE_CONSENT) || '').trim().toLowerCase();
    if (declared !== 'off' && !record.consent.acknowledged) {
      return fail(400, 'consent_required', 'This deployment keeps a case only when the person has acknowledged what is stored.');
    }
    for (let i = 0; i < images.length; i++) await putImage(env, id, i, images[i].data, images[i].mime);
    await putCase(env, record);
    // A check that ran out of its budget gets one more try behind the response, so
    // a slow lookup is delayed rather than lost. The case has already been answered.
    if (meds.timed_out || meds.pending) await scheduleMedicineRetry(env, id, waitUntil);
    return json({ id, token, case: publicCase(record), summary: caseSummary(record) }, 201);
  } catch (error) {
    return guard(error);
  }
}
