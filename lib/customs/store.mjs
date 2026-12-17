// Loaders. The tariff itself is read from the published store, chapter by
// chapter, so no rate is copied anywhere: only the heading wording (English
// names for the same HS6 subheadings) is shipped with the engine.

import fs from 'node:fs';
import path from 'node:path';

export function linesFromRows(rows) {
  const byCode = new Map();
  for (const r of rows) {
    const code = r.national_code;
    let rec = byCode.get(code);
    if (!rec) {
      rec = {
        code, hs6: code.slice(0, 6), hs4: code.slice(0, 4), ch: code.slice(0, 2),
        ar: r.label_ar || '', citation: r.legal_citation || '',
        citation_ar: r.legal_citation_ar || '',
        effective_from: r.effective_from || null, duty: null, vat: null, components: [],
      };
      byCode.set(code, rec);
    }
    if (r.label_ar && r.label_ar.length > rec.ar.length) rec.ar = r.label_ar;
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
    };
    // Every component the authority prints is kept, in the order it was read.
    rec.components.push(part);
    if (r.component === 'duty') rec.duty = part;
    else if (r.component === 'vat') rec.vat = part;
  }
  return [...byCode.values()];
}

function hs6Map(headings, ch) {
  const out = new Map();
  for (const h of headings) if (h.ch === ch) for (const s of h.hs6) out.set(s.k, s.d);
  return out;
}

export function createLocalStore({ egDir, headings }) {
  return async (ch) => {
    const rows = JSON.parse(fs.readFileSync(path.join(egDir, `ch-${ch}.json`), 'utf8'));
    return { lines: linesFromRows(rows), hs6: hs6Map(headings, ch) };
  };
}

// For the route: the same chapter files the page already serves.
export function createHttpStore({ baseUrl, headings }) {
  return async (ch) => {
    const url = `${baseUrl}/data/tariffs/eg/chapters/ch-${ch}.json`;
    const res = await fetch(url, { cf: { cacheTtl: 86400 } });
    if (!res.ok) throw new Error(`chapter ${ch}: HTTP ${res.status}`);
    const rows = await res.json();
    return { lines: linesFromRows(rows), hs6: hs6Map(headings, ch) };
  };
}

export function loadJson(p) {
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}
