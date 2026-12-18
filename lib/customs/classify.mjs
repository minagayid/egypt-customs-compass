// Classification: from a code, or from words, to candidate tariff lines.
//
// Two stages, so a request never needs the whole schedule in memory:
//   1. score the 1,229 headings, keep the best few;
//   2. load only those headings' chapters and score their lines.
//
// The Egyptian schedule prints its line text in Arabic only, so an English
// description is carried across by a glossary of the words the schedule uses
// (data/bilingual.json) and by consumer terms that name a heading
// (data/aliases.json). Neither can set a rate; they only decide which lines are
// put in front of the reader.
//
// The engine never decides on its own that a line is right. It returns ranked
// candidates with the words that matched, and marks the answer ambiguous when
// the leading candidates carry different rates.

import { tokenize, normalize, digitsOnly } from './normalize.mjs';

const K1 = 1.2;
const B = 0.75;
const W_EN = 1.0;
const W_AR = 1.0;
const W_HS6 = 0.7;
const GLOSS_WEIGHT = 0.85;

// Model numbers, capacities and sizes say nothing about a tariff line and match
// half the schedule: "15" and "256GB" are noise here.
function isNoise(tok) {
  return /^\d+[a-z]{0,4}$/.test(tok) || /^[a-z]{1,2}\d+$/.test(tok);
}

function docFrom(parts, opts = {}) {
  const tf = new Map();
  let len = 0;
  for (const [text, weight] of parts) {
    if (!text) continue;
    const arabicLabel = opts.dropLatinIfArabic && /[\u0600-\u06FF]/.test(text);
    for (const tok of tokenize(text)) {
      // A Latin word inside an Arabic line is a brand or model name, not a
      // description: 'AFA-KIamath Capsules Food Supplement' should not outrank
      // the line that says 'food supplements' in Arabic.
      if (arabicLabel && !/[\u0600-\u06FF]/.test(tok)) continue;
      tf.set(tok, (tf.get(tok) || 0) + weight);
      len += weight;
    }
  }
  return { tf, len };
}

function buildStats(docs) {
  const df = new Map();
  let total = 0;
  for (const d of docs) {
    total += d.len;
    for (const t of d.tf.keys()) df.set(t, (df.get(t) || 0) + 1);
  }
  const N = docs.length;
  const avg = total / Math.max(1, N);
  const idf = new Map();
  for (const [t, n] of df) idf.set(t, Math.log(1 + (N - n + 0.5) / (n + 0.5)));
  return { idf, avg, N };
}

function score(doc, weights, stats) {
  let s = 0;
  const matched = [];
  for (const [t, w] of weights) {
    const tf = doc.tf.get(t);
    if (!tf) continue;
    const idf = stats.idf.get(t) || 0;
    s += w * idf * (tf * (K1 + 1)) / (tf + K1 * (1 - B + B * doc.len / stats.avg));
    matched.push(t);
  }
  return { s, matched };
}

// ---- glossary and aliases --------------------------------------------------
function buildGlossary(bilingual) {
  const out = [];
  for (const [term, ar] of Object.entries(bilingual.map || {})) {
    const phrase = normalize(term);
    const arTokens = [];
    for (const a of ar) for (const t of tokenize(a)) arTokens.push(t);
    if (phrase && arTokens.length) out.push({ phrase, arTokens });
  }
  // Longest phrase first, so "mobile phone" is read before "phone".
  out.sort((a, b) => b.phrase.length - a.phrase.length);
  return out;
}

function buildAliases(aliases) {
  const out = [];
  for (const g of aliases.groups || []) {
    for (const term of g.terms) {
      const toks = tokenize(term);
      if (toks.length) out.push({ phrase: normalize(term), toks, hs4: g.hs4 || [], hs6: g.hs6 || [], term });
    }
  }
  out.sort((a, b) => b.toks.length - a.toks.length);
  return out;
}

/* Words that describe the shipment rather than the product. "paracetamol 500 mg,
   120 boxes, from China" was classified as wooden cable reels because "boxes" is
   a packaging line and "china" is a word the schedule uses, while the product
   itself carried one token. A quantity word is dropped only when it follows a
   number, because "boxes" on its own may be the thing being imported. */
