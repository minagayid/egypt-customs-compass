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

/* How a thing is packed is not what it is. "gouda cheese in vacuum packs" was
   read as a vacuum pump because "vacuum" was the only word in the sentence that
   the schedule also uses, and nothing asked whether the product itself had been
   found. These words leave the query the way a quantity does: they cannot name
   the product, and the glossary still carries them to Arabic when they really do
   ("vacuum cleaner" reaches مكنسة through the glossary, not through this list). */
const FORMAT = new Set(('vacuum sealed wrapped bottled canned jarred bulk retail wholesale ' +
  'bottle bottles jar jars can cans tin tins sachet sachets pouch pouches tray trays ' +
  'packet packets packaging film shrink').split(' '));

/* Where it comes from is not what it is. Kept as a list rather than a rule, so a
   word can only leave the query on purpose. */
const PLACES = new Set(('china turkey turkiye egypt india italy germany france spain usa america uk england ' +
  'vietnam uae emirates saudi jordan morocco tunisia greece poland romania brazil japan korea taiwan ' +
  'indonesia malaysia thailand pakistan bangladesh portugal netherlands belgium sweden denmark austria ' +
  'switzerland ireland canada mexico russia ukraine').split(' '));

/* A colour describes the product, it is not the product. "Samsung Galaxy A26 Dual
   SIM, 256GB, 8GB RAM, 5G - White" was read as wood, because "white" is the last
   word in the title the schedule also prints ("white lauan wood") and the head
   rule takes the last word it knows. A colour cannot name a heading on its own,
   so it leaves the head the way a place and a pack size do. */
const COLOURS = new Set(('white black blue red green grey gray silver gold pink purple brown beige ' +
  'ivory yellow orange navy maroon turquoise violet transparent clear multicolour multicolor ' +
  'rose golden bronze copper').split(' '));

/* What a phone is sold by is not what it is. "Dual", "single", "sim" and the rest
   describe how a thing is configured or packaged, the way "vacuum" and "bulk" do,
   so they cannot be the head either: a Xiaomi phone was refused because nothing in
   the tariff is described as "dual", which is a fragment of "Dual SIM" and not a
   product anyone imports. */
const SPECS = new Set(('dual single sim esim unlocked original genuine latest model series ' +
  'edition version ram rom lte gsm hspa nfc oled lcd ips hz').split(' '));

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
    if (QUANTITY.has(t) || PLACES.has(t) || FORMAT.has(t)) continue;
    keep.push(t);
  }
  return keep;
}


/* The thing being imported is the head of the noun phrase: English puts it last,
   and a preposition starts a phrase that describes the product rather than being
   it ("battery packs for laptops" is a battery, not a laptop). Packaging and
   quantity words are skipped, so "in vacuum packs" cannot become the product. */
/* Words a supplier page uses to sell a thing rather than to name it. They are not noise - "digital"
   belongs to a thermometer and "electric" to a motor - so they are not dropped; they count a third
   of what a product word counts, which keeps them from deciding between two headings that the
   product words already separated. */
const FUNCTION_WORDS = new Set(('hot selling sale best top good high low new latest popular quality ' +
  'premium cheap free factory manufacturer manufacturers supplier suppliers wholesale oem odm custom ' +
  'customized professional super ultra multifunction multi-function price prices promotion promotional ' +
  'discount stock ready ship shipping fast delivery sample samples catalogue catalog').split(' '));
const FUNCTION_WEIGHT = 0.3;

const HEAD_STOP = new Set(('in of for with and or the a an on from to at by packed packaged ' +
  'ready made').split(' '));


/* State words the query names: frozen, fresh, dried and the like. They belong to
   the product, so a line that carries the same state answers before one that
   carries only the noun. */
function stateWords(text) {
  const out = [];
  for (const raw of String(text || '').toLowerCase().split(/[\s,;./]+/)) {
    const w = raw.replace(/[^a-z\-]/g, '');
    if (!w) continue;
    const head = w.replace(/(?:ed|d)$/, '');
    if (['frozen', 'fresh', 'chilled', 'dried', 'roasted', 'cooked', 'raw', 'pasteurised', 'pasteurized', 'sterilised', 'sterilized'].includes(w)) out.push(w);
    else if (['freeze', 'freez'].includes(head)) out.push('frozen');
  }
  return out;
}

