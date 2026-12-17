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

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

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

// Where a charge is worked out on. Duty is on the customs value by statute
// (customs law 207 of 2020, article 14). VAT is on the value plus duty, and the
// authority prints that on the line itself. Schedule tax follows the same base
// where the line prints it. A fixed charge states no base anywhere, so it gets
// "not stated" rather than inheriting a base from the row beside it.
function baseFor(comp, customsValue, dutyAmount) {
  const raw = String(comp.raw || comp.raw_rate_text || '');
  const cat = categoryOf(comp);
  const printedOnDuty = /القيمة\s*\+\s*ر\.?\s*ض/.test(raw) || /value\s*\+\s*duty/i.test(raw);
  if (printedOnDuty) return { base: round2(customsValue + (dutyAmount || 0)), base_state: 'stated_on_the_line', onDutyToo: true };
  if (cat.order <= 1) return { base: customsValue, base_state: 'customs_value', onDutyToo: false };
  if (cat.order === 4) return { base: round2(customsValue + (dutyAmount || 0)), base_state: 'value_plus_duty', onDutyToo: true };
  if (cat.order === 2 || cat.order === 3) return { base: null, base_state: 'not_stated', onDutyToo: false };
  return { base: customsValue, base_state: 'customs_value', onDutyToo: false };
}

// Works out every component, in display order, marking each applied or not.
// A preferential row replaces the ordinary duty for a qualifying origin; when
// the origin is unknown the ordinary rate is applied and the preferential row is
// shown beside it as not applied.
export function quote(line, opts = {}) {
  const num = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0);
  const inv = num(opts.invoice), frt = num(opts.freight), ins = num(opts.insurance);
  const quantity = num(opts.quantity);
  const currency = opts.currency || 'EGP';
  const origin = opts.origin ? String(opts.origin).trim().toUpperCase() : null;
  const customsValue = round2(inv + frt + ins);
  const list = componentsOf(line);

  const dutyRows = list.filter((c) => categoryOf(c).order === 0);
  const prefRows = list.filter(isPreferential);
  const ordinaryDuty = dutyRows[0] || null;
  const qualifyingPref = prefRows.find((c) => originMatches(c, origin)) || null;

  const appliedDutyRow = qualifyingPref || ordinaryDuty;

  const rows = [];
  const missing = [];
  let dutyAmount = null;

  const ordered = [...list].sort((a, b) => categoryOf(a).order - categoryOf(b).order);

  for (const comp of ordered) {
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

    if ((isPreferentialRow || isOrdinaryDutyRow) && comp !== appliedDutyRow) {
      entry.status = 'not_applied';
      entry.reason = isPreferentialRow
        ? (origin ? 'the origin you gave does not qualify for this rate' : 'no origin given, so this rate was not applied')
        : `replaced by the preferential rate for ${origin}`;
      entry.amount = null;
      rows.push(entry);
      continue;
    }

    const { base, base_state, onDutyToo } = baseFor(comp, customsValue, dutyAmount);
    entry.base = base;
    entry.base_state = base_state;
    entry.base_includes_duty = onDutyToo;

    if (base == null && comp.method !== 'other' && comp.rate_bps != null) {
      entry.amount = null;
      entry.percent = comp.rate_bps / 100;
      entry.status = 'base_not_stated';
      missing.push({
        component: comp.component, category_en: cat.en, label_ar: entry.label_ar,
        reason: 'the authority states no base for this charge',
        published: entry.rate_text,
      });
      rows.push(entry);
      continue;
    }

    if (comp.method === 'ad_valorem' && comp.rate_bps != null) {
      entry.amount = round2(base * comp.rate_bps / 10000);
      entry.percent = comp.rate_bps / 100;
    } else if (comp.method === 'exempt' || comp.rate_bps === 0) {
      entry.amount = 0;
      entry.percent = 0;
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

    if (isDutySlot(comp) && entry.amount != null) dutyAmount = entry.amount;
    rows.push(entry);
  }

  const applied = rows.filter((r) => r.status === 'applied' || r.status === 'needs_quantity' || r.status === 'not_a_percentage');
  const total = round2(rows.reduce((s, r) => s + (r.amount || 0), 0));
  const priced = rows.filter((r) => r.status === 'applied');
  const adValoremOnly = priced.every((r) => r.percent != null);

  return {
    currency,
    customs_value: customsValue,
    parts: { invoice: inv, freight: frt, insurance: ins },
    origin,
    quantity: quantity || null,
    components: rows,
    missing,
    total_charges: total,
    total_percent_of_customs_value: customsValue > 0 ? round2((total / customsValue) * 100) : null,
    effective_percent_of_customs_value: customsValue > 0 ? round2((total / customsValue) * 100) : null,
    effective_percent_basis: adValoremOnly
      ? 'every applied charge is a percentage of the customs value or of the value plus duty'
      : 'includes at least one charge that is not a percentage of the value, so the percentage is only a summary',
    landed_total: round2(customsValue + total),
    complete: missing.length === 0,
    covers: 'Covers what this line carries here: import duty, VAT, schedule tax and fixed charges. ' +
      'It does not cover the levies and fees the authority attaches to this line in its instruction codes, so the real bill can be higher.',
    excludes: [
      'the state development levy',
      'anti-dumping and safeguard duties',
      'minimum fees',
      'any other charge carried in the line\'s instruction codes',
      'clearance, storage and broker charges',
    ],
    not_included: [
      'the levies and fees carried in the line\'s instruction codes (state development levy, anti-dumping, safeguard, minimum fees)',
      'any charge the authority prints for this line that is not in the data yet',
      'clearance, storage and broker charges',
    ],
  };
}

