// One request in, one labelled answer out.
//
// The rule this file exists to keep: no number without its line, every component
// shown with a category name and the authority's own Arabic label, and
// everything that was not applied or not included said out loud.

import { quote, rateSummary } from './calc.mjs';
import { conditionsOf } from './conditions.mjs';
import { auComponents, AU_SOURCES } from './jurisdictions.mjs';

const money = (n, currency = 'EGP') =>
  `${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;

const pct = (bps) => (bps == null ? null : `${(bps / 100).toFixed(bps % 100 === 0 ? 0 : 1)}%`);

/* The authority's own Arabic label inside one of our English sentences.
   Without this the bidi algorithm reorders the sentence around the label and a
   reader sees "30 :ضريبة الوارد%" and cannot tell whether 30 is the rate or part
   of the label. Every Arabic run is wrapped in U+2067/U+2069 (right-to-left
   isolate), which keeps its direction to itself and leaves the English order
   untouched. Plain characters, not markup, so the same string reads correctly in
   a paragraph, a list item, a copied line and the worksheet. */
const ARABIC = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/;
const SEPARATOR = /[:;,.]+$/;
export function isolateArabic(text) {
  const parts = String(text == null ? '' : text).split(/(\s+)/);
  const isSpace = (s) => /^\s+$/.test(s);
  const hasArabic = (s) => ARABIC.test(s);
  // A token with no letters and no digits: a "+", a dash, a comma on its own. It
  // sits inside an Arabic run rather than splitting it, or the two halves would
  // be laid out left to right around it.
  const isNeutral = (s) => !/[\p{L}\p{N}]/u.test(s);
  const firstArabic = (s) => s.search(ARABIC);
  const lastArabic = (s) => {
    let at = -1;
    for (const m of s.matchAll(new RegExp(ARABIC.source, 'g'))) at = m.index;
    return at;
  };
  const out = [];
  let i = 0;
  while (i < parts.length) {
    const part = parts[i];
    if (!part) { i += 1; continue; }
    if (isSpace(part) || !hasArabic(part)) { out.push(part); i += 1; continue; }
    // Grow the run across neutral tokens and the spaces between them.
    let last = i;
    for (;;) {
      const gap = parts[last + 1];
      const next = parts[last + 2];
      if (gap && isSpace(gap) && next && (hasArabic(next) || isNeutral(next))) { last += 2; continue; }
      break;
    }
    const head = parts[i];
    const tail = parts[last];
    // Only our own separators (: ; , .) come out of the run. A bracket or a
    // percent sign that belongs to the publisher's wording stays inside it, or
    // an opening bracket ends up on the wrong side of the Arabic it wraps.
    const rawLead = head.slice(0, firstArabic(head));
    const lead = /^[:;,.]+$/.test(rawLead) ? rawLead : '';
    const afterTail = tail.slice(lastArabic(tail) + 1);
    const trailMatch = SEPARATOR.exec(afterTail);
    const trail = trailMatch && trailMatch[0] === afterTail ? afterTail : '';
    const middle = parts.slice(i, last + 1).map((piece, at) => {
      if (at === 0) return piece.slice(lead.length);
      if (at === last - i) return trail ? piece.slice(0, lastArabic(piece) + 1) : piece;
      return piece;
    });
    out.push(lead + '\u2067' + middle.join('') + '\u2069' + trail);
    i = last + 1;
  }
  return out.join('');
}

function componentsOf(line) {
  return Array.isArray(line.components) && line.components.length
    ? line.components
    : [line.duty && { ...line.duty, component: 'duty' }, line.vat && { ...line.vat, component: 'vat' }].filter(Boolean);
}

export function describeLine(line) {
  const components = componentsOf(line);
  const retrieved = components.length > 0 && components.every(c => /no per-line effective date/i.test(c.eligibility_note || ''));
  return {
    code: line.code,
    hs6: line.hs6,
    /* The field is named for Egypt's schedule, which prints Arabic. A market printed in
       English carries its line text in `en`, and that is what the card shows there. */
    description_ar: line.ar || line.en || '',
    citation: line.citation,
    citation_ar: line.citation_ar || null,
    effective_from: retrieved ? null : line.effective_from,
    ...(retrieved ? { retrieved_on: line.effective_from } : {}),
    components: components.map((c) => ({
      component: c.component,
      rate_text: c.raw ?? c.raw_rate_text ?? null,
      rate_percent: pct(c.rate_bps),
      origin_scope: c.origin_scope ?? c.scope ?? null,
      eligibility_note: c.eligibility_note ?? null,
      // What selects this row when the line prints more than one rate for the
      // same component, and the condition the authority attaches to it.
      selector: c.selector ?? null,
      kind: c.kind ?? 'rate',
      condition_ar: c.condition_ar ?? null,
      requires_input: c.requires_input || [],
    })),
  };
}

// The base a charge was worked out on, said in words. Each one is the base the
// store states for that row, so a levy on the value plus duty plus VAT says so
// rather than being rounded down to "on the value plus duty".
const BASE_WORDS = {
  customs_value: 'on the customs value',
  value_plus_duty: 'on the value plus duty',
  au_taxable_importation: 'on Australian customs value plus overseas transport, insurance and duty',
  value_plus_vat: 'on the value plus VAT',
  value_plus_duty_plus_vat: 'on the value plus duty plus VAT',
  value_plus_duty_by_statute: 'on the value plus duty, the base the VAT law sets',
  stated_on_the_line: 'on the value plus duty, as the line prints it',
  zero_rate: 'no base needed, the rate is zero',
};

function nameOf(c) {
  return c.label_ar ? `${c.category_en} — ${c.label_ar}` : c.category_en;
}

/* The rate as it can be printed. Some components arrive with a rate in basis
   points and no printed text (the state development levy is one), and "null" in
   front of a real amount reads like a missing number rather than a rate we have. */
function rateWords(c) {
  if (c.rate_text != null && String(c.rate_text).trim() !== '') return c.rate_text;
  if (c.percent != null) return `${c.percent}%`;
  if (c.per_unit) return `${c.per_unit.amount} ${c.per_unit.currency} per ${c.per_unit.unit}`;
  return 'the published rate';
}

function breakdownOf(q) {
  return q.components.map((c) => {
    const name = nameOf(c);
    const rate = rateWords(c);
    if (c.status === 'not_applied') return isolateArabic(`${name}: ${rate} — not applied (${c.reason})`);
    if (c.status === 'minimum_rule_unresolved') return isolateArabic(`${name}: ${rate} — not priced (${c.reason})`);
    if (c.status === 'base_not_stated') return isolateArabic(`${name}: ${rate} — not worked out (the authority states no base for this charge)`);
    if (c.amount == null) return isolateArabic(`${name}: ${rate} — not worked out (${c.status === 'needs_quantity' ? 'a quantity is needed' : 'not a percentage of the value'})`);
    if (c.per_unit) return isolateArabic(`${name}: ${rate} × ${c.quantity} = ${money(c.amount, q.currency)}`);
    const base = BASE_WORDS[c.base_state]
      || (c.base_includes_duty ? 'on the value plus duty' : 'on the customs value');
    return isolateArabic(`${name}: ${rate} ${base} ${money(c.base, q.currency)} = ${money(c.amount, q.currency)}`);
  });
}

function headline(line, q) {
  const head = `Line ${line.code}`;
  if (q.minimum_rule_unresolved) return isolateArabic(`${head}: published minimum charge rule unverified; no total is calculated. ${q.minimum_rules.map(r => r.rate_text).filter(Boolean).join('; ')}`);
  if (!q.components.some((c) => c.status === 'applied')) {
    return isolateArabic(`${head} is the line, but no rate on it can be worked out from a value.`);
  }
  if (q.missing.length) {
    const what = q.missing.map((m) => `${nameOf(m).toLowerCase()} (${m.needs || m.reason})`).join(', ');
    return isolateArabic(`${head}: ${money(q.total_charges, q.currency)} worked out so far, but ${what} cannot be priced from what you gave.`);
  }
  /* The number is an estimate of what the published rates take, not an
     assessment. Saying so in the headline, with the first reason it is not
     confirmed, is Mina's criterion and it stays until a confirmation is recorded
     per line. */
  const why = (q.provisional_reasons && q.provisional_reasons[0]) || 'no confirmation from the authority or a professional is recorded for this line';
  return isolateArabic(`Provisional estimate for line ${line.code}: ${money(q.total_charges, q.currency)} on a customs value of ` +
    `${money(q.customs_value, q.currency)} (${q.total_percent_of_customs_value}%). Not a confirmed amount: ${why}.`);
}

function rateHeadline(line, rates) {
  if (rates.minimum_rule_unresolved) return isolateArabic(`Line ${line.code}: published minimum charge rule unverified; no total is calculated. ${rates.parts.map(p => [p.category_en, p.rate_text ?? (p.percent != null ? p.percent + '%' : '')].join(' ')).join('; ')}`);
  if (!rates.parts.length) return `Line ${line.code}. No rate on it can be expressed as a percentage of the value.`;
  const list = rates.parts
    .map((p) => `${p.category_en}${p.label_ar ? ` (${p.label_ar})` : ''} ${p.percent == null ? (p.rate_text || 'not a percentage') : p.percent + '%'}${p.applied ? '' : ' [not applied]'}`)
    .join(', ');
  /* No second percentage here. The rate block covers duty and VAT only, and the
     priced answer covers every charge on the line, so the two printed different
     numbers for the same thing and a reader could not tell which one the money
     followed. The one percentage is the priced answer's own. */
  return isolateArabic(`Line ${line.code}: ${list}.`);
}

/* Two countries publish a duty rate and nothing else we can turn into a landed cost: the
   United States adds a state and local sales tax that varies by address, and the European
   Union adds a VAT that varies by member state. Canada adds a federal goods and services tax
   and a provincial one. For those, the honest answer is the rate the line prints, with the
   components named and the taxes this page cannot compute listed as excluded. A number that
   leaves out a tax the reader will pay is worse than no number. */
function buildRateOnlyAnswer({ line, classification, read, jurisdiction, asOf = null, agreements = null, treatment = null }) {
  /* An agreement rate is resolved the same way here as in the priced answer: a reader who names
     an agreement must not get the ordinary rate because the country happens to be rate-only. */
  const rates = rateSummary(line, { agreements, treatment });
  const namedTreatmentApplied = Boolean(treatment) && rates.parts.some((p) => p.applied
    && String(p.origin_scope || '').trim().toUpperCase() === String(treatment).trim().toUpperCase());
  const name = { US: 'the United States', EU: 'the European Union', CA: 'Canada', GB: 'the United Kingdom' }[jurisdiction]
    || jurisdiction;
  return {
    jurisdiction,
    label: 'Published rate',
    provisional: true,
    priced: false,
    value: { kind: 'none' },
    conditions: { line_state: 'complete', included: [], excluded: [], conditional: [], exemptions: [], requires_input: [] },
    as_of: asOf || line.effective_from || null,
    read: read || null,
    classification,
    line: describeLine ? describeLine(line) : null,
    rates,
    estimate: null,
    fx: null,
    breakdown: [],
    covers: 'This is the rate the line publishes. It is not a landed cost: this page does not compute the taxes ' + name + ' adds at import, so no total is shown.',
    excludes: [
      `the consumption tax ${name} charges at import, which this page does not compute`,
      'anti-dumping and countervailing duties, which come by decree rather than on the line',
      'clearance, storage and broker charges',
    ],
    /* One number for one question. Listing every column put "Import duty 35%, Import duty
       Free" over a line whose answer is Free, and a reader took the first number as the
       answer. Only the rate that applies is named; when none applies the parts are listed,
       because then there is nothing to choose between. */
    headline: `Line ${line.code}: ${(rates.parts.filter((p) => p.applied).length ? rates.parts.filter((p) => p.applied) : rates.parts).map((p) => {
      const pct = p.percent == null ? (p.rate_text || 'not a percentage') : p.percent + '%';
      /* The agreement a rate comes under is part of the answer: "Free under UST" is not the
         same statement as "Free", and the ordinary column names are not agreements. */
      const scope = String(p.origin_scope || '').trim();
      const ordinary = ['', 'general-tariff', 'most-favoured-nation', 'as-published', 'mfn'];
      const under = scope && ordinary.indexOf(scope.toLowerCase()) === -1 ? ` under ${scope}` : '';
      return `${p.category_en} ${pct}${under}`;
    }).join(', ')}.`,
    assumptions: [
      'The rate is the one printed against this line by the authority named beside it.',
      /* The sentence may only say the agreement's rate is the one shown when it is. A
         treatment the line prints no rate for leaves the ordinary rate in place, and saying
         otherwise would be a wrong sentence on a right number. */
      treatment && namedTreatmentApplied
        ? `The ${treatment} rate is the one shown because you named ${treatment}. It still needs evidence of origin at the border; without it the ordinary rate applies.`
        : treatment
          ? `${treatment} prints no rate for this line, so the ordinary rate is the one shown.`
          : 'A preferential rate needs evidence of origin before it applies; until then the ordinary rate is the one shown.',
    ],
    notes: [
      'This is the published rate, not an assessment. The declaration and the border officer decide the amount.',
      'No total is computed for this country: the taxes it adds at import vary by place and this page does not hold them.',
    ],
  };
}

/* Australia, where the tariff is not the whole bill. Duty is on the line; GST and
   the import processing charge come from a statute and a fees table, and each is
   named with its own source and date. Wine and luxury cars carry a tax the line
   cannot tell you about, so those refuse a total instead of computing one that
   is quietly wrong. */
function buildAuAnswer({ line, values, classification, read, asOf = null, fx = null }) {
  const hasValues = values && ['invoice', 'freight', 'insurance'].some((k) => Number(values[k]) > 0);
  // The invoice field must represent the adjusted goods value at place of export.
  // Overseas transport/insurance must be separate, not already in that value.
  // The single-line input also assumes that line represents the entire consignment.
  const consignmentValue = values ? Number(values.invoice || 0) : 0;
  const { components, uncertain } = auComponents(line, { consignmentValue });
  const hasDuty = components.some((c) => c.component === 'duty');
  const priced = hasValues && consignmentValue > 1000 && hasDuty && uncertain.length === 0
    ? quote({ ...line, components }, { ...(values || {}), currency: 'AUD', jurisdiction: 'AU' })
    : null;
  const rates = rateSummary({ ...line, components }, {});

  const excludes = [
    'wine equalisation tax (29%), which applies to wine and cannot be told from the tariff line',
    'luxury car tax (33%), which applies to passenger cars above a threshold that changes',
    'anti-dumping and countervailing duties, which come by decree rather than on the line',
    'documentary lodgement IPC (A$90 or A$192), warehouse declarations and concessions; electronic N10 IPC only is included',
    'biosecurity Full Import Declaration charges (A$48 air or A$71 sea for customs value above A$1,000); cargo channel is unknown, not included',
    'GST-free or concessional treatment, low-value point-of-sale GST, other applicable statutory charges',
    'clearance, storage and broker charges',
  ];
  if (priced) {
    // Do not present a subtotal as the whole landed cost, since declaration
    // type, channel, exemptions and other charges are not known.
    priced.partial_landed_total = priced.landed_total;
    priced.landed_total = null;
    priced.complete = false;
    priced.total_kind = 'partial_standard_electronic_subtotal';
    priced.covers = 'Conditional subtotal only: ordinary duty, standard taxable-importation GST and electronic N10 IPC. Transport and insurance are separate from the assumed customs value. This is not a full landed total.';
    priced.excludes = excludes;
    priced.not_included = excludes;
    priced.missing.push({ component: 'declaration_and_channel', category_en: 'Declaration and cargo-channel charges', reason: 'documentary IPC and applicable biosecurity charges are not determined from this input' });
  }
  const notes = [
    priced ? priced.covers : 'This covers published rates only. No monetary total is computed.',
    'The line above is the one this answer was worked out from. If the line is wrong, the duty is wrong.',
    'This is a conditional standard-rate illustration, not an assessment. The declaration and the border officer decide the amount.',
    'Input assumption: invoice means adjusted goods customs value at place of export (often FOB), freight and insurance are separate overseas costs; one line represents the full consignment. Exemptions, special valuation and tax status are not determined.',
  ];
  for (const u of uncertain) notes.unshift(`No total is computed for this line: ${u.why}.`);
  if (hasValues && !(consignmentValue > 0)) notes.unshift('No total: provide adjusted customs value, not freight or insurance alone.');
  else if (hasValues && consignmentValue <= 1000) notes.unshift('No total: goods valued at A$1,000 or less generally do not incur border duty/GST; low-value vendor GST and alcohol/tobacco exceptions need separate facts. See ' + AU_SOURCES.low_value.url);
  if (hasValues && !hasDuty) notes.unshift('No total: the ordinary duty rate is not available for this line.');

  const COMPONENT_NAME = {
    duty: 'Import duty',
    vat: 'Goods and services tax',
    fixed_charge: 'Import processing charge',
  };
  const sources = components
    .filter((c) => c.legal_citation)
    .map((c) => ({
      component: c.component,
      name_en: COMPONENT_NAME[c.component] || c.component,
      citation: c.legal_citation,
      effective_from: c.effective_from || null,
      note: c.source_note || null,
      rate_bps: c.rate_bps ?? null,
      amount: c.amount_minor != null ? c.amount_minor / 100 : null,
    }));

  return {
    jurisdiction: 'AU',
    sources,
    label: priced ? 'Provisional partial estimate' : 'Published rates only',
    provisional: true,
    value: { kind: hasValues ? 'you' : 'none' },
    conditions: { line_state: priced ? 'partial' : 'rate_only', included: [], excluded: [], conditional: [], exemptions: [], requires_input: [] },
    as_of: asOf || line.effective_from,
    read: read || null,
    classification,
    line: describeLine ? describeLine(line) : null,
    rates,
    estimate: priced,
    fx,
    breakdown: priced ? breakdownOf(priced) : [],
    covers: priced ? priced.covers : null,
    excludes,
    headline: priced ? `Line ${line.code}: conditional electronic-lodgement charge subtotal ${money(priced.total_charges, 'AUD')}. Not a full landed total; declaration and cargo-channel charges remain unknown.` : `Line ${line.code}. No total is computed for this line.`,
    assumptions: [
      `Duty is calculated on the adjusted goods value at place of export, excluding separate overseas freight and insurance. Source: ${AU_SOURCES.valuation.url}`,
      `Standard GST is 10% of the customs value plus overseas freight and insurance plus duty (and applicable WET, not computed here). Source: ${AU_SOURCES.gst.url}`,
      `Electronic N10 import processing charge uses the full consignment customs value; documentary and biosecurity charges are excluded because cargo channel and lodgement method are unknown. Source: ${AU_SOURCES.ipc.url}`,
      'Wine equalisation tax and luxury car tax are not computed here, and a line that may carry one is not given a total.',
    ],
    notes,
  };
}

export function buildAnswer({ line, values, classification, read, jurisdiction = 'EG', asOf = null, origin = null, treatment = null, fx = null, valueFrom = null, agreements = null, engineCapacityCc = null }) {
  /* Australia is the second country whose whole landed cost this site computes:
     duty from the line, GST and the import processing charge from their own
     statutes. Everything Egypt does is unchanged below. */
  if (jurisdiction === 'AU') return buildAuAnswer({ line, values, classification, read, asOf, fx });
  if (jurisdiction === 'GB' || jurisdiction === 'CA' || jurisdiction === 'US' || jurisdiction === 'EU') {
    return buildRateOnlyAnswer({ line, classification, read, jurisdiction, asOf, agreements, treatment });
  }
  const rates = rateSummary(line, { origin, treatment, agreements, engine_capacity_cc: engineCapacityCc });
  const hasValues = values && ['invoice', 'freight', 'insurance'].some((k) => Number(values[k]) > 0);
  const q = hasValues || values?.quantity
    ? quote(line, { ...(values || {}), origin, treatment, agreements, engine_capacity_cc: engineCapacityCc })
    : null;
  /* The agreement verdicts are not a price, and a reader who gave no value still asked which
   * rate applies to their origin. Reading them off the priced answer alone meant the exporter's
   * page - which prices nothing, by design - never received one: every origin came back with an
   * empty agreement list and the page could only say it could not be settled. So the same line
   * is read for its verdicts when there is no price to show. */
  const qAgreements = q || (agreements && origin
    ? quote(line, { origin, treatment, agreements, engine_capacity_cc: engineCapacityCc })
    : null);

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
    fx
      ? `The invoice, freight and insurance were given in ${fx.base} and converted to EGP at 1 ${fx.base} = ${fx.rate} EGP, the reference rate dated ${fx.as_of || 'no date given'} from ${fx.source ? fx.source.name : 'a rate source'}. The customs value below is the converted figure.`
      : 'The customs value is invoice plus freight plus insurance, in EGP, as given.',
    'Personal versus commercial import regime is not decided here; the schedule rate is the same either way, the treatment is not.',
  ];
  if (fx) {
    assumptions.push('A declaration does not use a reference rate: the authority sets the rate that applies on the declaration date, so the declared value and the duty on it can differ from these. The rate above says when it was published, so you can see how far it is from the day you declare.');
  }
  if (q && q.quantity) assumptions.push(`Per-unit charges use the quantity you gave (${q.quantity}).`);
  /* A banded charge says which band it took and where the capacity came from, so
     the number can be argued with rather than taken. */
  const banded = q && Array.isArray(q.components) ? q.components.find((c) => c.band) : null;
  if (banded) {
    assumptions.push(`The engine size ${banded.band.engine_capacity_cc} cc was read from what you typed, and the ${nameOf(banded)} is the ${banded.band.words} band of ${banded.band.citation}.`);
  }

  const conditions = conditionsOf(line);
  if (rates.minimum_rule_unresolved) conditions.line_state = 'conditional';

  /* An agreement rate is only half an answer. Which rate won, and why, belongs
     in the answer itself: the UK agreement's own guidance says the ordinary rate
     is sometimes lower, and a reader who is told "preferential" without that
     comparison has been told the wrong number in the wrong direction. */
  const agreementNotes = [];
  const verdictsOut = (qAgreements && Array.isArray(qAgreements.agreement_verdicts)) ? qAgreements.agreement_verdicts : [];
  if (qAgreements && qAgreements.duty_choice && qAgreements.duty_choice.verdict) {
    agreementNotes.push(`Duty rate: ${qAgreements.duty_choice.why}.`);
  }
  for (const v of verdictsOut) {
    if (v.state === 'not_party' && v.why) agreementNotes.push(`${v.why}.`);
    else if (v.state === 'staged' || v.state === 'partial') {
      agreementNotes.push(`${v.name_ar || v.agreement}: ${v.why}. The ordinary rate is shown instead.`);
    } else if (v.state === 'unverified_agreement' && v.why) agreementNotes.push(`${v.agreement}: ${v.why}.`);
    else if (v.state === 'unmapped' && v.why) agreementNotes.push(`${v.why}.`);
  }
  if (verdictsOut.some((v) => v.unverified_wording)) {
    agreementNotes.push('The Arabic name of one agreement is a translation, not a wording taken from an Egyptian notice.');
  }

  return {
    jurisdiction,
    label: rates.minimum_rule_unresolved ? 'Published rates only' : 'Provisional estimate',
    /* The engine size read from what the person wrote, when there was one. It is
       reported even before a value is given, because the page must not ask for a
       capacity the sentence already carried. */
    engine_capacity_cc: engineCapacityCc || null,
    /* Which duty rate was applied and what the coverage file said about the
       origin. Empty when the line carries no agreement row. */
    duty_choice: (qAgreements && qAgreements.duty_choice) || null,
    agreements: verdictsOut,
    provisional: true,
    /* Where the customs value came from: what the person typed, a price read off
       a page, or nothing. The page shows this beside the read block, because a
       price that became the value without being said is a silent transfer. */
    value: valueFrom || { kind: hasValues ? 'you' : 'none' },
    conditions,
    as_of: asOf || line.effective_from,
    read: read || null,
    classification,
    line: describeLine(line),
    rates,
    estimate: q,
    fx,
    breakdown: q ? breakdownOf(q) : [],
    covers: q ? q.covers : null,
    excludes: q ? q.excludes : null,
    headline: q ? headline(line, q) : rateHeadline(line, rates),
    assumptions: assumptions.map(isolateArabic),
    notes: [...notes, ...agreementNotes].map(isolateArabic),
  };
}