export function headToken(text) {
  const words = String(text || '').toLowerCase().split(/[\s,;./]+/).filter(Boolean);
  const segment = [];
  for (const raw of words) {
    const w = raw.replace(/[^a-z0-9\-]/g, '');
    if (!w) continue;
    if (HEAD_STOP.has(w)) break;
    segment.push(w);
  }
  const usable = (segment.length ? segment : words.map((w) => w.replace(/[^a-z0-9\-]/g, '')))
    .filter((w) => w && /[a-z0-9\u0600-\u06FF]/.test(w) && !HEAD_STOP.has(w) && !isNoise(w) && !QUANTITY.has(w) && !PLACES.has(w) && !FORMAT.has(w) && !COLOURS.has(w) && !SPECS.has(w));
  return usable.length ? usable[usable.length - 1] : null;
}

function queryWeights(text, glossary) {
  const qNorm = normalize(text);
  const weights = new Map();
  const typed = new Set();
  for (const t of queryTokens(text)) {
    typed.add(t);
    const w = FUNCTION_WORDS.has(t) ? FUNCTION_WEIGHT : 1.0;
    weights.set(t, Math.max(weights.get(t) || 0, w));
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

/* A market whose schedule is printed in the reader's own language can be held to a higher
   bar than one that needs a glossary. In Egypt an English description reaches the Arabic
   schedule through a word list, so a thin match is partly a translation gap and the reader is
   better served by one line plus the caveat. In the United Kingdom and Canada the words on the
   screen and the words in the schedule are the same language, so a thin match there is a
   matching failure, not a language gap, and the reader gets the lines to choose from instead of
   one confident line that may be a vehicle duty for an electric motor.
   STRICT_SPREAD is measured, not chosen to make any particular query come out right: see
   tests/customs-classify-strict.test.mjs and the precision numbers in its header. */
const STRICT_SPREAD = 0.35;
const STRICT_MIN_SCORE = 4.5;

/* The head noun is the thing being imported, but "the last noun" is only a good guess when
   every noun in the phrase is a candidate. Packaging words are deliberately not candidates —
   "cooking oil in bottles" is oil — and that rule is right until the bottle IS the product:
   "250ml Marasca Olive Oil Glass Bottles" is a glass bottle, and reading "oil" off it answers a
   duty on olive oil. So the head is the last noun the schedule itself prints a heading for.
   That is one rule, not a list of container words: if the tariff knows "bottles" and the phrase
   ends in it, the phrase is about bottles; if the tariff does not know the word, the old head
   stands and the answer refuses as before. */
/* Every word the schedule's own headings and subheadings use. A word outside it cannot name a
   heading, so it cannot be the head that decides the answer. */
export function vocabularyOf(docs) {
  const out = new Set();
  for (const doc of docs) for (const token of doc.tf.keys()) out.add(token);
  return out;
}

export function headInSchedule(text, vocabulary) {
  const words = String(text || '').toLowerCase().split(/[\s,;./]+/).filter(Boolean);
  const segment = [];
  for (const raw of words) {
    const w = raw.replace(/[^a-z0-9\-]/g, '');
    if (!w) continue;
    if (HEAD_STOP.has(w)) break;
    segment.push(w);
  }
  const usable = segment
    .filter((w) => w && /[a-z0-9\u0600-\u06FF]/.test(w) && !HEAD_STOP.has(w) && !isNoise(w) && !QUANTITY.has(w) && !PLACES.has(w) && !FORMAT.has(w) && !COLOURS.has(w) && !SPECS.has(w));
  const singular = (w) => String(w || '').replace(/(?:ies|es|s)$/, (m) => (m === 'ies' ? 'y' : ''));
  for (let i = usable.length - 1; i >= 0; i -= 1) {
    if (vocabulary.has(usable[i]) || vocabulary.has(singular(usable[i]))) return usable[i];
  }
  return null;
}

/* The chapter's statistics, computed once at build time and shipped beside the heading shards.
   A request that fetches only the headings it picked still has to score them against the
   statistics of the whole chapter, or the same line scores differently depending on what else
   was fetched. Exporting it here means the build and the runtime cannot compute it two ways. */
export function chapterStats(lines, hs6Map) {
  const discByHs6 = new Map(hs6Map || []);
  /* Exactly the docs the runtime builds for a chapter, so the statistics shipped at build time
     are the statistics the request would have computed from every line. */
  const docs = lines.map((l) => docFrom([[l.ar, W_AR], [l.en || '', W_EN],
    [discByHs6.get(l.hs6) || '', W_HS6]], { dropLatinIfArabic: true }));
  const stats = buildStats(docs);
  return {
    stats: { avg: stats.avg, N: stats.N, idf: [...stats.idf] },
    /* One entry per line, keyed by its code, so the shard can carry the token counts of the lines
       it holds and the statistics file stays small enough to fetch on its own. */
    tf: new Map(lines.map((l, i) => [l.code, [docs[i].len, [...docs[i].tf]]])),
  };
}

export function createClassifier({ headings, aliases, bilingual, getChapter, getShards = null, strict = false }) {
  const headDocs = headings.map((h) => docFrom([
    [h.en, W_EN],
    [h.ar, W_AR],
    ...h.hs6.map((s) => [s.d, W_HS6]),
  ]));
  const headStats = buildStats(headDocs);
  const headingVocabulary = vocabularyOf(headDocs);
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
    /* Only the headings that were picked are going to be scored, so only their lines are worth
       fetching. Where a shard store is available the request asks for those headings and the
       chapter's statistics; where it is not, the whole chapter is read as before. The scores are
       the same either way because the statistics describe the whole chapter in both cases. */
    const wantedHs4 = new Map();
    const want = (ch, hs4) => {
      if (!wantedHs4.has(ch)) wantedHs4.set(ch, new Set());
      wantedHs4.get(ch).add(hs4);
    };
    for (const p of picked) want(p.h.ch, p.h.hs4);
    for (const h of headings) if (aliasByHs4.has(h.hs4)) want(h.ch, h.hs4);

    const loaded = await Promise.all(chapters.map(async (ch) => {
      if (getShards) {
        try {
          const data = await getShards(ch, [...(wantedHs4.get(ch) || [])]);
          if (data && data.lines && data.stats) return [ch, data];
        } catch { /* a missing shard falls back to the chapter, which is still there */ }
      }
      return [ch, await chapter(ch)];
    }));
    const byChapter = new Map(loaded);

    const cands = [];
    for (const ch of chapters) {
      const data = byChapter.get(ch);
      const discByHs6 = new Map(data.hs6 || []);
      /* A schedule printed in English carries its line text in `en` and nothing in `ar`; the
         Egyptian schedule is the other way round. Both are read here, so a market is classified
         from its own wording rather than from a language it does not print. */
      /* A line that arrives with its token counts is scored from those, which are the counts the
         whole chapter produced for it; a line without them is tokenised here as before. */
      const docs = data.lines.map((l, i) => {
        const pre = data.tf && data.tf[i];
        if (pre) return { len: pre[0], tf: new Map(pre[1]) };
        return docFrom([[l.ar, W_AR], [l.en || '', W_EN],
          [discByHs6.get(l.hs6) || '', W_HS6]], { dropLatinIfArabic: true });
      });
      const stats = data.stats
        ? { idf: new Map(data.stats.idf), avg: data.stats.avg, N: data.stats.N }
        : buildStats(docs);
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
    /* The head noun has to be reached by the line that answers. A sentence whose
       head is a product the schedule does not carry used to be settled on
       whatever other word matched, which is how "gouda cheese in vacuum packs"
       became a vacuum pump: the cheese was never asked about. */
    const head = headInSchedule(text, headingVocabulary) || headToken(text);
    /* "t-shirts" and "t-shirt" are the same product, and so are "strawberries"
       and "strawberry": a plural cannot be the reason a product is not found. */
    const singular = (w) => String(w || '').replace(/(?:ies|es|s)$/, (m) => (m === 'ies' ? 'y' : ''));
    const same = (a, b) => a === b || singular(a) === singular(b);
    /* The glossary is keyed by the normalised phrase, so "t-shirts" has to be
       normalised before it is looked up: the hyphen becomes a space there. */
    const headNorm = head ? normalize(head) : '';
    const headAr = headNorm
      ? glossary.filter((g) => same(g.phrase, headNorm)).flatMap((g) => g.arTokens)
      : [];
    /* A state word is part of what the thing is, not decoration: "frozen
       strawberries" is not the fresh line, and the fresh line won before this
       because its description is shorter and scored higher. */
    const STATE = new Set(('frozen fresh chilled dried dried-roasted roasted cooked raw ' +
      'pasteurised pasteurized sterilised sterilized').split(' '));
    const stateAr = [...new Set([...stateWords(text)].flatMap(
      (w) => glossary.filter((g) => same(g.phrase, normalize(w))).flatMap((g) => g.arTokens)))];
    const headReached = (c) => {
      if (!head) return false;
      if (c.matched.some((t) => same(t, head))) return true;
      const ar = String((c.line && c.line.ar) || '');
      return headAr.length > 0 && headAr.some((t) => ar.includes(t));
    };
    const stateReached = (c) => stateAr.length > 0 && c.matched.some((t) => stateAr.includes(t));
    const reached = (c) => (stateReached(c) && headReached(c) ? 0
      : headReached(c) || headHs4.has(c.line.hs4) || headHs6.has(c.line.hs6) ? 1
        : (c.matched.length > 0 || c.viaHs6 || c.viaAlias ? 2 : 3));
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
    /* Nothing reached the head noun, so nothing here is the product that was
       asked about. Refusing is the honest answer: the nearest scoring line is
       the wrong tariff line with a confident face on it. */
    if (head && !top.some(headReached)) {
      return {
        status: 'no_match',
        query: text,
        head,
        reason: `nothing in the schedule is described as "${head}"`,
        aliasHits: aliasHits.map((a) => a.term),
      };
    }
    /* A word that appears in most descriptions ("product", "items") scores a
       little on every line and nothing in particular, so a candidate built only
       from such words is a guess with no evidence behind it. "qqqq zzz nonsense
       product" came back as a confident single match on 0511910000 for exactly
       this reason. A named product, an alias or any word the tariff actually
       uses scores well above this floor. */
    if (!top[0].viaAlias && !top[0].viaHs6 && top[0].score < 3) {
      return { status: 'no_match', query: text, aliasHits: aliasHits.map((a) => a.term) };
    }

    /* Spread is measured against the best line in the same tier. A line that is
       separated from the runner-up by the product's own state or head noun is not
       in a close call with it, and reporting a 3% confidence for "frozen
       strawberries" because the fresh line scored higher on length said the
       opposite of what the answer knew. */
    const tierOf = (c) => reached(c);
    const sameTier = top.slice(1).filter((c) => tierOf(c) === tierOf(top[0]));
    const spread = sameTier.length ? (top[0].score - sameTier[0].score) / top[0].score : 1;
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
    /* When the query names a state (frozen, fresh) and only the leader carries
       it, that is the difference between the two lines and it decides: the
       fresh strawberry line scored higher only because its description is
       shorter, and its rate is the same, so the spread said nothing. */
    const stateLeads = stateAr.length > 0 && top[0] && stateReached(top[0])
      && !(top.length > 1 && stateReached(top[1]));
    /* A strict market answers only on a wide margin over the runner-up and a score that shows
       real evidence; anything else comes back as lines. Every other market keeps the rule it
       had, untouched, so Egypt's behaviour does not change because the United Kingdom's did. */
    const status = strict
      ? ((spread >= STRICT_SPREAD && top[0].score >= STRICT_MIN_SCORE && !tie && !thin)
          ? 'single' : 'ambiguous')
      : (top.length === 1 || stateLeads || (spread >= 0.18 && !tie && !thin)
          ? (thin ? 'ambiguous' : 'single')
          : (differingRates || tie || thin ? 'ambiguous' : 'single'));

    return {
      status,
      query: text,
      headings: picked.map((p) => ({ hs4: p.h.hs4, en: p.h.en, ar: p.h.ar, score: +p.s.toFixed(2) })),
      aliasHits: aliasHits.map((a) => ({ term: a.term, hs4: a.hs4 })),
      candidates: top.concat(specialUseExtra(top, cands)).map((c) => ({
        code: c.line.code, hs6: c.line.hs6, hs4: c.line.hs4,
        ar: c.line.ar, en: c.line.en, score: +c.score.toFixed(2), matched: c.matched,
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

  /* The heading's own wording, by its four-digit code. A line carries a description in the
     schedule's language and sometimes only that, so anything that has to print a heading
     beside another heading in a reader's language needs this lookup rather than a line. */
  function headingFor(hs4) {
    const h = headings.find((x) => x.hs4 === String(hs4 || ''));
    return h ? { hs4: h.hs4, en: h.en || '', ar: h.ar || '' } : null;
  }

  return { byCode, byText, headingFor };
}