// The percentage answer, without needing a value. Duty and VAT combine into one
// number; every other component is listed with its own rate and never folded in.
export function rateSummary(line, opts = {}) {
  const origin = opts.origin ? String(opts.origin).trim().toUpperCase() : null;
  const list = componentsOf(line);
  const prefRows = list.filter(isPreferential);
  const dutyRows = list.filter((c) => categoryOf(c).order === 0);
  const qualifyingPref = prefRows.find((c) => originMatches(c, origin));
  const appliedDutyRow = qualifyingPref || dutyRows[0] || null;

  const parts = [];
  let dutyPct = null;
  let vatPct = null;
  let vatOnDuty = false;

  for (const comp of [...list].sort((a, b) => categoryOf(a).order - categoryOf(b).order)) {
    const cat = categoryOf(comp);
    const applied = isDutySlot(comp) ? comp === appliedDutyRow : true;
    const pct = comp.method === 'ad_valorem' && comp.rate_bps != null ? comp.rate_bps / 100 : (comp.rate_bps === 0 ? 0 : null);
    const onDuty = /القيمة\s*\+\s*ر\.?\s*ض/.test(String(comp.raw || comp.raw_rate_text || ''));
    parts.push({
      component: comp.component,
      category_en: cat.en,
      label_ar: arabicLabel(comp, line.ar),
      percent: pct,
      rate_text: comp.raw ?? comp.raw_rate_text ?? null,
      on_customs_value_plus_duty: onDuty,
      origin_scope: comp.origin_scope ?? comp.scope ?? null,
      applied,
      ...(applied ? {} : { reason: origin ? 'origin does not qualify' : 'origin not given' }),
    });
    if (!applied) continue;
    if (cat.order === 0 || cat.order === 1) { if (pct != null) dutyPct = pct; }
    if (cat.order === 4 && pct != null) { vatPct = pct; vatOnDuty = onDuty; }
  }

  const effective = (dutyPct != null && vatPct != null)
    ? (vatOnDuty ? dutyPct + vatPct * (1 + dutyPct / 100) : dutyPct + vatPct)
    : null;

  return {
    parts,
    effective_percent: effective == null ? null : round2(effective),
    effective_formula: effective == null ? null
      : (vatOnDuty ? `${dutyPct}% duty + ${vatPct}% VAT on (value + duty)` : `${dutyPct}% duty + ${vatPct}% VAT`),
    effective_covers: effective == null ? null : 'import duty (or the preferential rate that replaced it) and VAT only; every other component is listed separately',
    complete: parts.every((p) => !p.applied || p.percent != null),
  };
}
