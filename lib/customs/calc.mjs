// The money. Everything here is arithmetic on published rates plus the values
// the person supplies; no rate is invented, no component is assumed, no levy is
// translated, and no agreement rate is applied to an origin the person did not
// give.
//
// A line carries several components. Each is shown with a category name in
// English and the authority's own Arabic label beside it, then its rate, then
// its amount. The order is fixed: duty, preferential duty where one applies,
// schedule tax, fixed charges, and VAT last, because VAT is charged on the rest
// and that ordering makes the arithmetic legible.
//
// The VAT line says what it is charged on. Where it says "من القيمة + ر.ض.جمركية"
// the base is the customs value plus the duty, which is why the effective
// percentage is higher than the sum of the two rates.

// Money rounds half up on the decimal, not on the binary float: 10.075 is
// 10.074999999999999289 in binary, so Math.round(n * 100) gave 10.07 while the
// page's rule says 10.08. The page and the engine must round the same way, or
// the same line prices differently in the two places it is worked out.
const round2 = (n) => {
  const v = Number(n);
  if (!Number.isFinite(v)) return v;
  const m = /^([0-9]+)(?:\.([0-9]+))?$/.exec(Math.abs(v).toFixed(6));
  let cents = Number(m[1]) * 100 + Number(((m[2] || '') + '00').slice(0, 2));
  if ((m[2] || '').length > 2 && Number((m[2] || '').charAt(2)) >= 5) cents += 1;
  return (v < 0 ? -cents : cents) / 100;
};

// Category names only. An individual levy is never translated: its Arabic label
// comes from the authority's row and is shown as printed.
const CATEGORY = {
  duty: { en: 'Import duty', order: 0 },
  preferential: { en: 'Preferential duty', order: 1 },
  'tariff-preference': { en: 'Preferential duty', order: 1 },
  'preferential-tariff-quota': { en: 'Preferential duty', order: 1 },
  table_tax: { en: 'Schedule tax', order: 2 },
  'table-tax': { en: 'Schedule tax', order: 2 },
  fixed_charge: { en: 'Fixed charge', order: 3 },
  'fixed-charge': { en: 'Fixed charge', order: 3 },
  vat: { en: 'VAT', order: 4 },
};

const categoryOf = (comp) => CATEGORY[comp.component] || { en: comp.component, order: 5 };
const isPreferential = (comp) => categoryOf(comp).order === 1;
const isDutySlot = (comp) => categoryOf(comp).order <= 1;

// A row whose selector is an origin agreement is a preferential rate whatever
// component name it arrives under. The store prints agreement duty rows as
// component 'duty' with regime 'preferential' and the agreement in origin_scope,
// so reading the component name alone made 509 lines look like they carried two
// duty rates with nothing to choose between them. The selector is the store's own
// answer to that question; this is where it is used.
const isAgreementRow = (c) => Boolean(c.selector) && (c.selector.by === 'origin' || c.selector.by === 'gatt');

// The older store puts a sentence about the reading date in eligibility_note.
// Only a real country list or an agreement note belongs in the answer.
function cleanNote(note) {
  const n = String(note || '').trim();
  if (!n) return null;
  const tokens = n.split(/[,;]/).map((t) => t.trim()).filter(Boolean);
  if (tokens.length && tokens.every((t) => /^[A-Z]{2,3}$/.test(t))) return n;
  if (/agreement|protocol|union|comesa|gatt|efta|gstp/i.test(n) && n.length <= 120) return n;
  return null;
}

// The authority's own Arabic label, and nothing invented. A duty or VAT row in
// the older store carries the line's description in label_ar, which is not a
// component name, so it is only used when it is a distinct component label.
function arabicLabel(comp, lineLabel) {
  if (comp.component_label_ar) return comp.component_label_ar;
  if (comp.label_ar && comp.label_ar !== lineLabel && comp.label_ar.length <= 160) return comp.label_ar;
  return null;
}

// Per-unit rates arrive either as Arabic text ("9 جنية لكل كيلو جرام صافى") or as
// an amount in minor units with a currency and a unit (3 piastres per litre).
function perUnitOf(comp) {
  if (comp.amount_minor != null && comp.unit) {
    return { amount: Number(comp.amount_minor) / 100, currency: comp.currency || 'EGP', unit: comp.unit, source: 'amount_minor' };
  }
  const raw = String(comp.raw || comp.raw_rate_text || '');
  const m = /([\d.]+)\s*(?:جنية|جنيه)\s*لكل\s*(.+)$/.exec(raw);
  if (m) return { amount: Number(m[1]), currency: comp.currency || 'EGP', unit: m[2].trim(), source: 'text' };
  return null;
}

