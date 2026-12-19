// Which origins an agreement actually covers, and what that does to a rate.
//
// The store prints a preferential row with the agreement's name in origin_scope
// and nothing else: no country list, no staging, no condition. Reading that as
// "applies to everyone who asks" is how a GB origin was being told it qualified
// under an agreement the UK left, and how a staged rate was being quoted as a
// flat one. This module is the coverage file read as data: origin to agreement
// to preference, with the conditions the file states kept in its own words.

// The store's own short forms, mapped to the coverage file's ids. These are
// spellings the tariff file prints, not translations of anything.
const SCOPE_IDS = {
  'حره افريقيه ب': 'afcfta',
  'الافتا': 'efta-egypt',
  'gstp': 'gstp',
  'اتفاقيه تركيا': 'egypt-turkiye',
  'اتفاقيه الشراكه المصريه الاوربيه': 'eu-egypt-association',
  'اتفاقيه بريطانيا': 'uk-egypt-association',
  'اتفاقية أمريكا اللاتينية الميركسور': 'mercosur-egypt',
};

const norm = (s) => String(s || '')
  .replace(/[\u064B-\u0652\u0640]/g, '')
  .replace(/[أإآ]/g, 'ا')
  .replace(/ة/g, 'ه')
  .replace(/ى/g, 'ي')
  .replace(/[^\p{L}\p{N}]+/gu, ' ')
  .trim()
  .toLowerCase();

// A rate can be read off a row only when the row prints a percentage. A fixed
// amount per unit is a different thing and is never compared with a percentage.
function rateOf(comp) {
  if (Number.isFinite(Number(comp.rate_bps)) && Number(comp.rate_bps) > 0) return Number(comp.rate_bps);
  return null;
}

