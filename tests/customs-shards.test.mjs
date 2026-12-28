// The heading shards must not change a single answer.
//
// The reader's path used to fetch a whole chapter and tokenise every line in it to score the six
// headings it had already picked. A Pages Function has 10 ms of CPU on the free plan, so that
// request failed intermittently with Error 1102. The shards carry the picked headings' lines with
// their token counts, plus the statistics of the whole chapter, so the scores are identical by
// construction: same tf, same idf, same avg and N.
//
// This test holds that construction to it. If a later change to the scorer, the tokeniser or the
// build script makes the two paths disagree, this fails on ten titles instead of on a reader.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

import { createClassifier } from '../lib/customs/classify.mjs';
import { createLocalStore, createLocalShardStore } from '../lib/customs/store-local.mjs';
import { handleEstimate } from '../lib/customs/handler.mjs';
import { marketRoot } from './helpers/tariff-archive.mjs';

const root = path.resolve(import.meta.dirname, '..');

/* The shards are a build product, not a commit (5,600 files that Pages counts against its file
   limit). Build them for a market the first time this test needs them. */
/* Build the shards for the whole market, from the market's own archive, into the temporary
   directory that archive was unpacked into. The test compares the shard path with the
   whole-chapter path over the same chapters, so a subset would prove less than it claims. */
function ensureShards(dir) {
  const market = marketRoot(dir);
  const shardDir = path.join(market, 'headings');
  if (fs.existsSync(shardDir) && fs.readdirSync(shardDir).length) return market;
  execFileSync(process.execPath, [path.join(root, 'scripts', 'customs-shards.mjs'), dir,
    '--chapters-dir', path.join(market, 'chapters'), '--out-dir', market], { stdio: 'ignore' });
  return market;
}
const MARKETS = { EG: 'eg', AU: 'au', GB: 'gb', CA: 'ca' };
const TITLES = [
  'Buy & Import Digital Thermometers | Bazaarex, Spain',
  '250ml-1000ml Marasca Olive Oil Glass Bottles with Cork Lid',
  'Hot Selling Large Power 15kw 2930 Rpm Three Phase AC Electric Motors',
  'stainless steel vacuum flask 500ml with bamboo lid',
  'cotton bed sheets king size 300 thread count',
  'lithium ion battery pack 48v 20ah',
  'solar panel 550w monocrystalline',
  'roasted coffee beans 1kg bag',
  'leather handbag with shoulder strap',
  'passenger car 1600cc petrol sedan',
];

function deps(market, getShards) {
  const dir = MARKETS[market];
  const headings = JSON.parse(fs.readFileSync(
    path.join(root, 'data', 'customs', dir === 'eg' ? 'headings.json' : `headings-${dir}.json`), 'utf8')).headings;
  const chapters = path.join(marketRoot(dir), 'chapters');
  const store = createLocalStore({ egDir: chapters, headings });
  const bilingual = market === 'EG' ? JSON.parse(fs.readFileSync(path.join(root, 'data', 'customs', 'bilingual.json'))) : {};
  const aliases = market === 'EG' ? JSON.parse(fs.readFileSync(path.join(root, 'data', 'customs', 'aliases.json'))) : {};
  return {
    classifier: createClassifier({ headings, aliases, bilingual, getChapter: store, getShards, strict: market === 'GB' || market === 'CA' }),
    getChapterFor: () => store,
    env: {},
  };
}

const shape = (a) => JSON.stringify({
  ok: a.ok,
  needs_choice: !!a.needs_choice,
  line: a.line && a.line.code,
  candidates: (a.candidates || []).map((c) => c.code),
  status: a.classification && a.classification.status,
  confidence: a.classification && a.classification.confidence,
});

for (const market of Object.keys(MARKETS)) {
  test(`${market}: the shard path answers exactly as the whole-chapter path`, async () => {
    ensureShards(MARKETS[market]);
    const dir = MARKETS[market];
    const shards = createLocalShardStore({
      dir: path.join(root, 'data', 'tariffs', dir, 'chapters'),
      headings: JSON.parse(fs.readFileSync(
        path.join(root, 'data', 'customs', dir === 'eg' ? 'headings.json' : `headings-${dir}.json`), 'utf8')).headings,
    });
    const whole = deps(market, null);
    const sharded = deps(market, shards);
    for (const text of TITLES) {
      const a = await handleEstimate({ input: text, kind: 'text', jurisdiction: market }, whole);
      const b = await handleEstimate({ input: text, kind: 'text', jurisdiction: market }, sharded);
      assert.equal(shape(b), shape(a), `${market} changed the answer for: ${text}`);
    }
  });
}

test('the shards and the statistics are built for every market', () => {
  for (const dir of Object.values(MARKETS)) {
    const market = ensureShards(dir);
    const shardDir = path.join(market, 'headings');
    const statsDir = path.join(market, 'heading-stats');
    assert.ok(fs.existsSync(shardDir), `${dir} has no heading shards`);
    assert.ok(fs.readdirSync(statsDir).length > 0, `${dir} has no chapter statistics`);
    const one = fs.readdirSync(statsDir)[0];
    const stats = JSON.parse(fs.readFileSync(path.join(statsDir, one), 'utf8'));
    assert.ok(Array.isArray(stats.idf) && stats.idf.length > 0, `${dir}/${one} carries no idf`);
    assert.ok(stats.avg > 0 && stats.N > 0, `${dir}/${one} carries no average or count`);
  }
});