// A component applies to every origin unless the authority printed a country
// list beside it or filed it under an agreement.
function originConditional(comp) {
  const note = String(comp.eligibility_note || '').trim();
  const scope = String(comp.origin_scope || comp.scope || '');
  if (isPreferential(comp)) return true;
  if (!note) return false;
  if (/agreement|preferential|quota|protocol/i.test(`${scope} ${comp.regime || ''}`)) return true;
  const tokens = note.split(/[,;]/).map((t) => t.trim()).filter(Boolean);
  return tokens.length > 1 && tokens.every((t) => /^[A-Z]{2,3}$/.test(t));
}

function originMatches(comp, origin) {
  if (!origin) return false;
  const o = String(origin).trim().toUpperCase();
  const note = String(comp.eligibility_note || '').toUpperCase();
  const tokens = note.split(/[,;]/).map((t) => t.trim()).filter(Boolean);
  return tokens.includes(o);
}

function componentsOf(line) {
  return Array.isArray(line.components) && line.components.length
    ? line.components
    : [line.duty && { ...line.duty, component: 'duty' }, line.vat && { ...line.vat, component: 'vat' }].filter(Boolean);
}

// What a charge is worked out on, read from the store rather than assumed.
//
// The five-component store carries a valuation base per row, because the
// authority prints one for most charges: 277 fixed charges on the value plus
// duty, 193 on the value plus duty plus VAT, 31 on the value plus VAT, 182
// schedule taxes on the value plus duty. The old two-component store had no
// such field, and this function used to answer "the authority states no base"
// for every non-duty, non-VAT charge, which was true then and is not true now:
// it left 683 priced charges unpriced and told the reader the data was silent
// when it was not.
//
// Three things are decided here, in this order:
//   1. What the line itself prints wins ("... على القيمة + ر.ض.جمركية").
//   2. Then the store's valuation_base.
//   3. Then, only where the store says nothing, the statute and the category:
//      duty on the customs value (customs law 207 of 2020, article 14), VAT on
//      the value plus duty (VAT law 67 of 2016), and nothing at all for any
//      other charge, because no statute fixes a base for a chamber levy whose
//      own row does not state one. That refusal is the caveat the page prints.
//
// A zero rate needs no base: zero of anything is zero, and 1,003 of the 1,031
// VAT rows with no stated base are the authority printing "صفر".
const BASES = {
  'customs-value': 'customs_value',
  'cif-value': 'customs_value',
  'customs-value-plus-duty': 'value_plus_duty',
  'customs-value-plus-vat': 'value_plus_vat',
  'customs-value-plus-duty-plus-vat': 'value_plus_duty_plus_vat',
  'au-taxable-importation': 'au_taxable_importation',
};

function declaredBase(comp) {
  const raw = String(comp.raw || comp.raw_rate_text || '');
  // The line's own wording, where the authority printed the base beside the rate.
  if (/القيمة\s*\+\s*ر\.?\s*ض/.test(raw) || /value\s*\+\s*duty/i.test(raw)) return 'value_plus_duty';
  const declared = String(comp.base || comp.valuation_base || '').trim().toLowerCase();
  return BASES[declared] || null;
}

function isZeroRated(comp) {
  const raw = String(comp.raw || comp.raw_rate_text || '').trim();
  if (comp.method === 'exempt') return true;
  if (comp.rate_bps === 0) return true;
  return /^(صفر|zero|0\s*%?|nil|free)$/i.test(raw);
}

// A base that cannot be known until VAT is known is deferred, not guessed.
function needsVat(base) {
  return base === 'value_plus_vat' || base === 'value_plus_duty_plus_vat';
}

function baseAmount(base, ctx) {
  switch (base) {
    case 'customs_value': return ctx.customsValue;
    case 'value_plus_duty': return round2(ctx.customsValue + ctx.duty);
    case 'au_taxable_importation': return ctx.au ? round2(ctx.customsValue + ctx.transportInsurance + ctx.duty) : null;
    case 'value_plus_vat': return round2(ctx.customsValue + ctx.vat);
    case 'value_plus_duty_plus_vat': return round2(ctx.customsValue + ctx.duty + ctx.vat);
    default: return null;
  }
}