export function createAgreements(json) {
  const data = json || {};
  const agreements = Array.isArray(data.agreements) ? data.agreements : [];
  const originIndex = data.origin_index || {};
  const byId = new Map();
  const byScope = new Map();
  for (const a of agreements) {
    byId.set(a.id, a);
    const keys = [a.id, a.name_en, a.name_ar, ...(a.aliases || [])];
    for (const k of keys) if (k) byScope.set(norm(k), a.id);
  }
  for (const [scope, id] of Object.entries(SCOPE_IDS)) byScope.set(norm(scope), id);

  const notApplicable = new Map((data.not_applicable || []).map((a) => [a.id, a]));
  const unverified = new Set((data.unverified_agreements || []).map((a) => a.id));

  // The agreement a store row is filed under, or null when the row names none.
  function agreementFor(comp) {
    const scope = String((comp && (comp.origin_scope || comp.scope)) || '').trim();
    if (!scope || scope === 'as-published') return null;
    if (/جات|GATT/i.test(scope)) return { id: null, gatt: true, scope };
    const direct = SCOPE_IDS[scope];
    const id = direct || byScope.get(norm(scope)) || null;
    return id ? { id, scope } : { id: null, scope, unknown: true };
  }

  // What the coverage file says an origin gets under one agreement.
  function preferenceFor(origin, id) {
    const o = String(origin || '').trim().toUpperCase();
    if (!o || !id) return null;
    const list = originIndex[o];
    if (!Array.isArray(list)) return null;
    return list.find((e) => e && e.agreement === id) || null;
  }

  // Every origin the file lists for an agreement, for the sentence that says who
  // the rate was meant for.
  function originsFor(id) {
    const out = [];
    for (const [code, list] of Object.entries(originIndex)) {
      if (Array.isArray(list) && list.some((e) => e && e.agreement === id)) out.push(code);
    }
    return out.sort();
  }

  /* The verdict for one preferential row and one origin. The states are kept
     apart on purpose: full is a rate that applies, partial and staged are rates
     that apply to some lines or after some years, none is a party that gets
     nothing, and not_party is an origin the agreement never covered. */
  function verdictFor(comp, origin) {
    const found = agreementFor(comp);
    if (!found) return { state: 'no_agreement' };
    if (found.gatt) return { state: 'gatt', why: 'the line also prints a GATT rate and nothing says which of the two applies' };
    if (found.unknown) {
      return {
        state: 'unmapped',
        scope: found.scope,
        why: `the line files this rate under "${found.scope}", which the coverage file does not name`,
      };
    }
    /* GSTP and PTN are in the file only as agreements with no Egyptian
       instrument behind them. No preference is offered, and nothing is invented
       to fill the gap. */
    if (unverified.has(found.id) && !byId.has(found.id)) {
      const u = (data.unverified_agreements || []).find((x) => x.id === found.id) || {};
      return {
        state: 'unverified_agreement',
        agreement: found.id,
        why: u.why || 'no Egyptian instrument was found applying this agreement, so no preference is offered',
      };
    }
    const a = byId.get(found.id) || null;
    const hit = preferenceFor(origin, found.id);
    const o = String(origin || '').trim().toUpperCase();
    if (!hit) {
      const origins = originsFor(found.id);
      return {
        state: o ? 'not_party' : 'no_origin',
        agreement: found.id,
        name_ar: a ? a.name_ar : null,
        name_ar_basis: a ? a.name_ar_basis || null : null,
        origins_sample: origins.slice(0, 6),
        origin_count: origins.length,
        why: o
          ? `${o} is not an origin the coverage file lists for ${a ? a.name_ar : found.id}`
          : 'no origin was given, so no agreement rate can be applied',
      };
    }
    const pref = String(hit.preference || '').toLowerCase();
    const base = {
      agreement: found.id,
      preference: pref,
      name_ar: a ? a.name_ar : null,
      name_ar_basis: a ? a.name_ar_basis || null : null,
      liberalisation: a ? a.liberalisation || null : null,
      /* The file flags a translated Arabic name in two ways: a listed
         unverified agreement, and a name_ar_basis that says the wording is a
         translation. Both mean the same thing to a reader, so both are flagged. */
      unverified_wording: unverified.has(found.id) || /translation|unverified/i.test(String((a && a.name_ar_basis) || '')),
      conditions: a && Array.isArray(a.conditions) ? a.conditions : [],
      eligibility_note: a ? a.eligibility_note || null : null,
      not_applicable: notApplicable.has(found.id) ? notApplicable.get(found.id) : null,
    };
    if (pref === 'full') return { state: 'full', ...base };
    if (pref === 'partial') return { state: 'partial', ...base, why: 'only some parties get the full preference; see the agreement conditions' };
    if (pref === 'staged') return { state: 'staged', ...base, why: 'the preference is staged, so it is not one flat rate on every line' };
    return { state: 'none', ...base, why: 'the origin is a party but gets no preference under this agreement' };
  }

  /* The MFN warning is load-bearing: GOV.UK states the ordinary rate is
     sometimes lower than the preferential one, so the two are compared and the
     lower is taken, with the reason kept for the answer. */
  function compareWithOrdinary(prefComp, ordinaryComp) {
    const pref = rateOf(prefComp);
    const ordinary = rateOf(ordinaryComp);
    if (pref == null || ordinary == null) {
      return { verdict: 'preference', why: 'the two rates cannot be compared: one of them is not printed as a percentage', comparable: false };
    }
    if (pref === ordinary) {
      return { verdict: 'preference', why: 'the preferential rate and the ordinary rate are the same percentage', pref_bps: pref, ordinary_bps: ordinary, comparable: true };
    }
    if (pref < ordinary) {
      return { verdict: 'preference', why: 'the preferential rate is lower than the ordinary rate', pref_bps: pref, ordinary_bps: ordinary, comparable: true };
    }
    return { verdict: 'ordinary', why: 'the ordinary rate is lower than the preferential rate, so the ordinary rate is used', pref_bps: pref, ordinary_bps: ordinary, comparable: true };
  }

  return { data, byId, agreementFor, preferenceFor, originsFor, verdictFor, compareWithOrdinary, unverified };
}

// One load per isolate. The file is data; nothing here rewrites it.
let cached = null;
export async function loadAgreements({ baseUrl = '', fetchImpl = null } = {}) {
  if (cached) return cached;
  const f = fetchImpl || globalThis.fetch;
  const res = await f(`${baseUrl}/data/customs/agreements.json`, { cf: { cacheTtl: 86400 } });
  if (!res || !res.ok) throw new Error(`the agreements coverage file answered HTTP ${res ? res.status : 'nothing'}`);
  cached = createAgreements(await res.json());
  return cached;
}
