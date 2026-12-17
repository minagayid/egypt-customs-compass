// One request in, one labelled answer out.
//
// The rule this file exists to keep: no number without its line, every component
// shown with a category name and the authority's own Arabic label, and
// everything that was not applied or not included said out loud.

import { quote, rateSummary } from './calc.mjs';

const money = (n, currency = 'EGP') =>
  `${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;

const pct = (bps) => (bps == null ? null : `${(bps / 100).toFixed(bps % 100 === 0 ? 0 : 1)}%`);

function componentsOf(line) {
  return Array.isArray(line.components) && line.components.length
    ? line.components
    : [line.duty && { ...line.duty, component: 'duty' }, line.vat && { ...line.vat, component: 'vat' }].filter(Boolean);
}

export function describeLine(line) {
  return {
    code: line.code,
    hs6: line.hs6,
    description_ar: line.ar,
    citation: line.citation,
    effective_from: line.effective_from,
    components: componentsOf(line).map((c) => ({
      component: c.component,
      rate_text: c.raw ?? c.raw_rate_text ?? null,
      rate_percent: pct(c.rate_bps),
      origin_scope: c.origin_scope ?? c.scope ?? null,
      eligibility_note: c.eligibility_note ?? null,
    })),
  };
}

function nameOf(c) {
  return c.label_ar ? `${c.category_en} — ${c.label_ar}` : c.category_en;
}

function breakdownOf(q) {
  return q.components.map((c) => {
    const name = nameOf(c);
    if (c.status === 'not_applied') return `${name}: ${c.rate_text || 'no rate printed'} — not applied (${c.reason})`;
    if (c.status === 'base_not_stated') return `${name}: ${c.rate_text || 'no rate printed'} — not worked out (the authority states no base for this charge)`;
    if (c.amount == null) return `${name}: ${c.rate_text || 'no rate printed'} — not worked out (${c.status === 'needs_quantity' ? 'a quantity is needed' : 'not a percentage of the value'})`;
    if (c.per_unit) return `${name}: ${c.rate_text} × ${c.quantity} = ${money(c.amount, q.currency)}`;
    const base = c.base_includes_duty ? 'on the value plus duty' : 'on the customs value';
    return `${name}: ${c.rate_text} ${base} ${money(c.base, q.currency)} = ${money(c.amount, q.currency)}`;
  });
}

function headline(line, q) {
  const head = `Line ${line.code}`;
  if (!q.components.some((c) => c.status === 'applied')) {
    return `${head} is the line, but no rate on it can be worked out from a value.`;
  }
  if (q.missing.length) {
    const what = q.missing.map((m) => `${nameOf(m).toLowerCase()} (${m.needs || m.reason})`).join(', ');
    return `${head}: ${money(q.total_charges, q.currency)} worked out so far, but ${what} cannot be priced from what you gave.`;
  }
  return `Estimated charges for line ${line.code}: ${money(q.total_charges, q.currency)} on a customs value of ` +
    `${money(q.customs_value, q.currency)} (${q.total_percent_of_customs_value}%).`;
}

function rateHeadline(line, rates) {
  if (!rates.parts.length) return `Line ${line.code}. No rate on it can be expressed as a percentage of the value.`;
  const list = rates.parts
    .map((p) => `${p.category_en}${p.label_ar ? ` (${p.label_ar})` : ''} ${p.percent == null ? (p.rate_text || 'not a percentage') : p.percent + '%'}${p.applied ? '' : ' [not applied]'}`)
    .join(', ');
  return `Line ${line.code}: ${list}.` + (rates.effective_percent != null
    ? ` Duty and VAT together take ${rates.effective_percent}% of the customs value (${rates.effective_formula}).`
    : '');
}

export function buildAnswer({ line, values, classification, read, jurisdiction = 'EG', asOf = null, origin = null }) {
  const rates = rateSummary(line, { origin });
  const hasValues = values && ['invoice', 'freight', 'insurance'].some((k) => Number(values[k]) > 0);
  const q = hasValues || values?.quantity
    ? quote(line, { ...(values || {}), origin })
    : null;

  const notes = [
    q ? q.covers : 'This covers the rates printed against the line only. It does not cover the levies and fees the authority attaches to the line in its instruction codes.',
    'The line above is the one this answer was worked out from. If the line is wrong, the duty is wrong.',
    'This is an estimate of the charges printed against the line, not an assessment. The declaration and the customs officer decide the amount.',
  ];
  if (q) {
    const notApplied = q.components.filter((c) => c.status === 'not_applied');
    if (notApplied.length) {
      notes.push('Not applied: ' + notApplied.map((c) => `${nameOf(c)} at ${c.rate_text} — ${c.reason}`).join('; ') + '.');
    }
  }
  if (classification && classification.status === 'ambiguous') {
    notes.unshift('More than one published line fits what you gave, and they carry different rates. The answer below is for the first one; the others are listed.');
  }

  const assumptions = [
    'The published rate for each component is used. A preferential rate is applied only when the origin you gave qualifies for it; otherwise the ordinary rate is used and the agreement rate is shown beside it.',
    'The line is the one the engine read; the classification is not an opinion from the authority.',
    'The customs value is invoice plus freight plus insurance, in EGP, as given.',
    'Personal versus commercial import regime is not decided here; the schedule rate is the same either way, the treatment is not.',
  ];
  if (q && q.quantity) assumptions.push(`Per-unit charges use the quantity you gave (${q.quantity}).`);

  return {
    jurisdiction,
    label: 'Estimate',
    as_of: asOf || line.effective_from,
    read: read || null,
    classification,
    line: describeLine(line),
    rates,
    estimate: q,
    breakdown: q ? breakdownOf(q) : [],
    covers: q ? q.covers : null,
    excludes: q ? q.excludes : null,
    headline: q ? headline(line, q) : rateHeadline(line, rates),
    assumptions,
    notes,
  };
}