// The base for one component, with the reason it has that base, so the answer
// can say "on the value plus duty" or "the authority states no base" and mean
// it. Returns base null when there is nothing to work it out on.
function baseFor(comp, ctx) {
  const cat = categoryOf(comp);
  const base = declaredBase(comp);
  if (base) {
    const amount = baseAmount(base, ctx);
    return { base: amount, base_state: base, onDutyToo: base !== 'customs_value' };
  }
  if (isZeroRated(comp)) return { base: null, base_state: 'zero_rate', onDutyToo: false };
  if (cat.order <= 1) return { base: ctx.customsValue, base_state: 'customs_value', onDutyToo: false };
  if (cat.order === 4) {
    // VAT on the value plus duty is the statute, not an inference from the row.
    return { base: round2(ctx.customsValue + ctx.duty), base_state: 'value_plus_duty_by_statute', onDutyToo: true };
  }
  return { base: null, base_state: 'not_stated', onDutyToo: false };
}

// Works out every component, in display order, marking each applied or not.
// A preferential row replaces the ordinary duty for a qualifying origin; when
// the origin is unknown the ordinary rate is applied and the preferential row is
// shown beside it as not applied.
//
// Two passes, because a charge can sit on VAT: duty and VAT are priced first,
// then anything whose base includes VAT. The display order does not move: duty,
// schedule tax, fixed charges, safeguard, then VAT last.
/* Law 147 of 1984, as amended, item 1: the state development levy on a vehicle is
   a percentage of the value plus duty plus VAT, and the percentage is banded by
   engine capacity. The four bands below are the ones every banded row in the
   Egyptian store prints in its own condition text; a row whose text does not
   carry those endpoints is left alone, so a different banded charge is never
   priced with this table. */
const CC_BANDS = [
  { up_to: 1330, bps: 25, words: 'up to 1330 cc' },
  { up_to: 1630, bps: 100, words: 'over 1330 to 1630 cc' },
  { up_to: 2030, bps: 175, words: 'over 1630 to 2030 cc' },
  { up_to: Infinity, bps: 250, words: 'over 2030 cc' },
];
const CC_CITATION = 'Law 147 of 1984, as amended, item 1';
const CC_ASKS = 'the engine size in cc, for example 1600cc';

function bandFor(comp, cc) {
  const needs = Array.isArray(comp.requires_input) ? comp.requires_input : [];
  if (!needs.includes('engine_capacity_cc')) return null;
  const condition = String(comp.condition_ar || comp.condition || '');
  const printsBands = ['\u0661\u0663\u0663\u0660', '\u0661\u0666\u0663\u0660', '\u0662\u0660\u0663\u0660'].every((n) => condition.includes(n));
  if (!printsBands) {
    return { bps: null, why: 'the line bands this charge by engine capacity, and the bands it prints are not the ones this page holds' };
  }
  if (!(Number(cc) > 0)) return { bps: null, why: 'the rate is banded by engine capacity' };
  const band = CC_BANDS.find((b) => Number(cc) <= b.up_to);
  return { bps: band.bps, words: band.words, citation: CC_CITATION };
}

/* One scope prints one rate. A scope can carry more than one row: the schedule
   republishes a rate when it changes, and a staged agreement adds a row per year.
   Until now every row was presented, so a GB line printed 6% (in force from
   2025-06-21) and 0% (from 2021-01-01) as two MFN rates for one question, and an
   Egyptian VAT row that carried nothing sat beside the one that carried 100%.
   The rate in force is the row with the latest effective_from on or before today.
   A row dated after today is not in force yet and is never presented as the
   answer; a row an in-force row supersedes is history. Two rows on the same date
   go to the one that states a rate, so a duplicate that carries nothing cannot
   win. A scope with no row on or before today has no rate today, and says so
   instead of printing an empty one. */
export function todayIso(opts) {
  return String((opts && opts.today) || new Date().toISOString().slice(0, 10));
}

// A printed minimum is not a replacement rate or a separately additive charge.
// Preserve the words, but withhold monetary calculation until its rule is validated.
function isPrintedMinimum(c) {
  return c.kind === 'minimum' || /بحد\s*[اأإ]?دنى/.test(String(c.raw ?? c.raw_rate_text ?? ''));
}
function minimumEvidence(list, line) {
  return list.filter(isPrintedMinimum).map(c => ({
    component: c.component, rate_text: c.raw ?? c.raw_rate_text ?? null,
    origin_scope: c.origin_scope ?? c.scope ?? null,
    citation: c.legal_citation || line.citation || null,
  }));
}
const MINIMUM_UNRESOLVED = 'the published line has a minimum charge; its rule and unit basis are not verified, so no total is calculated';

