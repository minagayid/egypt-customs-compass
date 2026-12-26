// The two public-domain files the page reads, and the rules for reading them.
//
// One fetch each from /data/homzdoctor/, no index, no key, no server: the browser asks for
// the file and does the matching itself. That keeps the page's promise that what a person
// types stays in their browser until they press the button, because a lookup on a prefix
// never leaves it.
//
// Two rules come from the shape of the data and are not negotiable here:
//
//   - Attribution is read out of the file's own source, licence and retrieved fields, never
//     typed into the page. A licence line that lives in the page is a line that drifts.
//   - The drug labels carry a dosage-directions field. It is never read. A page that decides
//     how urgent a case is and also quotes a label's directions is prescribing with extra
//     steps, and the one place a medicine reaches a person here is the clinician-gated OTC
//     table. `label()` below does not copy `d`, so no caller can render it by accident.
//
// What comes back is text for a person to read, not advice: the topic summary is MedlinePlus
// prose and the label text is the manufacturer's, both quoted with their source named.

export const PATHS = {
  topics: '/data/homzdoctor/medlineplus.json',
  labels: '/data/homzdoctor/drugs.json',
  tradeNames: '/data/homzdoctor/ca-trade-names.json',
};

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };

/** Text as the matcher sees it: lower case, no diacritics, one space between words. */
export function normalise(value) {
  return String(value == null ? '' : value)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ')
    .trim();
}

/**
 * A topic's summary and a label's prose are HTML and bullet characters, not plain text.
 * Some fields are lists (`a` also-called, `m` MeSH, `g` group), so they are joined rather
 * than stringified: "A,B,C" on a page reads like one word.
 */
export function plain(value, limit) {
  if (Array.isArray(value)) return value.map((part) => plain(part)).filter(Boolean).join(', ');
  const text = String(value == null ? '' : value)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&([a-z#0-9]+);/gi, (whole, name) => (ENTITIES[name.toLowerCase()] ?? whole))
    .replace(/[•·]/g, ' ')
    .replace(/\s+([.,;:!?)])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  if (!limit || text.length <= limit) return text;
  const cut = text.slice(0, limit);
  const stop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('; '));
  return (stop > limit * 0.5 ? cut.slice(0, stop + 1) : cut).trim() + '…';
}

/** The attribution line, from the file rather than from the page. */
export function attribution(payload) {
  const source = plain(payload && payload.source);
  const licence = plain(payload && payload.licence);
  const retrieved = plain(payload && payload.retrieved);
  const parts = [source, licence, retrieved ? 'retrieved ' + retrieved : ''].filter(Boolean);
  return { source, licence, retrieved, line: parts.join(' · ') };
}

function sortedIndex(payload, list, keyOf) {
  const items = (payload && Array.isArray(payload[list]) ? payload[list] : [])
    .map((entry) => ({ entry, key: normalise(keyOf(entry)) }))
    .filter((item) => item.key);
  items.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return items;
}

// First index whose key is >= prefix, so every match sits in one contiguous run.
function lowerBound(items, prefix) {
  let lo = 0;
  let hi = items.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (items[mid].key < prefix) lo = mid + 1; else hi = mid;
  }
  return lo;
}

function prefixRun(items, prefix) {
  const out = [];
  for (let i = lowerBound(items, prefix); i < items.length && items[i].key.startsWith(prefix); i += 1) {
    out.push(items[i].entry);
  }
  return out;
}

const topicIndex = new WeakMap();
const labelIndex = new WeakMap();

function topicsOf(payload) {
  if (!topicIndex.has(payload)) topicIndex.set(payload, sortedIndex(payload, 'topics', (topic) => topic && topic.t));
  return topicIndex.get(payload);
}

function labelsOf(payload) {
  if (!labelIndex.has(payload)) labelIndex.set(payload, sortedIndex(payload, 'labels', (label) => label && label.b));
  return labelIndex.get(payload);
}

/**
 * Topics whose title starts with something the person said.
 *
 * The window slides over the words and takes the longest phrase that starts a title, so
 * "my knee has hurt on stairs" finds "Knee Injuries" and not every topic containing "my".
 * Prefix only, as the data's shape allows: nothing here guesses at a synonym.
 */
