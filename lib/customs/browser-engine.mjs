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
  const [aliases, bilingual] = code === 'EG'
    ? await Promise.all([get(`${origin}/data/customs/aliases.json`), get(`${origin}/data/customs/bilingual.json`)])
    : [{}, {}];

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
    strict: code === 'GB' || code === 'CA',
  });

  /* The trained second opinion is two megabytes. It is only consulted when the words found
     nothing, so it is fetched the first time that happens and kept; a reader who never hits a
     refusal never pays for it. */
  let trained = null;
  let trainedTried = false;
  const loadTrained = async () => {
    if (trained || trainedTried) return trained;
    trainedTried = true;
    if (trainedModel === 'never') return null;
    try { trained = createTrained(await get(`${origin}/data/customs/heading-model.json`)); } catch { trained = null; }
    return trained;
  };
  if (trainedModel && trainedModel !== 'lazy' && trainedModel !== 'never') trained = trainedModel;

  const deps = () => ({ classifier, getChapterFor: () => stores.getChapter, env: {}, trained });

  return {
    market: code,
    headings,
    /** Answer a description the way the route would, in the page. */
    async estimate(input, value = {}) {
      const first = await handleEstimate({ input, kind: 'text', jurisdiction: code, value }, deps());
      if (first && first.ok) return first;
      /* A refusal is where the trained model speaks, so that is when it is worth fetching. */
      if (!trained && trainedModel === 'lazy') {
        const model = await loadTrained();
        if (model) return handleEstimate({ input, kind: 'text', jurisdiction: code, value }, deps());
      }
      return first;
    },
  };
}
