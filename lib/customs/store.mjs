// Loaders. The tariff itself is read from the published store, chapter by
// chapter, so no rate is copied anywhere: only the heading wording (English
// names for the same HS6 subheadings) is shipped with the engine.

// The minimum-charge rows: "بحد ادنى 15 جنية لكل لتر سائل". They are not a second
// rate, they are the floor under the rate printed beside them.
const MINIMUM = /بحد\s*ا?دنى/;

// What selects this row when its line prints more than one rate for the same
// component. The store already carries the answer in regime and origin_scope;
// this names it in one field so the page can show it and a report can count it.
//
//   origin      a named agreement: the rate applies only to goods that qualify
//   gatt        the GATT rate, printed beside the applied rate, with nothing on
//               the line saying which of the two applies to an import
//   condition   the row itself states the condition that selects it
//   input       the rate depends on a fact the person must supply
//   default     the ordinary rate: every origin that no agreement rate covers
//   none        nothing on the row selects it
// Scopes that name a class of trade relationship rather than a named agreement.
// A shipment does not "qualify" for most-favoured-nation status the way it
// qualifies for an agreement: one of these classes is simply the ordinary rate,
// and the others apply only to origins that fall in them. Treating them as
// agreements made every duty row look conditional, and the ordinary rate was then
// chosen by file order - which is how 01012100 came back at Canada's 35% General
// Tariff instead of its Free MFN rate.
const TRADE_CLASS = /^(most-favoured-nation|most-favored-nation|normal-trade-relations|non-normal-trade-relations|general-tariff|as-published)$/i;

export function selectorOf(r) {
  const scope = String(r.origin_scope || '');
  if (r.regime === 'preferential' || (scope && scope !== 'as-published' && !TRADE_CLASS.test(scope))) {
    if (/جات|GATT/i.test(scope)) return { by: 'gatt', scope, note: 'the line prints a GATT rate beside the applied rate; nothing on it says which applies' };
    return { by: 'origin', scope, note: `applies only to goods that qualify under ${scope}` };
  }
  if (r.condition_ar) return { by: 'condition', note: 'the row states its own condition' };
  if (Array.isArray(r.requires_input) && r.requires_input.length) return { by: 'input', needs: r.requires_input };
  if (r.component === 'duty') return { by: 'default', note: 'the ordinary rate, for every origin no agreement rate covers' };
  return { by: 'none' };
}

export function linesFromRows(rows) {
  const byCode = new Map();
  for (const r of rows) {
    const code = r.national_code;
    let rec = byCode.get(code);
    if (!rec) {
      rec = {
        code, hs6: code.slice(0, 6), hs4: code.slice(0, 4), ch: code.slice(0, 2),
        ar: r.label_ar || '', en: r.label_en || '', citation: r.legal_citation || '',
        citation_ar: r.legal_citation_ar || '',
        effective_from: r.effective_from || null,
        in_force_until: r.in_force_until || null,
        duty: null, vat: null, components: [],
        completeness: 'complete', conditions: [], condition_texts: [], requires_input: [],
      };
      byCode.set(code, rec);
    }
    if (r.label_ar && r.label_ar.length > rec.ar.length) rec.ar = r.label_ar;
    if (r.label_en && r.label_en.length > (rec.en || '').length) rec.en = r.label_en;
    const part = {
      component: r.component,
      component_label_ar: r.component_label_ar || null,
      component_label_en: r.component_label_en || null,
      label_ar: r.label_ar || null,
      method: r.method,
      rate_bps: r.rate_bps,
      amount_minor: r.amount_minor ?? null,
      currency: r.currency || null,
      unit: r.unit || null,
      raw: r.raw_rate_text,
      base: r.valuation_base,
      scope: r.origin_scope,
      origin_scope: r.origin_scope || null,
      regime: r.regime,
      eligibility_note: r.eligibility_note || null,
      // Kept so the answer can say what the line leaves out and what it attaches
      // a condition to, instead of dropping it at the loader.
      condition_ar: r.condition_ar || null,
      requires_input: r.requires_input || [],
      minimum_specific: r.minimum_specific || null,
      base_note_ar: r.base_note_ar || null,
      base_relation: r.base_relation || null,
      source_note: r.source_note || null,
      completeness: r.completeness || 'complete',
      /* The date the row takes effect travels with the row. Without it a component
         could not be told from the same component republished later, so a line that
         carries two rates for one scope printed both - 6% and 0% MFN on the same
         line - and nothing downstream could choose the one in force. */
      effective_from: r.effective_from || null,
      in_force_until: r.in_force_until || null,
      // A floor under the charge printed beside it, not a second rate.
      kind: MINIMUM.test(r.raw_rate_text || '') ? 'minimum' : 'rate',
    };
    part.selector = part.kind === 'minimum'
      ? { by: 'minimum', note: 'a floor under the charge beside it' }
      : selectorOf(r);
    // Every component the authority prints is kept, in the order it was read.
    rec.components.push(part);
    if (r.component === 'duty') rec.duty = part;
    else if (r.component === 'vat') rec.vat = part;

    // What the line leaves out, and what it attaches a condition to.
    for (const d of r.completeness_detail || []) {
      const key = `${d.code}|${d.kind}|${d.state}`;
      if (!rec.conditions.some((x) => `${x.code}|${x.kind}|${x.state}` === key)) {
        rec.conditions.push({
          code: d.code || null, kind: d.kind || null, state: d.state || null,
          label_ar: d.label_ar || null, condition_ar: d.condition_ar || null,
          reason: d.reason || null, citation: d.citation || null,
          requires_input: d.requires_input || [],
        });
      }
    }
    if (r.condition_ar && !rec.condition_texts.some((c) => c.text === r.condition_ar && c.component === r.component)) {
      rec.condition_texts.push({ component: r.component, component_label_ar: r.component_label_ar || null, text: r.condition_ar });
    }
    for (const x of r.requires_input || []) if (!rec.requires_input.includes(x)) rec.requires_input.push(x);
    const order = { complete: 0, conditional: 1, excluded: 2 };
    if ((order[r.completeness] ?? 0) > (order[rec.completeness] ?? 0)) rec.completeness = r.completeness;
  }
  return markOrdinary([...byCode.values()]);
}