export function splitInForce(list, today) {
  const scopeKey = (c) => [String(c.component || ''), String(c.origin_scope || c.scope || '').trim().toUpperCase(),
    isPrintedMinimum(c) ? 'minimum' : 'rate'].join('|');
  const dateOf = (r) => String(r.effective_from || '').slice(0, 10);
  const statesRate = (r) => r.rate_bps != null || (r.raw_rate_text != null && String(r.raw_rate_text).trim() !== '');
  const groups = new Map();
  for (const c of list) {
    const k = scopeKey(c);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(c);
  }
  const kept = [];
  const history = [];
  const notYet = [];
  for (const rows of groups.values()) {
    const past = rows.filter((r) => dateOf(r) && dateOf(r) <= today);
    const future = rows.filter((r) => dateOf(r) && dateOf(r) > today);
    const undated = rows.filter((r) => !dateOf(r));
    if (!past.length) {
      if (future.length) notYet.push(...future);
      else kept.push(...undated);
      continue;
    }
    past.sort((a, b) => (dateOf(a) < dateOf(b) ? -1 : dateOf(a) > dateOf(b) ? 1 : 0) || (statesRate(a) ? 1 : 0) - (statesRate(b) ? 1 : 0));
    const winner = past[past.length - 1];
    kept.push(winner, ...undated);
    for (const r of past.slice(0, -1)) history.push({ row: r, superseded_on: dateOf(winner) });
    for (const r of future) notYet.push(r);
  }
  return { kept, history, notYet };
}

