// The exporter's question: does what I am sending, from where I am sending it, get the rate the
// destination prints for my origin?
//
// The importer asks what a shipment will cost and the inspector asks whether a declaration matches.
// This is the third job: the goods, the destination and the origin, and an answer about whether a
// preferential rate applies, which rate won, and what evidence the preference still needs. It reads
// the same answer the estimate does and reports the part that decides the origin - it does not
// price a shipment, because an exporter is not the one paying the duty.
//
// The rule that keeps this honest: a preference is never asserted from an origin typed into a box.
// The line's own coverage file decides which origins it lists, the agreement has to be one an
// instrument applies, and when any of that is unknown the answer says `cannot_say` with the reason
// rather than offering a rate that was never checked.

const COMPONENT_LABEL = { duty: 'duty', vat: 'VAT', excise: 'excise', levy: 'levy', fee: 'fee' };

/* The duty rows a line prints, as rates rather than money: this answer is about which rate applies,
 * not about an amount. */
function ratesOf(line) {
  const rows = Array.isArray(line && line.components) ? line.components : [];
  return rows
    .filter((c) => c && (c.component === 'duty' || COMPONENT_LABEL[c.component] === 'duty'))
    .map((c) => ({
      rate_text: c.rate_text ?? null,
      rate_percent: c.rate_percent ?? null,
      origin_scope: c.origin_scope ?? null,
      condition_ar: c.condition_ar ?? null,
    }));
}

export function originAnswer(answer, given = {}) {
  if (!answer || answer.ok !== true) {
    return {
      verdict: 'cannot_say',
      why: (answer && answer.error && answer.error.code) || 'engine_refused',
      message: (answer && answer.error && answer.error.message) || 'The line could not be read from the published schedule.',
    };
  }
  if (answer.needs_choice) {
    return {
      verdict: 'cannot_say',
      why: 'needs_choice',
      message: answer.message || 'Several published lines fit the goods. Pick the one that is the goods.',
      candidates: answer.candidates || [],
    };
  }
  const verdicts = Array.isArray(answer.agreements) ? answer.agreements : [];
  const dutyChoice = answer.duty_choice || null;
  const rates = ratesOf(answer.line);
  const origin = String(given.origin || '').trim().toUpperCase() || null;

  /* What the answer rests on. A preference is applied only when the coverage file lists this origin
   * for that agreement and the agreement is one an instrument applies; everything else is either a
   * refusal with a reason or a plain "no preference on this line". */
  /* The coverage file's own states, not an invented one. `verdictFor` answers full,
   * partial, staged, none, not_party, unmapped, gatt, unverified_agreement or no_agreement;
   * reading for a state called "applied" meant no real row ever qualified, and every
   * Egyptian line that prints a preferential rate was announced as printing none. */
  const APPLIED = new Set(['full', 'applied']);
  const applied = verdicts.find((v) => v && APPLIED.has(v.state));
  // Keep the known coverage outcomes separate from unknown or unverified
  // evidence. An uncertain row cannot establish a negative qualification.
  const NOT_FULL = new Set(['not_party', 'none', 'partial', 'staged']);
  const blocking = verdicts.filter((v) => v && NOT_FULL.has(v.state));
  const uncertain = verdicts.filter((v) => v && v.state && !APPLIED.has(v.state) && !NOT_FULL.has(v.state) && v.state !== 'no_agreement');
  /* Whether the line prints a preference at all is read from the line, not from the
   * verdict list: an ordinary row carries "as-published" in its scope, and every other
   * scope on a duty row is a rate printed for a named origin or agreement. */
  const ORDINARY_SCOPE = /^(as-published|most-favoured-nation|most-favored-nation|normal-trade-relations|general-tariff)$/i;
  const printsPreference = rates.some((r) => r && r.origin_scope && !ORDINARY_SCOPE.test(String(r.origin_scope).trim()));

  /* A line with no agreement rows at all prints no preference, whatever the origin. Reading the
   * scope string instead was wrong: an ordinary row carries "as-published" there, which is not a
   * preference and was being taken for one, so a plain line answered `cannot_say` when the true
   * answer was "this line prints no preferential rate". The engine reports an agreement only when
   * the line carries an agreement row, so its own list is the signal. */
  let verdict;
  if (applied) verdict = 'qualifies';
  else if (uncertain.length) verdict = 'cannot_say';
  else if (blocking.length) verdict = 'does_not_qualify';
  else if (!printsPreference) verdict = 'no_preference_printed';
  else verdict = 'cannot_say';

  return {
    verdict,
    origin,
    jurisdiction: answer.jurisdiction || null,
    line: answer.line || null,
    rates,
    duty_choice: dutyChoice,
    agreements: verdicts.map((v) => ({
      agreement: v.agreement || v.name_ar || null,
      state: v.state || null,
      why: v.why || null,
    })),
    /* The one sentence a page can print without re-deriving anything. */
    message: verdict === 'qualifies'
      ? 'The published line carries a preferential rate for this origin, and the coverage file lists it.'
      : verdict === 'does_not_qualify'
        ? (blocking[0] && blocking[0].why) || 'A preferential rate on this line does not apply to this origin.'
        : verdict === 'no_preference_printed'
          ? 'This line prints one rate and no agreement row, so there is no preference to show for any origin.'
          : (uncertain[0] && uncertain[0].why) || 'This line prints a preferential rate, and whether it applies to this origin could not be settled from the coverage file.',
    /* The sentence a page prints where it would otherwise show an empty list. A dash
     * under a heading reads as missing data; this says what the file holds. */
    coverage_sentence: verdicts.length ? null
      : (printsPreference
        ? 'The line prints a preferential rate and no agreement row came back for it, so nothing is shown under the coverage file.'
        : 'This line prints one rate and no agreement row, so there is no preference to show for any origin.'),
    as_of: answer.as_of || null,
    note: 'A reading of the published rate and the origin the line prints. It is not an origin ruling and it does not certify where the goods were made.',
  };
}