/** Mark the ordinary duty row on every line.
 *
 * Which regime is ordinary is a fact about the schedule, not about file order:
 * mfn for Egypt, Canada and the United States, general-tariff for Australia where
 * there is no mfn row. Without this the ordinary rate was "the first duty row that
 * is not an agreement row", and on a schedule where every row names a trade class
 * that matched nothing, so it fell through to whichever row the file listed first.
 */
export function markOrdinary(lines) {
  for (const rec of lines) {
    const dutyParts = rec.components.filter((c) => c.component === 'duty' && c.kind !== 'minimum');
    if (!dutyParts.length) continue;
    const regimes = new Set(dutyParts.map((c) => c.regime));
    const ordinaryRegime = regimes.has('mfn') ? 'mfn' : (regimes.has('general-tariff') ? 'general-tariff' : null);
    if (!ordinaryRegime) continue;
    for (const part of dutyParts) {
      if (part.regime !== ordinaryRegime) continue;
      part.ordinary = true;
      part.selector = { by: 'default', note: 'the ordinary rate, for every origin no agreement rate covers' };
    }
    rec.duty = dutyParts.find((c) => c.ordinary) || rec.duty;
  }
  return lines;
}

export function hs6MapFor(headings, ch) {
  const out = new Map();
  for (const h of headings) if (h.ch === ch) for (const s of h.hs6) out.set(s.k, s.d);
  return out;
}

/* The shard stores: the statistics for a chapter and the lines of the four-digit headings that
   were picked, instead of the whole chapter. Same rows, same statistics, a fraction of the bytes
   and none of the tokenising of lines nobody scored. */
export function assembleShards(parts) {
  const lines = [];
  const tf = [];
  for (const part of parts) {
    if (!part) continue;
    const built = linesFromRows(part.rows || []);
    built.forEach((line, i) => { lines.push(line); tf.push((part.tf || [])[i] || null); });
  }
  return { lines, tf };
}

export function createHttpShardStore({ baseUrl, headings, jurisdiction = 'eg' }) {
  return async (ch, hs4s) => {
    const base = `${baseUrl}/data/tariffs/${jurisdiction}`;
    const want = [...new Set(hs4s)];
    const [statsRes, ...shardRes] = await Promise.all([
      fetch(`${base}/heading-stats/ch-${ch}.json`, { cf: { cacheTtl: 86400 } }),
      ...want.map((hs4) => fetch(`${base}/headings/ch-${ch}.${hs4}.json`, { cf: { cacheTtl: 86400 } })),
    ]);
    if (!statsRes.ok) throw new Error(`chapter stats ${ch}: HTTP ${statsRes.status}`);
    const stats = await statsRes.json();
    const parts = [];
    for (const res of shardRes) {
      if (!res.ok) throw new Error(`heading shard: HTTP ${res.status}`);
      parts.push(await res.json());
    }
    const { lines, tf } = assembleShards(parts);
    return { lines, tf, stats, hs6: hs6MapFor(headings, ch) };
  };
}
export function createHttpStore({ baseUrl, headings, jurisdiction = 'eg' }) {
  return async (ch) => {
    const url = `${baseUrl}/data/tariffs/${jurisdiction}/chapters/ch-${ch}.json`;
    const res = await fetch(url, { cf: { cacheTtl: 86400 } });
    if (!res.ok) throw new Error(`chapter ${ch}: HTTP ${res.status}`);
    const rows = await res.json();
    return { lines: linesFromRows(rows), hs6: hs6MapFor(headings, ch) };
  };
}