export function quote(line, opts = {}) {
  const num = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0);
  const inv = num(opts.invoice), frt = num(opts.freight), ins = num(opts.insurance);
  const quantity = num(opts.quantity);
  const ccInput = num(opts.engine_capacity_cc);
  const currency = opts.currency || 'EGP';
  const origin = opts.origin ? String(opts.origin).trim().toUpperCase() : null;
  const au = opts.jurisdiction === 'AU';
  const customsValue = round2(au ? inv : inv + frt + ins);
  const transportInsurance = round2(frt + ins);
  const split = splitInForce(componentsOf(line), todayIso(opts));
  const list = split.kept;
  const minimumRules = minimumEvidence(list, line);
  const minimumRuleUnresolved = minimumRules.length > 0;

  const dutyRows = list.filter((c) => categoryOf(c).order === 0);
  const prefRows = list.filter(isPreferential);
  const agreementRows = list.filter((c) => isPreferential(c) || isAgreementRow(c));
  // The ordinary rate is the row that applies to every origin; an agreement row
  // is one that applies only to goods that qualify under it. Choosing on the
  // component name alone is what produced two unexplained duty rates.
  const ordinaryDuty = dutyRows.find((c) => c.ordinary) || dutyRows.find((c) => !isAgreementRow(c)) || null;
  /* An agreement row is not applied because an origin was typed: it is applied
     when the coverage file says that origin gets the preference, and never when
     the preference is staged or partial, because those are not one flat rate.
     The verdict is kept beside the answer, so a rate that was left out says why
     instead of leaving the reader to guess. */
  const ag = opts.agreements || null;
  /* A named treatment is the reader saying which agreement's rate they want, so that
     agreement's row is the one priced, not whichever row the country list happens to
     qualify. This is the same rule rateSummary applies, kept here so a priced answer and
     a published-rate answer cannot disagree about which row won. */
  const namedTreatment = opts.treatment ? String(opts.treatment).trim().toUpperCase() : null;
  const verdicts = agreementRows.map((c) => ({ comp: c, verdict: ag ? ag.verdictFor(c, origin) : null }));
  const fullPref = verdicts.find((v) => v.verdict && v.verdict.state === 'full') || null;
  const namedPref = namedTreatment
    ? (agreementRows.find((c) => String(c.origin_scope || c.scope || '').trim().toUpperCase() === namedTreatment) || null)
    : null;
  let qualifyingPref = namedTreatment ? namedPref : (fullPref ? fullPref.comp : null);

  /* The ordinary rate is sometimes lower than the preferential one, which the
     UK agreement's own guidance says in as many words. The lower rate is the
     one that applies, and the comparison is kept. */
  let dutyChoice = null;
  if (qualifyingPref && ordinaryDuty && ag) {
    dutyChoice = ag.compareWithOrdinary(qualifyingPref, ordinaryDuty);
    if (dutyChoice.verdict === 'ordinary') qualifyingPref = null;
  }

  const appliedDutyRow = qualifyingPref || ordinaryDuty;

  const missing = [];
  for (const rule of minimumRules) missing.push({
    component: rule.component, category_en: categoryOf(rule).en,
    reason: MINIMUM_UNRESOLVED, published: rule.rate_text, citation: rule.citation,
  });
  /* A rate that is not in force yet is not an answer, and a line whose only row is
     dated ahead has no rate today. Both are said in words rather than left as an
     empty price. */
  for (const r of split.notYet) {
    const when = String(r.effective_from || '').slice(0, 10);
    missing.push(`the ${String(r.component || 'rate')} on this line starts on ${when} and is not in force today`);
  }
  if (!list.length && split.notYet.length) missing.push('no rate on this line is in force today');
  const ctx = { customsValue, transportInsurance, au, duty: 0, vat: 0 };

  const ordered = [...list].sort((a, b) => categoryOf(a).order - categoryOf(b).order);

  function price(comp) {
    const cat = categoryOf(comp);
    const entry = {
      component: comp.component,
      category_en: cat.en,
      label_ar: arabicLabel(comp, line.ar),
      rate_text: comp.raw ?? comp.raw_rate_text ?? null,
      rate_bps: comp.rate_bps ?? null,
      origin_scope: comp.origin_scope ?? comp.scope ?? null,
      eligibility_note: cleanNote(comp.eligibility_note ?? null),
      status: 'applied',
    };

    const isPreferentialRow = cat.order === 1;
    const isOrdinaryDutyRow = cat.order === 0;

    entry.selector = comp.selector || null;
    if ((isPreferentialRow || isOrdinaryDutyRow || isAgreementRow(comp)) && comp !== appliedDutyRow) {
      entry.status = 'not_applied';
      if (comp.selector && comp.selector.by === 'gatt') {
        entry.reason = 'this line also prints a GATT rate, and the store does not say which of the two applies';
      } else if (comp.selector && comp.selector.by === 'origin') {
        const v = (verdicts.find((x) => x.comp === comp) || {}).verdict || null;
        if (dutyChoice && dutyChoice.verdict === 'ordinary' && comp === fullPref?.comp) {
          entry.reason = dutyChoice.why;
        } else if (v && v.why) {
          entry.reason = v.why;
        } else {
          entry.reason = `${comp.selector.scope} applies only to goods that qualify under it, and ${origin ? `your origin (${origin}) does not name it` : 'no origin was given'}`;
        }
      } else if (isOrdinaryDutyRow) {
        entry.reason = qualifyingPref
          ? `replaced by the preferential rate for ${origin}`
          : 'this line prints more than one duty rate and the store does not say which applies';
      } else {
        entry.reason = origin ? 'the origin you gave does not qualify for this rate' : 'no origin given, so this rate was not applied';
      }
      entry.amount = null;
      return entry;
    }

    // A minimum may also change amounts used as bases by subsequent charges.
    // Display source rates, but never price any charge from an unresolved floor.
    if (minimumRuleUnresolved) {
      entry.status = 'minimum_rule_unresolved';
      entry.reason = MINIMUM_UNRESOLVED;
      entry.amount = null;
      entry.percent = comp.rate_bps == null ? null : comp.rate_bps / 100;
      entry.base = null;
      return entry;
    }
    const { base, base_state, onDutyToo } = baseFor(comp, ctx);
    entry.base = base;
    entry.base_state = base_state;
    entry.base_includes_duty = onDutyToo;

    /* A charge the line bands by engine capacity is not "not a percentage of the
       customs value": it is a percentage whose band the reader has not given yet.
       The bands are the line's own, and the store states the base, so a capacity
       in the sentence prices the charge. Without one the reader is asked for the
       capacity in words, because there is no field to fill and "this line needs
       a fact" is a dead end nobody can leave. */
    const band = bandFor(comp, ccInput);
    if (band) {
      entry.rate_text = comp.raw_rate_text ?? comp.raw ?? entry.rate_text;
      if (band.bps == null || base == null) {
        entry.amount = null;
        entry.percent = band.bps == null ? null : band.bps / 100;
        entry.status = band.bps == null ? 'needs_input' : 'base_not_stated';
        entry.needs = band.bps == null ? CC_ASKS : null;
        if (band.bps != null) entry.rate_text = `${band.bps / 100}% (${band.words})`;
        missing.push({
          component: comp.component, category_en: cat.en, label_ar: entry.label_ar,
          reason: band.why || 'the authority states no base for this charge',
          needs: entry.needs,
          published: entry.rate_text,
        });
        return entry;
      }
      entry.amount = round2(base * band.bps / 10000);
      entry.percent = band.bps / 100;
      entry.rate_text = `${band.bps / 100}% (${band.words})`;
      entry.band = { engine_capacity_cc: ccInput, words: band.words, citation: band.citation };
      return entry;
    }

    if (base == null && comp.method !== 'other' && comp.rate_bps != null && !isZeroRated(comp)) {
      entry.amount = null;
      entry.percent = comp.rate_bps / 100;
      entry.status = 'base_not_stated';
      missing.push({
        component: comp.component, category_en: cat.en, label_ar: entry.label_ar,
        reason: 'the authority states no base for this charge',
        published: entry.rate_text,
      });
      return entry;
    }

    if (comp.method === 'exempt' || comp.rate_bps === 0 || isZeroRated(comp)) {
      entry.amount = 0;
      entry.percent = 0;
    } else if (comp.method === 'fixed' && comp.amount_minor != null) {
      /* A charge the statute fixes as an amount, not a percentage: Australia's
         import processing charge is A$50 or A$152 by consignment value. It is
         added as it is printed, never turned into a percentage of the value. */
      const cur = String(comp.currency || currency || '').toUpperCase();
      if (cur && currency && cur !== String(currency).toUpperCase()) {
        entry.amount = null;
        entry.percent = null;
        entry.status = 'currency_mismatch';
        missing.push({ component: comp.component, category_en: cat.en, label_ar: entry.label_ar, reason: `the charge is in ${cur}, the answer is in ${currency}` });
      } else {
        entry.amount = round2(Number(comp.amount_minor) / 100);
        entry.percent = null;
      }
    } else if (comp.method === 'ad_valorem' && comp.rate_bps != null) {
      entry.amount = round2(base * comp.rate_bps / 10000);
      entry.percent = comp.rate_bps / 100;
    } else {
      const perUnit = perUnitOf(comp);
      if (perUnit) {
        entry.per_unit = perUnit;
        entry.percent = null;
        if (quantity > 0) {
          entry.quantity = quantity;
          entry.amount = round2(quantity * perUnit.amount);
        } else {
          entry.amount = null;
          entry.status = 'needs_quantity';
          missing.push({
            component: comp.component, category_en: cat.en, label_ar: entry.label_ar,
            reason: 'charged per unit, not on the value',
            per_unit: perUnit, needs: `the quantity in ${perUnit.unit}`,
          });
        }
      } else {
        entry.amount = null;
        entry.percent = null;
        entry.status = 'not_a_percentage';
        missing.push({
          component: comp.component, category_en: cat.en, label_ar: entry.label_ar,
          reason: /no duty or VAT printed/i.test(entry.rate_text || '')
            ? 'the authority prints no rate for this line'
            : 'the published rate is not a percentage of the customs value',
          published: entry.rate_text,
        });
      }
    }

    if (isDutySlot(comp) && entry.amount != null) ctx.duty = entry.amount;
    if (cat.order === 4 && entry.amount != null) ctx.vat = entry.amount;
    return entry;
  }

  const entries = new Map();
  const deferred = [];
  for (const comp of ordered) {
    if (needsVat(declaredBase(comp))) { deferred.push(comp); continue; }
    entries.set(comp, price(comp));
  }
  for (const comp of deferred) entries.set(comp, price(comp));

  const rows = ordered.map((comp) => entries.get(comp));

  const applied = rows.filter((r) => r.status === 'applied' || r.status === 'needs_quantity' || r.status === 'not_a_percentage');
  const total = round2(rows.reduce((s, r) => s + (r.amount || 0), 0));
  const priced = rows.filter((r) => r.status === 'applied');
  const adValoremOnly = priced.every((r) => r.percent != null);

  return {
    currency,
    customs_value: customsValue,
    /* Which duty rate was applied, and when an agreement row was left out, what
       the coverage file said about this origin. Null when the line carries no
       agreement row at all. */
    duty_choice: dutyChoice,
    agreement_verdicts: verdicts.filter((v) => v.verdict && v.verdict.state !== 'no_agreement').map((v) => ({
      scope: v.comp.origin_scope ?? v.comp.scope ?? null,
      state: v.verdict.state,
      agreement: v.verdict.agreement || null,
      preference: v.verdict.preference || null,
      name_ar: v.verdict.name_ar || null,
      name_ar_basis: v.verdict.name_ar_basis || null,
      unverified_wording: Boolean(v.verdict.unverified_wording),
      conditions: v.verdict.conditions || [],
      eligibility_note: v.verdict.eligibility_note || null,
      origins_sample: v.verdict.origins_sample || null,
      origin_count: v.verdict.origin_count ?? null,
      why: v.verdict.why || null,
    })),
    parts: { invoice: inv, freight: frt, insurance: ins },
    /* The rates this line used to print, kept as history with the date that ended
       them, so an earlier rate is visible without being a second answer. */
    superseded: split.history.map((h) => ({
      component: h.row.component,
      origin_scope: h.row.origin_scope ?? h.row.scope ?? null,
      rate_text: h.row.raw ?? h.row.raw_rate_text ?? null,
      effective_from: String(h.row.effective_from || '').slice(0, 10) || null,
      superseded_on: h.superseded_on,
    })),
    origin,
    quantity: quantity || null,
    components: rows,
    missing,
    ...(minimumRuleUnresolved ? { minimum_rule_unresolved: true, minimum_rules: minimumRules,
      total_kind: 'unavailable_minimum_rule' } : {}),
    total_charges: minimumRuleUnresolved ? null : total,
    total_percent_of_customs_value: !minimumRuleUnresolved && customsValue > 0 ? round2((total / customsValue) * 100) : null,
    effective_percent_of_customs_value: !minimumRuleUnresolved && customsValue > 0 ? round2((total / customsValue) * 100) : null,
    effective_percent_basis: minimumRuleUnresolved ? null : adValoremOnly
      ? 'every applied charge is a percentage of the customs value or of the value plus duty'
      : 'includes at least one charge that is not a percentage of the value, so the percentage is only a summary',
    landed_total: minimumRuleUnresolved ? null : round2(customsValue + (au ? transportInsurance : 0) + total),
    complete: !minimumRuleUnresolved && missing.length === 0,
    covers: minimumRuleUnresolved ? MINIMUM_UNRESOLVED : 'Covers what this line carries here: import duty, VAT, schedule tax, fixed charges and the ' +
      'state development levy, each worked out on the base the line states for it. ' +
      'It does not cover charges the authority adds by decree rather than on the line, or fees the line ' +
      'carries in its instruction codes that it does not print, so the real bill can be higher.',
    excludes: [
      'anti-dumping and countervailing duties, which come by decree rather than on the line',
      'minimum fees',
      'any charge the line carries in its instruction codes that it does not print',
      'clearance, storage and broker charges',
    ],
    not_included: [
      'anti-dumping and countervailing duties, which come by decree rather than on the line',
      'any charge the authority prints for this line that is not in the data yet',
      'clearance, storage and broker charges',
    ],
  };
}

