// The step from "these patterns fired" to "this is urgent, and here is why".
//
// The page had a pattern table and no disposition: it could say which warning phrases it
// found and then stop, and the only "model" in the path was an evidence gate that abstained
// on every probe it was given. A page that takes a sentence and returns a case has to answer
// the question the person actually asked, which is what to do next, and it has to answer it
// with a reason they can read and disagree with.
//
// This is a rule layer, deliberately. Rules can be read, tested and corrected by a clinician;
// a model with no real cases behind it can only be trusted or not. The rules are ordered from
// the loudest evidence to the quietest, the first one that applies is the answer, and every
// answer names the sentence that produced it, in both languages. It never abstains: the
// quietest answer says what it is based on ("no warning pattern matched, and you rated it 3
// of 10") rather than claiming to know nothing.

const line = (ar, en) => ({ ar, en });

// The disposition a case gets when a warning pattern fired: the pattern's own words, because
// those are the words the person can check against what they wrote.
function fromPattern(match) {
  return match.level === 'emergency'
    ? {
      level: 'emergency',
      code: 'pattern-emergency',
      reason: line(
        'نمط إنذار اتطابق: ' + match.ar + '.',
        'A warning pattern matched: ' + match.en + '.',
      ),
    }
    : {
      level: 'urgent',
      code: 'pattern-urgent',
      reason: line(
        'نمط إنذار اتطابق: ' + match.ar + '.',
        'A warning pattern matched: ' + match.en + '.',
      ),
    };
}

const SYMPTOM_LABEL = {
  fever: line('حرارة', 'a fever'),
  vomit: line('ترجيع', 'vomiting'),
  dizzy: line('دوخة', 'dizziness'),
  tired: line('تعب غير معتاد', 'unusual tiredness'),
  cough: line('كحة', 'a cough'),
  rash: line('طفح', 'a rash'),
  swelling: line('تورم', 'swelling'),
};

/**
 * Decide what the case needs, from the screening and the numbers the page already has.
 *
 * `triage` is the pattern screen's result; `intake` is the validated intake. The order below
 * is the order of how much the evidence is worth, and the first rule that applies wins.
 */
export function disposition(intake, triage) {
  /* A sentence the pattern list could not read is not a sentence it cleared. This branch comes
     before every rule: the rules reason about patterns and numbers, and neither exists here. */
  if (triage && triage.screened === false) {
    return {
      level: null,
      code: 'not-screened',
      reason: line(
        'لم تُفحص هذه الجملة مقابل قائمة أنماط الإنذار لأنها ليست بالعربية أو الإنجليزية، فالصفحة لا تستطيع أن تقول هل طابق أي نمط.',
        'This sentence was not screened against the warning-pattern list because it is not in Arabic or English, so the page cannot say whether a pattern matched.',
      ),
    };
  }
  const matches = (triage && triage.matches) || [];
  const severity = Number(intake && intake.severity);
  const has = (id) => Boolean(intake && Array.isArray(intake.symptoms) && intake.symptoms.includes(id));

  // 1. A warning pattern. The loudest evidence there is, and the person's own words.
  const emergency = matches.find((m) => m.level === 'emergency');
  if (emergency) return fromPattern(emergency);
  const urgent = matches.find((m) => m.level === 'urgent');
  if (urgent) return fromPattern(urgent);

  // 2. No pattern, but the numbers are loud: a high rating beside a symptom that makes it
  //    more than a number, or a high rating on its own.
  const withSymptom = ['fever', 'vomit'].filter(has);
  if (Number.isFinite(severity) && severity >= 7 && withSymptom.length) {
    const label = SYMPTOM_LABEL[withSymptom[0]];
    return {
      level: 'urgent',
      code: 'severity-with-symptom',
      reason: line(
        'مفيش نمط إنذار اتطابق، بس انت قيّمت الشدة ' + severity + '\u00A0من\u00A010 ومعاك ' + label.ar + '.',
        'No warning pattern matched, but you rated it ' + severity + ' of 10 and reported ' + label.en + '.',
      ),
    };
  }
  if (Number.isFinite(severity) && severity >= 8) {
    return {
      level: 'urgent',
      code: 'severity-high',
      reason: line(
        'مفيش نمط إنذار اتطابق، بس انت قيّمت الشدة ' + severity + '\u00A0من\u00A010.',
        'No warning pattern matched, but you rated it ' + severity + ' of 10.',
      ),
    };
  }

  /* 3. Nothing loud. Say what the answer rests on rather than claiming certainty, and say what a
     no-match answer is worth.
     A quiet answer used to read as a clearance: "No warning pattern from the fixed list matched,
     and you rated it 3 of 10" is true, and on its own it reads like a clean result. The unseen case
     sets measured what that costs - twelve presentations with no rule behind them, several of them
     emergencies, and the page would have said nothing wrong while implying nothing needed doing.
     So the sentence now carries the limit with it, in both languages, rather than leaving it to a
     caveat further down the page. */
  const rated = Number.isFinite(severity)
    ? line('وانت قيّمت الشدة ' + severity + '\u00A0من\u00A010.', 'and you rated it ' + severity + ' of 10.')
    : line('ومفيش تقييم للشدة.', 'and no severity was given.');
  return {
    level: 'routine',
    code: 'no-pattern',
    reason: line(
      'مفيش نمط إنذار من القايمة الثابتة اتطابق، ' + rated.ar
        + ' ده مش نتيجة سليمة: القايمة الثابتة مش بتمسك كل حاجة، ولو حاسس إن في حاجة غلط، اطلب رعاية على أي حال.',
      'No warning pattern from the fixed list matched, ' + rated.en
        + ' That is not a clean result: the fixed list cannot catch everything, and if anything feels wrong, seek care anyway.',
    ),
  };
}

// What the page adds under any disposition, because a rule layer is not a clinician either.
export function dispositionCaveat(level, lang = 'en') {
  const ar = lang === 'ar';
  if (level === 'routine') {
    return ar
      ? 'ده مش تشخيص. القايمة الثابتة مش بتمسك كل حاجة، ولو الحالة زادت أو قلقان، اطلب رعاية.'
      : 'This is not a diagnosis. The fixed list cannot catch everything, and if it gets worse or you are worried, seek care.';
  }
  return ar
    ? 'القرار ده مبني على الكلمات اللي كتبتها وعلى الأرقام اللي اخترتها، مش على فحص.'
    : 'This is based on the words you wrote and the numbers you chose, not on an examination.';
}
