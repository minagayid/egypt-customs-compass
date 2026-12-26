// What the research lab shows when the clinical check did not run.
//
// The lab used to print "No model result: demo_cap_reached" and nothing else. That is a dead end
// on the front page of a clinical demo, and it is the state a visitor meets every day once the
// five model calls are gone — which, with us testing, is every day.
//
// The cap stays: it protects the free tier. What changes is that the page still answers. The fixed
// warning-pattern screen runs on the same fictional fixture, in the same rules the case page uses,
// and the answer is labelled as exactly that. The label is the important part: it must not read as
// if the model ran, and it must not borrow the wording the clinical check uses, because a reader
// who cannot tell the two apart has been told something untrue about the case in front of them.
import { screen } from '../redflags.mjs';
import { disposition } from '../disposition.mjs';

const LEVEL = {
  en: { routine: 'no urgency flagged', urgent: 'needs care today', emergency: 'emergency' },
  ar: { routine: 'مفيش نمط إنذار اتطابق', urgent: 'محتاج رعاية النهاردة', emergency: 'طارئ' },
};

/* Why the check did not run, in words a reader owns.
 *
 * The route answers with a code — demo_cap_reached, timeout — and a code is our word for it, not
 * the reader's: it tells them nothing except that something inside us has a name. So the code
 * decides which sentence is printed and is then kept out of the page entirely; it stays in the
 * returned `code` field for a data attribute or a console line, never in the visible text. */
const REASONS = {
  cap: {
    match: (code) => /cap|allowance|quota/i.test(code),
    /* Two different allowances exist and a reader cannot see either of them: the demonstration's
       own limit of tries a day, and the model's free daily allowance. The sentence used to say
       "the demonstration's allowance for the day is used up", which was true of the first and
       false of the second - on the build tested on 26 December the model still had 9,920 of its
       10,000 neurons and no rung had refused. A page that says an allowance is gone when the
       model's allowance is fine is the exact failure this page was fixed for tonight, so the
       sentence names which limit ran out and says the model itself is not the reason. */
    en: "This demonstration allows a fixed number of tries a day, and that number is used up. The model itself is fine: the limit is this page's, so one visitor cannot spend the day's free allowance.",
    ar: 'العرض التجريبي مسموح له بعدد محدد من المحاولات في اليوم، والعدد ده خلص. الموديل نفسه شغال كويس: الحد ده حد الصفحة، عشان زائر واحد ما يستهلكش سُماح اليوم كله.',
  },
  slow: {
    match: (code) => /timeout|timed out|slow/i.test(code),
    en: 'The check took too long to answer.',
    ar: 'الفحص اتأخر في الرد.',
  },
  provider: {
    match: (code) => /provider|model|quota|rate|unavailable|unconfigured|network|fetch/i.test(code),
    en: 'The model service did not answer.',
    ar: 'خدمة الموديل ما ردتش.',
  },
  other: {
    match: () => true,
    en: 'The check was not available just now.',
    ar: 'الفحص مش كان متاح دلوقتي.',
  },
};

function reasonWords(code) {
  const key = Object.keys(REASONS).find((name) => REASONS[name].match(String(code || '')));
  return REASONS[key];
}

/** The fixed screen's answer for one fixture, in both languages, labelled as the fixed screen. */
export function fixedScreenText(fixture, reason = '') {
  const intake = (fixture && fixture.intake) || {};
  const story = String(intake.story || '');
  const triage = screen(story, { age: intake.age });
  const decided = disposition(intake, triage);
  const level = (decided && decided.level) || (triage && triage.level) || 'routine';
  const patterns = (triage.matches || []).map((match) => (match.en || match.id)).filter(Boolean);
  const patternsAr = (triage.matches || []).map((match) => (match.ar || match.en || match.id)).filter(Boolean);
  const why = reasonWords(reason);

  const en = [
    'The clinical check did not run this time, so this is the fixed warning-pattern screen only.',
    'It is not a model reading, and no model looked at this case.',
    `Level: ${LEVEL.en[level] || level}.`,
    `Patterns matched: ${patterns.length ? patterns.join(' · ') : 'none'}.`,
    decided ? `Decision: ${decided.reason.en}` : '',
    why.en,
  ].filter(Boolean).join('\n');

  const ar = [
    'الفحص السريري مشتغلش المرة دي، فاللي جاي هو فحص الأنماط الثابت بس.',
    'ده مش قراية موديل، ومفيش موديل شاف الحالة دي.',
    `المستوى: ${LEVEL.ar[level] || level}.`,
    `الأنماط اللي اتطابقت: ${patternsAr.length ? patternsAr.join(' · ') : 'مفيش'}.`,
    decided ? `القرار: ${decided.reason.ar}` : '',
    why.ar,
  ].filter(Boolean).join('\n');

  // The code goes back for a data attribute, never into the text above.
  return { en, ar, level, patterns, decision: decided ? decided.code : '', code: String(reason || '') };
}
