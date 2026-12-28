// Build time: split a chapter into one file per four-digit heading, and ship the chapter's
// statistics beside them.
//
//   node scripts/customs-shards.mjs <market> [--chapter NN]
//
// Why: the reader's query used to fetch a whole chapter (up to 10.6 MB for a preferential file)
// and tokenise every line in it to score six headings. A Pages Function has 10 ms of CPU on the
// free plan, so that request failed intermittently with Error 1102. The shards let a caller fetch
// the statistics and only the headings it picked, and score them identically, because the
// statistics are the ones the whole chapter would have produced.
//
// Additive: the chapter files stay exactly where they are, so nothing that reads them breaks.

import fs from 'node:fs';
import path from 'node:path';

import { chapterStats } from '../lib/customs/classify.mjs';

const root = path.resolve(import.meta.dirname, '..');
const market = (process.argv[2] || '').toLowerCase();
if (!market) { console.error('usage: node scripts/customs-shards.mjs <market> [--chapter NN] [--chapters-dir DIR] [--out-dir DIR]'); process.exit(2); }
const onlyIdx = process.argv.indexOf('--chapter');
const only = onlyIdx === -1 ? null : String(process.argv[onlyIdx + 1]).padStart(2, '0');

/* The chapters do not have to live in the tree. Every market except eg ships as
   data/tariffs/<market>.tar.xz, so on a fresh checkout there is no chapters directory until
   someone extracts the archive - and a script that can only read one hard-coded path turns that
   into a build failure rather than a readable one. --chapters-dir reads an unpacked copy anywhere;
   --out-dir writes the shards beside it, so a test can build them into a temporary directory and
   leave the tree exactly as it found it. Both default to the tree, so the shipped build is
   unchanged. */
const flag = (name) => {
  const i = process.argv.indexOf(name);
  return i === -1 ? null : process.argv[i + 1];
};
const dir = flag('--chapters-dir') || path.join(root, 'data', 'tariffs', market, 'chapters');
const outRoot = flag('--out-dir') || path.join(root, 'data', 'tariffs', market);
const shardDir = path.join(outRoot, 'headings');
const statsDir = path.join(outRoot, 'heading-stats');
fs.mkdirSync(shardDir, { recursive: true });
fs.mkdirSync(statsDir, { recursive: true });

const headingsPath = market === 'eg'
  ? path.join(root, 'data', 'customs', 'headings.json')
  : path.join(root, 'data', 'customs', `headings-${market}.json`);
const headings = JSON.parse(fs.readFileSync(headingsPath, 'utf8')).headings;

/* The same map the runtime builds: hs6 code -> its printed wording. */
function hs6MapFor(ch) {
  const out = new Map();
  for (const h of headings) {
    if (String(h.ch) !== ch) continue;
    for (const s of h.hs6 || []) out.set(s.k, s.d);
  }
  return out;
}

/* The plain chapter files are the reader's path; the per-agreement files are read by the rate
   lookup and are sharded separately, because Pages counts files and GB alone would pass the
   free plan's 20,000 with them included. */
const withPref = process.argv.includes('--pref');
const files = fs.readdirSync(dir).filter((f) => /^ch-\d{2}.*\.json$/.test(f)
  && (!only || f.startsWith(`ch-${only}`))
  && (withPref || !f.includes('.pref')));
let written = 0;
for (const file of files) {
  const rows = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
  const ch = file.slice(3, 5);
  const hs6 = hs6MapFor(ch);
  /* linesFromRows is the runtime's own row -> line mapping; the statistics must be built on the
     same objects or the shipped idf would describe a different corpus. */
  const { linesFromRows } = await import('../lib/customs/store.mjs');
  const lines = linesFromRows(rows);
  const { stats, tf } = chapterStats(lines, hs6);
  const base = file.replace(/\.json$/, '');
  fs.writeFileSync(path.join(statsDir, `${base}.json`), JSON.stringify(stats));

  const byHeading = new Map();
  for (const row of rows) {
    const hs4 = String(row.national_code || '').slice(0, 4);
    if (!byHeading.has(hs4)) byHeading.set(hs4, []);
    byHeading.get(hs4).push(row);
  }
  for (const [hs4, group] of byHeading) {
    /* One tf entry per LINE, in the order linesFromRows returns them, because a line can be
       printed on several rows (a duty row and a VAT row) and the runtime scores lines. */
    const codes = linesFromRows(group).map((l) => l.code);
    fs.writeFileSync(path.join(shardDir, `${base}.${hs4}.json`),
      JSON.stringify({ rows: group, tf: codes.map((c) => tf.get(c) || null) }));
    written += 1;
  }
  console.log(`${file}: ${rows.length} rows -> ${byHeading.size} shards, stats ${(fs.statSync(path.join(statsDir, `${base}.json`)).size / 1024).toFixed(0)} KB`);
}
console.log(`${market}: ${written} shard files written`);

/* The index the browser scores first: the same headings with the field names shortened, and
   nothing dropped. `k` stays because the hs6 wording is part of how a line is described, and a
   trimmed index that changes an answer is not a trim. Written beside the customs data so the
   page can fetch it the same way it fetches everything else. */
{
  const out = path.join(root, 'data', 'customs', `index-${market}.json`);
  const trimmed = { market, headings: headings.map((h) => ({ h: h.hs4, c: h.ch, e: h.en, a: h.ar, s: (h.hs6 || []).map((x) => [x.k, x.d]) })) };
  fs.writeFileSync(out, JSON.stringify(trimmed));
  console.log(`${market}: index ${(fs.statSync(out).size / 1024).toFixed(0)} KB`);
}
