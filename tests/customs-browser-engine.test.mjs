// The page's engine must answer exactly as the route does.
//
// The reader's path moves into the browser because a Pages Function has 10 ms of CPU on the free
// plan and a real supplier title needs more. That is only safe if the browser engine is the same
// engine: same classifier module, same shard store, same handler. This test builds both and
// compares them title by title, so a change to either one that the other does not get fails here.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

import { createBrowserEngine, headingsFromIndex } from '../lib/customs/browser-engine.mjs';
import { createClassifier } from '../lib/customs/classify.mjs';
import { createTrained } from '../lib/customs/trained.mjs';
import { handleEstimate } from '../lib/customs/handler.mjs';
import { createLocalStore, createLocalShardStore } from '../lib/customs/store-local.mjs';
import { marketRoot } from './helpers/tariff-archive.mjs';

const root = path.resolve(import.meta.dirname, '..');
const MARKETS = { EG: 'eg', AU: 'au', GB: 'gb', CA: 'ca' };
const TITLES = [
  'Buy & Import Digital Thermometers | Bazaarex, Spain',
  'Hot Selling Large Power 15kw 2930 Rpm Three Phase AC Electric Motors',
  '250ml-1000ml Marasca Olive Oil Glass Bottles with Cork Lid',
  'cotton bed sheets king size 300 thread count',
  'lithium ion battery pack 48v 20ah',
  'roasted coffee beans 1kg bag',
];

const shape = (a) => JSON.stringify({
  ok: a.ok,
  needs_choice: !!a.needs_choice,
  line: a.line && a.line.code,
  candidates: (a.candidates || []).map((c) => c.code),
  status: a.classification && a.classification.status,
  confidence: a.classification && a.classification.confidence,
});

/* The market's shards, built from its archive into a temporary directory, because a fresh
   checkout has no extracted chapters and no build products. */
function buildShards(dir) {
  const market = marketRoot(dir);
  const shardDir = path.join(market, 'headings');
  if (!fs.existsSync(shardDir) || !fs.readdirSync(shardDir).length) {
    execFileSync(process.execPath, [path.join(root, 'scripts', 'customs-shards.mjs'), dir,
      '--chapters-dir', path.join(market, 'chapters'), '--out-dir', market], { stdio: 'ignore' });
  }
  return market;
}

for (const [market, dir] of Object.entries(MARKETS)) {
  test(`${market}: the page's engine answers exactly as the route does`, async () => {
    const market = buildShards(dir);
    const headingsPath = path.join(root, 'data', 'customs', dir === 'eg' ? 'headings.json' : `headings-${dir}.json`);
    const headings = JSON.parse(fs.readFileSync(headingsPath, 'utf8')).headings;
    const store = createLocalStore({ egDir: path.join(market, 'chapters'), headings });
    const shards = createLocalShardStore({ dir: path.join(market, 'chapters'), headings });
    const bilingual = market === 'EG' ? JSON.parse(fs.readFileSync(path.join(root, 'data', 'customs', 'bilingual.json'))) : {};
    /* The route hands the English markets their product-word dictionary, so the comparison has to
       hand the same one to the server side or it compares two different engines. */
    const aliases = market === 'EG'
      ? JSON.parse(fs.readFileSync(path.join(root, 'data', 'customs', 'aliases.json')))
      : JSON.parse(fs.readFileSync(path.join(root, 'data', 'customs', 'english-aliases.json')));
    const model = JSON.parse(fs.readFileSync(path.join(root, 'data', 'customs', 'heading-model.json'), 'utf8'));
    const server = {
      classifier: createClassifier({ headings, aliases, bilingual, getChapter: store, getShards: shards, strict: market === 'GB' || market === 'CA' || market === 'AU' }),
      getChapterFor: () => store,
      env: {},
      trained: createTrained(model),
    };

    const engine = await createBrowserEngine({
      market,
      fetchJson: async (url) => JSON.parse(fs.readFileSync(path.join(root, url.replace(/^\//, '')), 'utf8')),
      storeFor: ({ headings: trimmed }) => ({
        getChapter: createLocalStore({ egDir: path.join(root, 'data', 'tariffs', dir, 'chapters'), headings: trimmed }),
        getShards: createLocalShardStore({ dir: path.join(root, 'data', 'tariffs', dir, 'chapters'), headings: trimmed }),
      }),
    });

    // The trimmed index must describe the same headings the route reads.
    const index = JSON.parse(fs.readFileSync(path.join(root, 'data', 'customs', `index-${dir}.json`), 'utf8'));
    assert.deepEqual(headingsFromIndex(index), headings, `${market}: the trimmed index is not the same headings`);

    for (const text of TITLES) {
      const a = await handleEstimate({ input: text, kind: 'text', jurisdiction: market }, server);
      const b = await engine.estimate(text);
      assert.equal(shape(b), shape(a), `${market} answered differently in the page: ${text}`);
    }

    /* Egypt and Australia post {input, jurisdiction, value} with no kind, so the engine has to
       take that payload as it stands: a caller that only understood {input} would send the whole
       Egyptian path back to the route, which is where the 1102 was found. The value has to travel
       too, or the answer would carry a rate with no amount under it. */
    const value = { invoice: 250000, freight: 12000, insurance: 1500, currency: 'EGP' };
    for (const text of TITLES) {
      const a = await handleEstimate({ input: text, kind: 'text', jurisdiction: market, value }, server);
      const b = await engine.estimate({ input: text, jurisdiction: market, value });
      assert.equal(shape(b), shape(a), `${market} answered differently for a page payload: ${text}`);
    }
  });
}
