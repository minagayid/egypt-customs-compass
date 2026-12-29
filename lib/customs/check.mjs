// The inspector's question: does the duty on this declaration match the published rate?
//
// The page already prices a shipment for an importer. This is the other job: someone hands you a
// declared line, a declared value and the duty that was charged, and you ask whether the published
// schedule gives that number. So the answer is a verdict, not a price, and every part of it says
// what it was compared against.
//
// What it will not do: call a difference a fraud, guess a line, or compare a number with nothing.
// When the market publishes a rate but no total, when the line could not be read, or when the
// published line needs something the declaration did not give, the verdict is `cannot_check` and
// the answer says why. A check that answers "fine" without comparing anything is worse than no
// check at all.

/* The duty lines of a priced answer, added up. Only components the engine actually worked out
 * count: a rate that was not applied, or one that needs a quantity the caller did not give, is not
 * a number the declaration can be checked against. */
export function declaredDutyFrom(answer) {
  const q = answer && answer.estimate;
  if (!q || !Array.isArray(q.components)) {
    return { ok: false, why: 'no_total', message: 'This market publishes a rate but no total, so there is no duty to compare against.' };
  }
  const currency = q.currency || 'EGP';
  // Match the calculator's duty-slot category names; the existing comparison
  // sums only explicit duty rows, so another active duty slot must not be omitted.
  const dutySlots = new Set(['duty', 'preferential', 'tariff-preference', 'preferential-tariff-quota']);
  const dutyRows = q.components.filter((c) => c && dutySlots.has(c.component));
  const knownAmount = (c) => typeof c.amount === 'number' && Number.isFinite(c.amount);
  const applied = dutyRows.filter((c) => c.component === 'duty' && c.status === 'applied' && knownAmount(c));
  if (!applied.length) {
    const missing = (q.missing || []).map((m) => (m && (m.needs || m.reason)) || '').filter(Boolean);
    return {
      ok: false,
      why: 'no_duty',
      currency,
      message: missing.length
        ? `The published line cannot be worked out from what the declaration gives: ${missing.join(', ')}.`
        : 'The published line carries no duty that can be worked out from a value.',
      needs: missing,
    };
  }
  // A subtotal is not a complete duty. Do not compare it if a necessary
  // duty component or its printed minimum remains unresolved.
  const dutyMissing = (q.missing || []).filter((m) => m && typeof m === 'object' && dutySlots.has(m.component));
  const unresolvedDuty = dutyRows.some((c) => c.status !== 'not_applied' && (c.component !== 'duty' || c.status !== 'applied' || !knownAmount(c)));
  if (q.minimum_rule_unresolved === true || dutyMissing.length || unresolvedDuty) {
    return {
      ok: false, why: 'incomplete_duty', currency,
      message: 'The published duty is incomplete, so the declared amount cannot be compared.',
      needs: dutyMissing.map((m) => m.needs || m.reason || '').filter(Boolean),
    };
  }
  const amount = Math.round(applied.reduce((sum, c) => sum + Number(c.amount), 0) * 100) / 100;
  return {
    ok: true,
    amount,
    currency,
    parts: applied.map((c) => ({
      name: c.name || c.component,
      rate_text: c.rate_text || null,
      base: Number.isFinite(Number(c.base)) ? Number(c.base) : null,
      amount: Math.round(Number(c.amount) * 100) / 100,
    })),
    customs_value: Number.isFinite(Number(q.customs_value)) ? Number(q.customs_value) : null,
  };
}

/* A verdict, with the tolerance it used written into it. One percent or one unit of the currency,
 * whichever is larger: a declaration rounded to the pound against a rate applied to a value in
 * piastres will differ in small change, and calling that a discrepancy teaches the reader to
 * ignore the verdict. The number travels back so the page can print it rather than describe it. */
export const TOLERANCE = Object.freeze({ percent: 1, absolute: 1 });

export function verdictOf({ expected, declared, currency = 'EGP', tolerance = TOLERANCE }) {
  /* Number(null) is 0 and Number('') is 0, so an absent amount would compare as a declared duty of
   * zero and come back as a real difference. A missing amount is not a number here. */
  const num = (v) => (v === null || v === undefined || v === '' || typeof v === 'boolean' || Array.isArray(v) ? NaN : Number(v));
  const exp = num(expected);
  const dec = num(declared);
  if (!Number.isFinite(exp) || !Number.isFinite(dec)) {
    return { verdict: 'cannot_check', why: 'not_a_number', message: 'The declared duty and the published duty both have to be numbers.' };
  }
  if (dec < 0) {
    return { verdict: 'cannot_check', why: 'negative', message: 'A duty below zero is not a declaration; give the amount that was charged.' };
  }
  const limit = Math.max(Number(tolerance.absolute) || 0, Math.abs(exp) * (Number(tolerance.percent) || 0) / 100);
  const difference = Math.round((dec - exp) * 100) / 100;
  const within = Math.abs(difference) <= limit + 1e-9;
  return {
    verdict: within ? 'match' : 'differs',
    currency,
    expected: Math.round(exp * 100) / 100,
    declared: Math.round(dec * 100) / 100,
    difference,
    direction: within ? 'none' : (difference > 0 ? 'over' : 'under'),
    tolerance: { percent: Number(tolerance.percent), absolute: Number(tolerance.absolute), amount: Math.round(limit * 100) / 100, currency },
    message: within
      ? `The declared duty is within ${Math.round(limit * 100) / 100} ${currency} of what the published line gives.`
      : `The declared duty is ${Math.abs(difference).toFixed(2)} ${currency} ${difference > 0 ? 'above' : 'below'} what the published line gives, which is outside ${Math.round(limit * 100) / 100} ${currency}.`,
  };
}

/* The whole answer, from an estimate the engine produced. Kept pure so every branch is a test
 * rather than a page. */
export function checkDeclaration(answer, declaredDuty) {
  const expected = declaredDutyFrom(answer);
  if (!expected.ok) {
    return { verdict: 'cannot_check', why: expected.why, message: expected.message, needs: expected.needs || [] };
  }
  const verdict = verdictOf({ expected: expected.amount, declared: declaredDuty, currency: expected.currency });
  return { ...verdict, expected_parts: expected.parts, customs_value: expected.customs_value };
}