const QUANTITY = new Set(('piece pieces pcs pc unit units box boxes carton cartons pack packs packet packets ' +
  'kg kgs gram grams g mg ml l litre litres liter liters ton tons tonne tonnes dozen dozens set sets ' +
  'pair pairs bag bags roll rolls metre metres meter meters cm mm inch inches sqm size').split(' '));

/* Where it comes from is not what it is. Kept as a list rather than a rule, so a
   word can only leave the query on purpose. */
const PLACES = new Set(('china turkey turkiye egypt india italy germany france spain usa america uk england ' +
  'vietnam uae emirates saudi jordan morocco tunisia greece poland romania brazil japan korea taiwan ' +
  'indonesia malaysia thailand pakistan bangladesh portugal netherlands belgium sweden denmark austria ' +
  'switzerland ireland canada mexico russia ukraine').split(' '));

function queryTokens(text) {
  const toks = tokenize(text);
  const keep = [];
  for (let i = 0; i < toks.length; i += 1) {
    const t = toks[i];
    if (isNoise(t)) {
      /* a number, and the unit that belongs to it */
      if (i + 1 < toks.length && QUANTITY.has(toks[i + 1])) i += 1;
      continue;
    }
    if (QUANTITY.has(t) || PLACES.has(t)) continue;
    keep.push(t);
  }
  return keep;
}

function queryWeights(text, glossary) {
  const qNorm = normalize(text);
  const weights = new Map();
  const typed = new Set();
  for (const t of queryTokens(text)) {
    typed.add(t);
    weights.set(t, Math.max(weights.get(t) || 0, 1.0));
  }
  for (const g of glossary) {
    if (!qNorm.includes(g.phrase)) continue;
    for (const t of g.arTokens) {
      if (!weights.has(t)) weights.set(t, GLOSS_WEIGHT);
    }
  }
  return { qNorm, weights, typed };
}

// Aliases are words the person actually typed. A word reached through the
// glossary must never name a heading on its own: 'stainless' carries the Arabic
// word for steel, and that would otherwise pull in the steel headings.
function aliasesIn(qNorm, typed, aliases) {
  const hits = [];
  for (const a of aliases) {
    const hit = a.toks.length === 1 ? typed.has(a.toks[0]) : qNorm.includes(a.phrase);
    if (hit) hits.push(a);
  }
  // "t-shirt" already says shirt, and "mobile phone" already says phone: a
  // longer term that contains a shorter one is the one the person meant.
  /* ...but a plural does not swallow the singular the person actually typed:
     "tablet" matched the medicines group's "tablets" and the device group's
     "tablet" was dropped, so a tablet computer was answered as pills. */
  const plural = (short, long) => long === short + 's' || long === short + 'es';
  return hits.filter((a) => !hits.some((b) => b !== a && b.phrase.length > a.phrase.length
    && b.phrase.includes(a.phrase) && !plural(a.phrase, b.phrase)));
}

