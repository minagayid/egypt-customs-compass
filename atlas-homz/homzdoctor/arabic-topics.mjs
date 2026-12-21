// The Arabic topics card: a fixed dictionary, matched deterministically, no generation.
//
// The English card matches MedlinePlus titles on a prefix of the words typed. Arabic has no
// such file: MedlinePlus is English. So the Arabic card reads a different file, built from
// Wikidata's P604 (MedlinePlus ID) — 1,981 items with an Arabic label, Arabic aliases, a
// one-line Arabic description and the MedlinePlus article each belongs to, CC0.
//
// What it shows is only ever a label, the description Wikidata carries, and a link. No Wikipedia
// text, no translation, no generated sentence: an encyclopedia article dressed as medical advice
// is worse than no card, and a machine translation of a medical phrase is a claim nobody reviewed.
//
// Three rules that are decisions rather than mechanics:
//
//   - Curated Egyptian synonyms win over literal labels. The dictionary is Modern Standard
//     Arabic and people write Egyptian, so «سخونية» is rewritten to «حمى» before matching. The
//     rewrite replaces the token, which is what makes precedence structural rather than a
//     tie-break nobody can see: a literal label containing «حرارة» cannot fire from that word.
//   - Negation uses the same clause and contrast logic as the red-flag table, not a new window.
//     A four-token window loses «مفيش حرارة بس عندي كحة», which is the same defect the red-flag
//     work spent an evening fixing.
//   - A single ordinary word is not a topic. A match has to be a phrase, or a word from the
//     strong list, because one word matching a topic is how a page starts guessing.

import { clauses, clauseStates } from './redflags.mjs';

/** The same normalisation the build script uses. Identical on purpose; a drift here is a bug. */
export function normAr(value) {
  return String(value == null ? '' : value)
    .replace(/ـ/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const cache = new WeakMap();

function indexOf(payload) {
  if (cache.has(payload)) return cache.get(payload);
  const keys = new Map();
  const add = (key, entry) => {
    const normal = normAr(key);
    if (!normal) return;
    if (!keys.has(normal)) keys.set(normal, entry);
  };
  for (const entry of payload.entries || []) {
    add(entry.ar, entry);
    for (const alias of entry.al || []) add(alias, entry);
  }
  const index = {
    keys,
    curated: payload.curated || {},
    strong: new Set(payload.strong || []),
    strongScore: Number(payload.strong_score) || 4,
    maxWindow: 4,
  };
  cache.set(payload, index);
  return index;
}

/**
 * Topics whose label or alias matches what the person wrote.
 *
 * Longest phrase first, score is the square of the phrase length, and the curated synonyms are
 * applied to the tokens before anything is looked up.
 */
export function matchArabicTopics(payload, text, options = {}) {
  if (!payload || !Array.isArray(payload.entries)) return [];
  const index = indexOf(payload);
  const limit = options.limit || 2;
  const found = new Map();
  for (const words of clauses(String(text || ''))) {
    const states = clauseStates(words);
    // A curated token is loud on its own: the clinician put it in because it names a topic a
    // reader would type, so it is not held to the strong-word list.
    const curatedAt = words.map((word) => Boolean(index.curated[word]));
    const tokens = words.map((word) => index.curated[word] || word);
    for (let len = Math.min(index.maxWindow, tokens.length); len >= 1; len -= 1) {
      for (let start = 0; start + len <= tokens.length; start += 1) {
        const phrase = tokens.slice(start, start + len).join(' ');
        const entry = index.keys.get(phrase);
        if (!entry) continue;
        // A denial covers its own clause: «مش عندي حرارة» is not a fever.
        if (states[start]) continue;
        if (len === 1 && !index.strong.has(phrase) && !curatedAt[start]) continue;
        const score = len === 1 ? index.strongScore : len * len;
        const key = entry.id + '|' + entry.ar;
        const previous = found.get(key);
        if (!previous || score > previous.score) found.set(key, { entry, score });
      }
    }
  }
  const ranked = [...found.values()].sort((a, b) => b.score - a.score
    || String(b.entry.ar || '').length - String(a.entry.ar || '').length
    || String(a.entry.ar).localeCompare(String(b.entry.ar)));
  if (ranked.length < 2) return ranked.slice(0, limit);
  // Two topics within a quarter of the top score are both worth showing; beyond that the top one
  // is the answer and the second is noise.
  const [first, second] = ranked;
  const close = second.score >= first.score * 0.75;
  return (close ? ranked.slice(0, 2) : ranked.slice(0, 1)).slice(0, limit);
}

/** The card's strings, exactly as the spec has them. */
export function arabicTopicCard(entry, options = {}) {
  if (!entry) return null;
  const url = String(entry.u || '');
  const safe = /^https:\/\/medlineplus\.gov\//.test(url) ? url : '';
  const line = entry.d
    ? entry.d
    : (entry.en ? 'الموضوع في MedlinePlus: ' + entry.en : '');
  const card = {
    title: entry.ar || '',
    line,
    link: safe,
    linkLabel: 'اقرأ أكثر في MedlinePlus (إنجليزي)',
    footer: 'المصدر: Wikidata (CC0). ده وصف تعريفي، مش تشخيص ولا نصيحة طبية.',
  };
  // Under an emergency banner the card is stripped to the label and the link: the banner has to
  // stay the loudest thing on the screen.
  if (options.emergency) return { title: card.title, line: '', link: card.link, linkLabel: card.linkLabel, footer: '' };
  return card;
}

const loaded = new Map();

export function loadArabicTopics(path = '/data/homzdoctor/arabic-topics.json', fetchImpl) {
  const doFetch = fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (!doFetch) return Promise.resolve({ ok: false, reason: 'no-fetch' });
  if (!loaded.has(path)) {
    loaded.set(path, (async () => {
      try {
        const response = await doFetch(path, { cache: 'force-cache' });
        if (!response || !response.ok) return { ok: false, reason: 'http-' + (response && response.status) };
        const payload = await response.json();
        if (!payload || !Array.isArray(payload.entries)) return { ok: false, reason: 'shape' };
        return { ok: true, payload };
      } catch (error) {
        return { ok: false, reason: 'network' };
      }
    })());
  }
  return loaded.get(path);
}

export function forget() {
  loaded.clear();
}