// Words that start a sentence rather than a topic. "for two weeks" must not find "Foreign
// Bodies", and a one-word window has to clear a higher bar than a phrase does.
const STOP = new Set(['the', 'a', 'an', 'and', 'or', 'but', 'for', 'with', 'without', 'from', 'into',
  'over', 'under', 'after', 'before', 'when', 'while', 'since', 'because', 'that', 'this', 'these',
  'those', 'there', 'here', 'then', 'than', 'also', 'very', 'really', 'just', 'some', 'any', 'all',
  'more', 'most', 'less', 'much', 'many', 'every', 'each', 'other', 'another', 'same', 'such',
  'have', 'has', 'had', 'having', 'was', 'were', 'been', 'being', 'is', 'are', 'am', 'be', 'do',
  'does', 'did', 'doing', 'done', 'can', 'could', 'would', 'should', 'will', 'shall', 'may',
  'might', 'must', 'not', 'no', 'yes', 'my', 'me', 'i', 'im', 'we', 'our', 'you', 'your', 'he',
  'she', 'his', 'her', 'it', 'its', 'they', 'them', 'their', 'what', 'which', 'who', 'how', 'why',
  'now', 'today', 'yesterday', 'week', 'weeks', 'day', 'days', 'month', 'months', 'year', 'years',
  'time', 'times', 'got', 'get', 'gets', 'getting', 'feel', 'feels', 'feeling', 'felt', 'keep',
  'keeps', 'kept', 'went', 'go', 'goes', 'going', 'come', 'comes', 'came', 'say', 'says', 'said']);

export function findTopics(payload, text, limit = 3) {
  const items = topicsOf(payload);
  if (!items.length) return [];
  const words = normalise(text).split(' ').filter(Boolean);
  const found = new Map();
  const maxWindow = 4;
  for (let len = Math.min(maxWindow, words.length); len >= 1; len -= 1) {
    for (let i = 0; i + len <= words.length; i += 1) {
      const window = words.slice(i, i + len);
      // A window that opens with a function word is a sentence fragment, not a topic name.
      if (STOP.has(window[0])) continue;
      const phrase = window.join(' ');
      // A single word has to be long enough to mean something; the stop list above is what
      // keeps "for" out of "Foreign Bodies", so three letters is enough here ("gum", "ear").
      if (phrase.replace(/ /g, '').length < (len === 1 ? 3 : 5)) continue;
      for (const topic of prefixRun(items, phrase)) {
        /* A one-word window is a prefix, and a prefix is not a name: the word "test" in
           "Fictional test: a tooth aches" matched "Testicular Cancer", which on a dental page is
           harm, not noise. A single word must be a whole word of the title to count; a longer
           phrase may still open the title, because "gum disease" and "gum" are the same subject
           and "swell" is how people write "swelling". */
        if (len === 1 && normalise(topic.t).split(' ')[0] !== phrase) continue;
        /* A guardrail, not a fix: a single generic word was opening the most frightening
           title in the list by alphabetical accident. "my head hurts on one side" reached
           "Head and Neck Cancer" because a one-word window may open any title that starts
           with it and the tie-break is alphabetical, so cancer sorted above Head Injuries,
           Head Lice and Headache. A title that names a cancer is reachable by its own phrase
           - "skin cancer", "head and neck cancer" - and never by one body word. The matcher
           underneath is still a prefix run and still needs the work it needs; this stops the
           one case where being wrong is worse than saying nothing. */
        if (len === 1 && /cancer/i.test(topic.t)) continue;
        const key = normalise(topic.t);
        const previous = found.get(key);
        // The longest phrase that found this topic is the one worth keeping, because it is
        // the one closest to what the person actually said.
        if (!previous || len > previous.len) found.set(key, { len, topic });
      }
    }
  }
  return [...found.values()]
    .sort((a, b) => b.len - a.len || normalise(a.topic.t).localeCompare(normalise(b.topic.t)))
    .slice(0, limit)
    .map((hit) => hit.topic);
}

/**
 * Labels whose brand or generic name starts with a medicine the person listed.
 *
 * The textarea is one medicine per line with an optional dose after it, so the name is the
 * line up to the first digit. Prefix on brand or generic, as the file allows.
 */