export function createClassifier({ headings, aliases, bilingual, getChapter }) {
  const headDocs = headings.map((h) => docFrom([
    [h.en, W_EN],
    [h.ar, W_AR],
    ...h.hs6.map((s) => [s.d, W_HS6]),
  ]));
  const headStats = buildStats(headDocs);
  const glossary = buildGlossary(bilingual || { map: {} });
  const aliasIdx = buildAliases(aliases || { groups: [] });
  const chapterCache = new Map();

  async function chapter(ch) {
    if (!chapterCache.has(ch)) chapterCache.set(ch, await getChapter(ch));
    return chapterCache.get(ch);
  }

  async function byCode(rawCode) {
    const digits = digitsOnly(rawCode);
    if (digits.length < 4) return { status: 'invalid_code', digits };
    const ch = digits.slice(0, 2);
    let data;
    try { data = await chapter(ch); } catch { return { status: 'chapter_missing', digits, chapter: ch }; }
    const exact = data.lines.filter((l) => l.code === digits);
    if (exact.length) return { status: 'code', lines: exact, digits };
    const prefix = data.lines.filter((l) => l.code.startsWith(digits));
    if (prefix.length) return { status: 'code_prefix', lines: prefix, digits };
    return { status: 'code_not_found', digits, chapter: ch };
  }

  async function byText(text, { topHeadings = 6, topLines = 5 } = {}) {
    const { qNorm, weights, typed } = queryWeights(text, glossary);
    if (!weights.size) return { status: 'empty' };

    const aliasHits = aliasesIn(qNorm, typed, aliasIdx);
    const aliasByHs4 = new Map();
    const aliasByHs6 = new Map();
    // The first product named is the thing being imported; a later one is
    // usually an accessory or a spec ('laptop ... 512GB SSD').
    const ordered = [...aliasHits].sort((a, b) => qNorm.indexOf(a.phrase) - qNorm.indexOf(b.phrase));
    for (const a of ordered) {
      const primary = ordered.indexOf(a) === 0;
      const w = (3 + 2 * a.toks.length) * (primary ? 1 : 0.55);
      for (const hs4 of a.hs4) aliasByHs4.set(hs4, Math.max(aliasByHs4.get(hs4) || 0, w));
      for (const hs6 of a.hs6) aliasByHs6.set(hs6, Math.max(aliasByHs6.get(hs6) || 0, w));
    }

    const scored = headings.map((h, i) => {
      const { s, matched } = score(headDocs[i], weights, headStats);
      const boost = aliasByHs4.get(h.hs4) || 0;
      return { h, base: s, s: s + boost * 1.5, matched };
    }).sort((a, b) => b.s - a.s);

    const picked = scored.filter((x) => x.s > 0).slice(0, topHeadings);
    /* A registered alias is a word list the engine carries, not a guess: it must
       reach its chapter even when the heading wording itself shares no word with
       the query. "charger" matched no heading and returned nothing at all. */
    if (!picked.length && !aliasByHs4.size) {
      return { status: 'no_match', query: text, aliasHits: aliasHits.map((a) => a.term) };
    }

    const aliasChapters = headings.filter((h) => aliasByHs4.has(h.hs4)).map((h) => h.ch);
    const chapters = [...new Set([...picked.map((p) => p.h.ch), ...aliasChapters])];
    const loaded = await Promise.all(chapters.map(async (ch) => [ch, await chapter(ch)]));
    const byChapter = new Map(loaded);

    const cands = [];
    for (const ch of chapters) {
      const data = byChapter.get(ch);
      const discByHs6 = new Map(data.hs6 || []);
      const docs = data.lines.map((l) => docFrom([[l.ar, W_AR], [discByHs6.get(l.hs6) || '', W_HS6]], { dropLatinIfArabic: true }));
      const stats = buildStats(docs);
      const pickedHs4 = new Set(picked.map((p) => p.h.hs4));
      data.lines.forEach((line, i) => {
        // Only lines under a heading that was actually selected: the chapter is
        // just where those headings live.
        if (!pickedHs4.has(line.hs4) && !aliasByHs4.has(line.hs4)) return;
        const { s, matched } = score(docs[i], weights, stats);
        const alias = aliasByHs4.get(line.hs4) || 0;
        const alias6 = aliasByHs6.get(line.hs6) || 0;
        if (s <= 0 && !alias) return;
        cands.push({
          line, score: s + alias + alias6 * 2, base: s, matched,
          viaAlias: alias > 0, viaHs6: alias6 > 0,
        });
      });
    }

    /* The head of the phrase is the thing being imported, and everything else
       describes it. English puts the head last ("laptop charger" is a charger)
       and Arabic puts it first, but a multi-word phrase arrives here as one
       alias, so only the order of two separate products is left to read. Before
       this, the alias bonus went to whichever product was named first, and
       "laptop charger" listed two laptops above the charger line the words
       actually reached. A line in the head's family answers first; then a line
       the words or an alias reached; then the rest. */
    const headHit = ordered.length
      ? (/\bfor\b/.test(qNorm) ? ordered[0] : ordered[ordered.length - 1])
      : null;
    const headHs4 = new Set(headHit ? headHit.hs4 : []);
    const headHs6 = new Set(headHit ? headHit.hs6 : []);
    const reached = (c) => (headHs4.has(c.line.hs4) || headHs6.has(c.line.hs6) ? 0
      : (c.matched.length > 0 || c.viaHs6 || c.viaAlias ? 1 : 2));
    cands.sort((a, b) => {
      const ra = reached(a);
      const rb = reached(b);
      if (ra !== rb) return ra - rb;
      if (b.score !== a.score) return b.score - a.score;
      // A tie means the description named nothing that separates these lines.
      // The residual line ("other") is then the honest default: a specific line
      // is only right when the words actually name its special case.
      const residual = (l) => (/أخر|اخر|\bother\b/i.test(l.ar || '') ? 1 : 0);
      const d = residual(b.line) - residual(a.line);
      return d !== 0 ? d : a.line.code.localeCompare(b.line.code);
    });
    const top = cands.slice(0, topLines);
    if (!top.length) return { status: 'no_match', query: text, aliasHits: aliasHits.map((a) => a.term) };
    /* A word that appears in most descriptions ("product", "items") scores a
       little on every line and nothing in particular, so a candidate built only
       from such words is a guess with no evidence behind it. "qqqq zzz nonsense
       product" came back as a confident single match on 0511910000 for exactly
       this reason. A named product, an alias or any word the tariff actually
       uses scores well above this floor. */
    if (!top[0].viaAlias && !top[0].viaHs6 && top[0].score < 3) {
      return { status: 'no_match', query: text, aliasHits: aliasHits.map((a) => a.term) };
    }

    const spread = top.length > 1 ? (top[0].score - top[1].score) / top[0].score : 1;
    const rateKey = (l) => `${l.duty?.rate_bps}|${l.vat?.rate_bps}`;
    const differingRates = top.slice(0, 2).some((c) => rateKey(c.line) !== rateKey(top[0].line));
    /* Two lines that score the same are not one answer, even when they carry the
       same rate: "paracetamol" put the veterinary medicament line first and the
       human one second at an identical 15%, and the page showed the first as if
       it were the answer. Same rate, different line, so the reader picks. */
    const tie = top.length > 1 && (top[0].score - top[1].score) / top[0].score < 0.05
      && top[0].line.code !== top[1].line.code;
    /* One word is not a description. "pair of shoes" names no material and no use,
       and it was settled as sports footwear at 60%: a confident answer to a vague
       question, which is the wooden-cable-reels failure in a milder form. A query
       that keeps fewer than two informative words after the quantities and the
       country are gone asks instead of picking. */
    const thin = typed.size < 2;
    const status = top.length === 1 || (spread >= 0.18 && !tie && !thin)
      ? (thin ? 'ambiguous' : 'single')
      : (differingRates || tie || thin ? 'ambiguous' : 'single');

    return {
      status,
      query: text,
      headings: picked.map((p) => ({ hs4: p.h.hs4, en: p.h.en, ar: p.h.ar, score: +p.s.toFixed(2) })),
      aliasHits: aliasHits.map((a) => ({ term: a.term, hs4: a.hs4 })),
      candidates: top.concat(specialUseExtra(top, cands)).map((c) => ({
        code: c.line.code, hs6: c.line.hs6, hs4: c.line.hs4,
        ar: c.line.ar, score: +c.score.toFixed(2), matched: c.matched,
        viaAlias: c.viaAlias, duty: c.line.duty, vat: c.line.vat, citation: c.line.citation,
      })),
      confidence: +Math.min(0.99, 0.35 + spread * 0.6).toFixed(2),
    };
  }

  /* A line whose own description turns on special use ("for medical uses")
     carries a different rate from the ordinary one, and the page can only ask
     about it if the line reaches it. Ranking alone pushes such a line past the
     cut-off, so any that scored under a selected heading is carried beside the
     top candidates. It is appended, never ranked: which line is applied does
     not change. */
  function specialUseExtra(top, cands) {
    return cands.filter((c) => top.indexOf(c) === -1 && /طبي/.test(String(c.line.ar || ''))).slice(0, 2);
  }

  return { byCode, byText };
}
