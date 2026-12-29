// The reader's engine, running in the page instead of on a Worker.
//
// A Pages Function has 10 ms of CPU on the free plan. This engine needs more than that for a real
// supplier title, so it failed intermittently with Error 1102. The page has no such budget: it can
// fetch the same shards and statistics the Worker would have fetched and score them itself, with
// the same modules the Worker imports. Nothing is duplicated, so nothing can drift.
//
// What a first query on a market moves: the trimmed index (52 to 113 KB compressed), one chapter's
// statistics (a few KB), and the shards for the headings it picked (tens of KB). After that the
// index and the statistics are cached, so a later query moves only its shards.

import { createClassifier } from './classify.mjs';
import { handleEstimate } from './handler.mjs';
import { createTrained } from './trained.mjs';
import { createHttpStore, createHttpShardStore } from './store.mjs';
import { createFxResolver } from './fx.mjs';

const MARKET_DIR = { EG: 'eg', AU: 'au', GB: 'gb', CA: 'ca' };

/** The index as the classifier expects it, from the trimmed shape the page fetches. */
export function headingsFromIndex(index) {
  const rows = (index && index.headings) || [];
  return rows.map((h) => ({
    hs4: h.h,
    ch: h.c,
    en: h.e || '',
    ar: h.a || '',
    hs6: (h.s || []).map(([k, d]) => ({ k, d })),
  }));
}

/**
 * Build the engine for one market.
 *
 * `fetchJson` and `storeFor` are injectable so the same engine can be tested against the files on
 * disk, where an answer that differs from the Worker's would be caught before a reader sees it.
 */
export async function createBrowserEngine({
  origin = '',
  market = 'EG',
  fetchJson = null,
  storeFor = null,
  trainedModel = 'lazy',
} = {}) {
  const code = String(market).toUpperCase();
  const dir = MARKET_DIR[code] || 'eg';
  const get = fetchJson || (async (url) => {
    const res = await fetch(url, { cache: 'force-cache' });
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    return res.json();
  });

  const index = await get(`${origin}/data/customs/index-${dir}.json`);
  const headings = headingsFromIndex(index);
  /* Egypt reads through its Arabic glossary and its trade-name list; the markets whose schedules
     are printed in English read through the English product-word dictionary, so a supplier's word
     for a thing does not have to match the schedule's word for it letter for letter. */
  const [aliases, bilingual] = code === 'EG'
    ? await Promise.all([get(`${origin}/data/customs/aliases.json`), get(`${origin}/data/customs/bilingual.json`)])
    : [await get(`${origin}/data/customs/english-aliases.json`), {}];

  const stores = storeFor
    ? storeFor({ headings, dir })
    : {
      getChapter: createHttpStore({ baseUrl: origin, headings, jurisdiction: dir }),
      getShards: createHttpShardStore({ baseUrl: origin, headings, jurisdiction: dir }),
    };

  const classifier = createClassifier({
    headings,
    aliases,
    bilingual,
    getChapter: stores.getChapter,
    getShards: stores.getShards,
    strict: code === 'GB' || code === 'CA' || code === 'AU',
  });

  /* The trained second opinion is two megabytes. It is only consulted when the words found
     nothing, so it is fetched the first time that happens and kept; a reader who never hits a
     refusal never pays for it. */
  let trained = null;
  let trainedGaveUp = false;
  /* A failed fetch is not a verdict on the model. It used to be recorded as tried, so one
     dropped request for this two-megabyte file turned every later sentence in the same page
     into a dictionary-only answer - the same words priced before that and refused after. The
     failure is retried, and only a definite answer is remembered. */
  const loadTrained = async () => {
    if (trained || trainedGaveUp) return trained;
    if (trainedModel === 'never') { trainedGaveUp = true; return null; }
    try { trained = createTrained(await get(`${origin}/data/customs/heading-model.json`)); }
    catch { trained = null; }
    return trained;
  };
  if (trainedModel && trainedModel !== 'lazy' && trainedModel !== 'never') trained = trainedModel;

  /* The route hands the handler its own origin for the agreement coverage file and a resolver for
     a value entered in another currency. The page needs the same two things, or an Egyptian
     answer that checked an agreement and converted a value would differ from the route's: the
     origin is empty because a relative URL resolves to this page's own, and the resolver is the
     same module the route uses. */
  const resolveFx = createFxResolver();
  const deps = () => ({
    classifier,
    getChapterFor: () => stores.getChapter,
    env: {},
    trained,
    baseUrl: origin,
    resolveFx: (base, quote) => resolveFx(base, quote, origin),
  });

  return {
    market: code,
    headings,
    /**
     * Answer the way the route would, in the page.
     *
     * Takes either a description or the payload the page would have posted, so every market's
     * text path can use it: Egypt posts {input, jurisdiction, value} with no kind, and a caller
     * that passed only a string would lose the value the Egyptian estimate needs.
     */
    async estimate(inputOrPayload, value = {}) {
      const payload = typeof inputOrPayload === 'string'
        ? { input: inputOrPayload, kind: 'text', value }
        : { ...(inputOrPayload || {}), kind: (inputOrPayload && inputOrPayload.kind) || 'text' };
      const ask = () => handleEstimate({
        input: payload.input,
        kind: payload.kind,
        jurisdiction: code,
        value: payload.value || {},
      }, deps());
      const first = await ask();
      if (first && first.ok) return first;
      /* A refusal is where the trained model speaks, so that is when it is worth fetching. */
      if (!trained && trainedModel === 'lazy') {
        const model = await loadTrained();
        if (model) return ask();
      }
      return first;
    },
  };
}