// The percentage answer, without needing a value. Duty and VAT combine into one
// number; every other component is listed with its own rate and never folded in.
export function rateSummary(line, opts = {}) {
  const origin = opts.origin ? String(opts.origin).trim().toUpperCase() : null;
  const split = splitInForce(componentsOf(line), todayIso(opts));
  const list = split.kept;
  const minimumRules = minimumEvidence(list, line);
  const minimumRuleUnresolved = minimumRules.length > 0;
  const prefRows = list.filter(isPreferential);
  const dutyRows = list.filter((c) => categoryOf(c).order === 0);
  const agreementRows = list.filter((c) => isPreferential(c) || isAgreementRow(c));
  const ag = opts.agreements || null;
  /* A reader who names a treatment - the agreement whose rate they want - is asking for that
     agreement's row, not for the country list to be consulted. Before this, a treatment could
     not reach here at all: the page listed the agreement rates but never sent one, so every
     answer was the ordinary rate however the reader set the control. */
  const treatment = opts.treatment ? String(opts.treatment).trim().toUpperCase() : null;
  const scopeOf = (c) => String(c.origin_scope || c.scope || '').trim().toUpperCase();
  let qualifyingPref = treatment
    ? (agreementRows.find((c) => scopeOf(c) === treatment) || null)
    : (agreementRows.find((c) => (ag ? ag.verdictFor(c, origin).state === 'full' : originMatches(c, origin))) || null);
  const ordinary = dutyRows.find((c) => c.ordinary) || dutyRows.find((c) => !isAgreementRow(c)) || dutyRows[0] || null;
  if (qualifyingPref && ordinary && ag && ag.compareWithOrdinary(qualifyingPref, ordinary).verdict === 'ordinary') qualifyingPref = null;
  const appliedDutyRow = qualifyingPref || ordinary;

  const parts = [];
  let dutyPct = null;
  let vatPct = null;
  let vatOnDuty = false;

  for (const comp of [...list].sort((a, b) => categoryOf(a).order - categoryOf(b).order)) {
    const cat = categoryOf(comp);
    const applied = !isPrintedMinimum(comp) && (isDutySlot(comp) ? comp === appliedDutyRow : true);
    /* A banded charge reads as the band the reader's own capacity falls in, so the
       headline and the sheet say 1% for a 1600cc car rather than printing the four
       bands and leaving the reader to pick one. Without a capacity the bands stay
       as printed, which is the honest answer to a question nobody has answered. */
    const band = bandFor(comp, opts.engine_capacity_cc);
    const pct = band && band.bps != null
      ? band.bps / 100
      : comp.method === 'ad_valorem' && comp.rate_bps != null ? comp.rate_bps / 100 : (comp.rate_bps === 0 ? 0 : null);
    const onDuty = /القيمة\s*\+\s*ر\.?\s*ض/.test(String(comp.raw || comp.raw_rate_text || ''));
    parts.push({
      component: comp.component,
      category_en: cat.en,
      label_ar: arabicLabel(comp, line.ar),
      percent: pct,
      rate_text: band && band.bps != null
        ? `${band.bps / 100}% (${band.words})`
        : (comp.raw ?? comp.raw_rate_text ?? null),
      on_customs_value_plus_duty: onDuty,
      origin_scope: comp.origin_scope ?? comp.scope ?? null,
      applied,
      ...(Array.isArray(comp.requires_input) && comp.requires_input.includes('engine_capacity_cc')
        ? { needs: 'the engine size in cc, for example 1600cc' } : {}),
      ...(isPrintedMinimum(comp) ? { minimum_rule: true, reason: MINIMUM_UNRESOLVED }
        : applied ? {} : { reason: origin ? 'origin does not qualify' : 'origin not given' }),
    });
    if (!applied) continue;
    if (cat.order === 0 || cat.order === 1) { if (pct != null) dutyPct = pct; }
    if (cat.order === 4 && pct != null) { vatPct = pct; vatOnDuty = onDuty; }
  }

  /* A rate this line used to print is history, and history is shown as history:
     the part is listed with the date that ended it and is never applied, so the
     reader can see an earlier rate without it counting as a second answer. */
  for (const h of split.history) {
    const cat = categoryOf(h.row);
    parts.push({
      component: h.row.component,
      category_en: cat.en,
      label_ar: arabicLabel(h.row, line.ar),
      percent: h.row.rate_bps != null ? h.row.rate_bps / 100 : null,
      rate_text: h.row.raw ?? h.row.raw_rate_text ?? null,
      origin_scope: h.row.origin_scope ?? h.row.scope ?? null,
      applied: false,
      superseded_on: h.superseded_on,
      reason: `superseded on ${h.superseded_on}`,
    });
  }
  for (const r of split.notYet) {
    const cat = categoryOf(r);
    parts.push({
      component: r.component,
      category_en: cat.en,
      label_ar: arabicLabel(r, line.ar),
      percent: r.rate_bps != null ? r.rate_bps / 100 : null,
      rate_text: r.raw ?? r.raw_rate_text ?? null,
      origin_scope: r.origin_scope ?? r.scope ?? null,
      applied: false,
      in_force_from: String(r.effective_from || '').slice(0, 10) || null,
      reason: `not in force until ${String(r.effective_from || '').slice(0, 10)}`,
    });
  }

  /* There is deliberately no effective percentage here. This summary counts duty
     and VAT and nothing else, so any aggregate it printed disagreed with the
     priced answer, which counts every charge on the line - 48.2 against 61.2 on
     the same wireless-earbuds line. The priced answer carries the only
     percentage this API publishes. */
  return {
    parts,
    ...(minimumRuleUnresolved ? { minimum_rule_unresolved: true, minimum_rules: minimumRules } : {}),
    complete: !minimumRuleUnresolved && parts.filter((p) => p.applied).every((p) => p.percent != null),
  };
}
