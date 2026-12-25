// POST /api/customs/estimate
//
//   { "input": "<code | description | link>", "kind": "code|text|link|image",
//     "image": "data:image/jpeg;base64,...",
//     "value": { "invoice": 0, "freight": 0, "insurance": 0, "currency": "EGP" } }
//
// Returns the tariff line, the percentage it carries, and the amount owed on the
// value given. Nothing is stored, nothing is sent anywhere except the page or
// the model used to read a link or a photograph.
//
// The tariff is read from the store the site already publishes; only the
// heading wording and the two word lists are shipped alongside this route.

import { createClassifier } from '../../../lib/customs/classify.mjs';
import { createTrained } from '../../../lib/customs/trained.mjs';
import { createHttpStore, createHttpShardStore } from '../../../lib/customs/store.mjs';
import { handleEstimate } from '../../../lib/customs/handler.mjs';
import { createFxResolver } from '../../../lib/customs/fx.mjs';

let ready = null;
const resolveFx = createFxResolver();

async function loadJson(url) {
  const res = await fetch(url, { cf: { cacheTtl: 86400, cacheEverything: true } });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.json();
}

export async function engine(origin) {
  if (!ready) {
    ready = (async () => {
      const base = `${origin}/data/customs`;
      const [headings, headingsAu, headingsGb, headingsCa, aliases, bilingual, englishAliases] = await Promise.all([
        loadJson(`${base}/headings.json`),
        loadJson(`${base}/headings-au.json`),
        loadJson(`${base}/headings-gb.json`),
        loadJson(`${base}/headings-ca.json`),
        loadJson(`${base}/aliases.json`),
        loadJson(`${base}/bilingual.json`),
        /* Everyday English product words and the heading each one belongs to, for the markets whose
           schedules are printed in English. Without it a supplier's word for a thing has to match
           the schedule's word for it letter for letter, and it usually does not. */
        loadJson(`${base}/english-aliases.json`),
      ]);
      const getChapter = createHttpStore({ baseUrl: origin, headings: headings.headings });
      const getChapterAu = createHttpStore({ baseUrl: origin, headings: headingsAu.headings, jurisdiction: 'au' });
      /* The Australian schedule prints its line text in English, so the Egyptian
         glossary and trade-name lists would only add words that cannot match.
         Its classifier gets the headings and nothing else. */
      /* One classifier per market, each reading that market's own headings and chapters. The
         Egyptian glossary and trade-name lists are Arabic and name Egyptian lines, so only
         Egypt gets them; every other market is classified from the English wording its own
         schedule prints. */
      const getChapterGb = createHttpStore({ baseUrl: origin, headings: headingsGb.headings, jurisdiction: 'gb' });
      const getChapterCa = createHttpStore({ baseUrl: origin, headings: headingsCa.headings, jurisdiction: 'ca' });
      /* The reader's path reads heading shards and a statistics file instead of a whole chapter:
         the same scores, a fraction of the bytes, and a few milliseconds of CPU instead of
         forty, which is what a Pages Function has on the free plan. */
      const shards = {
        EG: createHttpShardStore({ baseUrl: origin, headings: headings.headings }),
        AU: createHttpShardStore({ baseUrl: origin, headings: headingsAu.headings, jurisdiction: 'au' }),
        GB: createHttpShardStore({ baseUrl: origin, headings: headingsGb.headings, jurisdiction: 'gb' }),
        CA: createHttpShardStore({ baseUrl: origin, headings: headingsCa.headings, jurisdiction: 'ca' }),
      };
      const classifiers = {
        EG: createClassifier({ headings: headings.headings, aliases, bilingual, getChapter, getShards: shards.EG }),
        /* Strict: the Australian schedule is printed in English, the reader's own language, so a
           thin match there is a matching failure rather than a translation gap. Measured on 208
           supplier titles: single-line answers 25% -> 34% right, right line present 15% -> 18%. */
        AU: createClassifier({ headings: headingsAu.headings, aliases: englishAliases, bilingual: {}, getChapter: getChapterAu, getShards: shards.AU, strict: true }),
        /* Strict: their schedules are printed in the reader's own language, so a thin match
           there is a matching failure rather than a translation gap, and an uncertain reading
           comes back as lines to choose from instead of one confident line. */
        GB: createClassifier({ headings: headingsGb.headings, aliases: englishAliases, bilingual: {}, getChapter: getChapterGb, getShards: shards.GB, strict: true }),
        CA: createClassifier({ headings: headingsCa.headings, aliases: englishAliases, bilingual: {}, getChapter: getChapterCa, getShards: shards.CA, strict: true }),
      };
      /* The trained heading classifier is a second opinion for descriptions the
         word lists cannot place. It is two megabytes of weights, fetched once
         per isolate and cached with the rest of the engine. */
      let trained = null;
      try {
        trained = createTrained(await loadJson(`${base}/heading-model.json`));
      } catch { trained = null; }
      return {
        trained,
        classifiers,
        getChapterFor: (jurisdiction) => ({
          AU: getChapterAu, GB: getChapterGb, CA: getChapterCa,
        }[jurisdiction] || getChapter),
        getChapter,
      };
    })();
  }
  return ready;
}

export const json = (body, status = 200) => new Response(JSON.stringify(body, null, 2), {
  status,
  headers: {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  },
});

export async function onRequestPost({ request, env }) {
  const origin = new URL(request.url).origin;
  const type = request.headers.get('content-type') || '';
  if (!/application\/json/i.test(type)) return json({ ok: false, error: { code: 'bad_content_type', message: 'send application/json' } }, 415);

  const raw = await request.text();
  if (raw.length > 3 * 1024 * 1024) return json({ ok: false, error: { code: 'too_large', message: 'the request is too large' } }, 413);

  let body;
  try { body = JSON.parse(raw); } catch { return json({ ok: false, error: { code: 'bad_json', message: 'the body is not JSON' } }, 400); }

  if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ok:false,error:{code:'bad_json'}},400);
  if (Object.hasOwn(body,'image') || String(body.kind||'').toLowerCase()==='image') return json({ok:false,error:{code:'review_photo_first'}},422);
  try {
    const { classifiers, getChapterFor, trained } = await engine(origin);
    const jurisdiction = String(body.jurisdiction || 'EG').toUpperCase();
    const classifier = classifiers[jurisdiction] || classifiers.EG;
    const answer = await handleEstimate(body, {
      classifier, getChapterFor, env, trained,
      /* The agreement coverage file is read from this site's own origin. A
         worker cannot resolve a path-only URL, so the origin travels with the
         call instead of being left for fetch to guess. */
      baseUrl: origin,
      resolveFx: (base, quote) => resolveFx(base, quote, origin),
    });
    return json(answer, answer.ok ? 200 : 422);
  } catch (e) {
    return json({ ok: false, error: { code: 'engine_failed', message: 'the engine could not answer' } }, 500);
  }
}

export async function onRequestGet() {
  return json({
    ok: false,
    error: { code: 'method', message: 'POST a JSON body: { "input": "iPhone 15" }' },
  }, 405);
}
