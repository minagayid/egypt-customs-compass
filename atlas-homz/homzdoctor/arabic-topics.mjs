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

/* People write Arabic with the conjunction and the preposition attached: «وحرارة», «في الزور».
 * The dictionary holds the bare word, so «وحرارة» missed a curated mapping that «حرارة» had and
 * «التهاب في الزور» never reached «التهاب البلعوم». This splits a leading و/ف when what is left
 * is something the index or the curated map knows, and drops the prepositions that carry no
 * symptom, so the words that do carry one are adjacent again. Nothing is guessed: a token is
 * only split when the remainder is already a known word. */
const PREPOSITIONS = new Set(['في', 'من', 'علي', 'عن', 'مع']);
/* «حرارة» is a fever when it is the body's, and the room's temperature when it is not, and the
 * curated map cannot tell them apart on its own. A room is named next to it when it is the room's:
 * within three words either side is close enough for «اوضتي فيها حرارة عالية والجو حر» and far
 * enough that «حرارة خفيفة من تلات أيام» still reads as a fever. Without this the page told a
 * person with a hot bedroom that they might have a fever. */
const AMBIENT_STEMS = ['جو', 'غرف', 'اوض', 'بيت', 'شارع', 'هوا', 'بره', 'خارج'];
const isAmbient = (word) => {
  let w = word;
  if (w.length > 2 && (w[0] === 'و' || w[0] === 'ف')) w = w.slice(1);
  if (w.startsWith('ال')) w = w.slice(2);
  return AMBIENT_STEMS.some((stem) => w.startsWith(stem));
};
const AMBIENT_WORDS = new Set(['حراره']);
/* Whose heat it is. A room named nearby makes the heat the room's, unless the person says the heat
 * is theirs: «الجو حر وعندي حرارة» is a fever reported while complaining about the weather, and the first
 * version of the ambient guard suppressed it - the same complaint read differently depending on
 * word order. A possession marker before the word, with no room named between the two, keeps the
 * fever. */
const isPossessive = (word) => {
  let w = word;
  if (w.length > 2 && (w[0] === 'و' || w[0] === 'ف')) w = w.slice(1);
  return w.startsWith('عند') || w.startsWith('جسم') || w.startsWith('فين') || w.startsWith('حاس');
};
function splitToken(word, index) {
  const known = (w) => index.keys.has(w) || Boolean(index.curated[w]) || index.strong.has(w);
  const out = [];
  let current = word;
  for (let pass = 0; pass < 2; pass += 1) {
    if (current.length > 2 && (current[0] === 'و' || current[0] === 'ف')) {
      const rest = current.slice(1);
      if (known(rest) && !known(current)) { out.push(current); current = rest; break; }
    }
    break;
  }
  out.push(current);
  return out;
}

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
    /* Build the matching stream: split attached conjunctions, drop prepositions, and keep each
     * token paired with the denial state of the clause word it came from. */
    const stream = [];
    words.forEach((word, i) => {
      for (const piece of splitToken(word, index)) {
        if (PREPOSITIONS.has(piece)) continue;
        stream.push({ word: piece, denied: Boolean(states[i]) });
      }
    });
    // A curated token is loud on its own: the clinician put it in because it names a topic a
    // reader would type, so it is not held to the strong-word list.
    const ambientNear = (i) => {
      for (let d = 1; d <= 3; d += 1) {
        if (stream[i - d] && isAmbient(stream[i - d].word)) return true;
        if (stream[i + d] && isAmbient(stream[i + d].word)) return true;
      }
      return false;
    };
    /* A possession marker within two tokens before the heat, with no room named between them,
     * makes it the person's heat: «عندي حرارة في اوضتي والجو حر» is a fever in a hot room, and the room
     * comes after the heat, not instead of it. */
    const possessedNear = (i) => {
      for (let d = 1; d <= 2; d += 1) {
        const token = stream[i - d];
        if (!token) return false;
        if (isAmbient(token.word)) return false;
        if (isPossessive(token.word)) return true;
      }
      return false;
    };
    const curatedAt = stream.map((t, i) => Boolean(index.curated[t.word])
      && !(AMBIENT_WORDS.has(t.word) && !possessedNear(i) && ambientNear(i)));
    const tokens = stream.map((t, i) => (curatedAt[i] ? index.curated[t.word] : t.word));
    for (let len = Math.min(index.maxWindow, tokens.length); len >= 1; len -= 1) {
      for (let start = 0; start + len <= tokens.length; start += 1) {
        const phrase = tokens.slice(start, start + len).join(' ');
        const entry = index.keys.get(phrase);
        if (!entry) continue;
        // A denial covers its own clause: «مش عندي حرارة» is not a fever.
        if (stream[start].denied) continue;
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