export function findLabels(payload, text, limit = 3) {
  const items = labelsOf(payload);
  if (!items.length) return [];
  const lines = String(text == null ? '' : text)
    .split(/[\n,;]+/)
    .map((line) => normalise(String(line).replace(/[0-9].*$/, '')))
    .filter((name) => name.replace(/ /g, '').length >= 3);
  const found = new Map();
  const add = (entry, name) => {
    const key = normalise(entry.b) + '|' + normalise(entry.g);
    if (!found.has(key)) found.set(key, { entry, name });
  };
  for (const name of lines) {
    for (const entry of prefixRun(items, name)) add(entry, name);
    // A generic name is how most people write a medicine, and the brand index cannot see it.
    if (found.size < limit) {
      for (const item of items) {
        if (normalise(item.entry.g).startsWith(name)) add(item.entry, name);
      }
    }
  }
  // The closest name to what the person typed comes first: somebody who writes "ibuprofen"
  // is not asking about "ibuprofen and famotidine".
  return [...found.values()]
    .sort((a, b) => Math.abs(normalise(a.entry.b).length - a.name.length) - Math.abs(normalise(b.entry.b).length - b.name.length)
      || normalise(a.entry.b).localeCompare(normalise(b.entry.b)))
    .slice(0, limit)
    .map((hit) => hit.entry);
}

/** One label, as the page shows it. No dosage: the `d` field is never copied. */
export function label(label) {
  if (!label) return null;
  return {
    brand: plain(label.b),
    generic: plain(label.g),
    manufacturer: plain(label.m),
    product: plain(label.p),
    indications: plain(label.i, 420),
    warnings: plain(label.w, 420),
  };
}

/** One topic, as the page shows it. The URL is MedlinePlus's own. */
export function topic(topicEntry) {
  if (!topicEntry) return null;
  return {
    title: plain(topicEntry.t),
    summary: plain(topicEntry.s, 420),
    url: /^https:\/\/medlineplus\.gov\//.test(String(topicEntry.u || '')) ? topicEntry.u : '',
    alsoCalled: plain(topicEntry.a),
  };
}

const cache = new Map();

async function load(path, key, fetchImpl) {
  const doFetch = fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (!doFetch) return { ok: false, reason: 'no-fetch' };
  if (!cache.has(path)) {
    cache.set(path, (async () => {
      try {
        const response = await doFetch(path, { cache: 'force-cache' });
        if (!response || !response.ok) return { ok: false, reason: 'http-' + (response && response.status) };
        const payload = await response.json();
        if (!payload || !Array.isArray(payload[key])) return { ok: false, reason: 'shape' };
        return { ok: true, payload };
      } catch (error) {
        return { ok: false, reason: 'network' };
      }
    })());
  }
  return cache.get(path);
}

export function loadTopics(fetchImpl) {
  return load(PATHS.topics, 'topics', fetchImpl);
}

export function loadLabels(fetchImpl) {
  return load(PATHS.labels, 'labels', fetchImpl);
}

/**
 * Health Canada's product list, keyed by active ingredient.
 *
 * The file carries one row per ingredient with the product names the register
 * prints for it. It is not a catalogue of what is on a shelf, and nothing here
 * treats it as one: a name from this file is evidence that Health Canada lists
 * the product, not that it exists near the person reading the page.
 */
export function loadTradeNames(fetchImpl) {
  // The file's array is `ingredients`; the loader checks the shape against it.
  return load(PATHS.tradeNames, 'ingredients', fetchImpl);
}

/**
 * Canadian product names for the ingredients a person listed.
 *
 * The textarea is one medicine per line with an optional dose after it, so the
 * name is the line up to the first digit. A match is a prefix in either
 * direction: "metformin" finds "metformin", and "metformin hydrochloride" finds
 * "metformin" because the file's keys are the base ingredient.
 */
export function findTradeNames(payload, text, limit = 2) {
  const rows = (payload && Array.isArray(payload.ingredients) ? payload.ingredients : [])
    .map((row) => ({ ingredient: plain(row && row.i), names: (row && Array.isArray(row.n) ? row.n : []).map((n) => plain(n)).filter(Boolean) }))
    .filter((row) => row.ingredient && row.names.length);
  if (!rows.length) return [];
  const lines = String(text == null ? '' : text)
    .split(/[\n,;]+/)
    .map((line) => normalise(String(line).replace(/[0-9].*$/, '')))
    .filter((name) => name.replace(/ /g, '').length >= 3);
  const found = [];
  const seen = new Set();
  for (const name of lines) {
    for (const row of rows) {
      const key = normalise(row.ingredient);
      if (!key || seen.has(key)) continue;
      if (key === name || key.startsWith(name + ' ') || name.startsWith(key + ' ')) {
        seen.add(key);
        found.push(row);
        if (found.length >= limit) return found;
      }
    }
  }
  return found;
}

/** Tests only: forget a failed load so the next call tries again. */
export function forget() {
  cache.clear();
}
