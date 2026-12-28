// A market's chapter files, unpacked from the archive the repository carries.
//
// Every market except eg is committed as data/tariffs/<market>.tar.xz, because the extracted
// chapters are too large to keep in the tree. A test that reads a chapter therefore cannot assume
// the directory exists: on a fresh checkout it does not, and the read fails with ENOENT for a file
// nothing in the run creates. This unpacks the chapters a test names into a temporary directory and
// hands back the directory holding them, in the shape createLocalStore expects.
//
// Deterministic and offline: the bytes come from the repository, not from a fetch, and the same
// archive always unpacks to the same files. Only the named chapters are written out, so the cost is
// a few files rather than the whole market (GB extracts to 0.5 GB). If tar is missing, or the
// archive does not hold a chapter the test named, this throws: a skipped test in a clean tree is
// the same as no test.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = path.resolve(import.meta.dirname, '..', '..');
const unpacked = new Map();

export function marketChapters(market, chapters) {
  const want = [...chapters].map((n) => String(n).padStart(2, '0')).sort();
  const key = `${market}:${want.join(',')}`;
  if (unpacked.has(key)) return unpacked.get(key);

  const archive = path.join(root, 'data', 'tariffs', `${market}.tar.xz`);
  if (!fs.existsSync(archive)) throw new Error(`no tariff archive for ${market}: ${archive}`);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `tariff-${market}-`));
  process.on('exit', () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* temp */ } });
  execFileSync('tar', ['-xJf', archive, '-C', dir, ...want.map((n) => `chapters/ch-${n}.json`)], { stdio: 'pipe' });

  const out = path.join(dir, 'chapters');
  const short = want.filter((n) => !fs.existsSync(path.join(out, `ch-${n}.json`)));
  if (short.length) throw new Error(`${market}.tar.xz has no ch-${short.join(', ch-')}.json`);
  unpacked.set(key, out);
  return out;
}

/* The whole market, for the tests that scan every chapter. A test that checks the shard path
   answers like the whole-chapter path, or that a benchmark holds over a market's schedule, is
   testing the market and not a sample of it, so it gets the market: extracting a subset there
   would make it prove less than it claims. Cost is real (GB unpacks to about 0.5 GB) and is paid
   into a temporary directory that is removed on exit, not into the working copy. */
export function marketRoot(market) {
  const key = `${market}:*`;
  if (unpacked.has(key)) return unpacked.get(key);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `tariff-${market}-all-`));
  process.on('exit', () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* temp */ } });
  const inTree = path.join(root, 'data', 'tariffs', market, 'chapters');
  if (fs.existsSync(inTree)) {
    /* eg and au are committed extracted. Link the chapters in rather than copy them, so the test
       still reads the repository's own data and its build products land in the temporary root. */
    fs.symlinkSync(inTree, path.join(dir, 'chapters'));
  } else {
    const archive = path.join(root, 'data', 'tariffs', `${market}.tar.xz`);
    if (!fs.existsSync(archive)) throw new Error(`no chapters and no archive for ${market}: ${archive}`);
    execFileSync('tar', ['-xJf', archive, '-C', dir], { stdio: 'pipe' });
    if (!fs.existsSync(path.join(dir, 'chapters'))) throw new Error(`${market}.tar.xz does not unpack to chapters/`);
  }
  unpacked.set(key, dir);
  return dir;
}

/* Several markets in one temporary root laid out as <root>/<market>/chapters, which is the shape
   a store or the benchmark's depsFor expects when it is told to read somewhere other than the
   tree. Same rules: the bytes come from the committed archives, and a missing archive throws. */
export function marketsRoot(markets) {
  const want = [...new Set(markets)].sort();
  const key = `root:${want.join(',')}`;
  if (unpacked.has(key)) return unpacked.get(key);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tariff-markets-'));
  process.on('exit', () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* temp */ } });
  for (const market of want) {
    const into = path.join(dir, market);
    fs.mkdirSync(into, { recursive: true });
    const inTree = path.join(root, 'data', 'tariffs', market, 'chapters');
    if (fs.existsSync(inTree)) { fs.symlinkSync(inTree, path.join(into, 'chapters')); continue; }
    const archive = path.join(root, 'data', 'tariffs', `${market}.tar.xz`);
    if (!fs.existsSync(archive)) throw new Error(`no chapters and no archive for ${market}: ${archive}`);
    execFileSync('tar', ['-xJf', archive, '-C', into], { stdio: 'pipe' });
    if (!fs.existsSync(path.join(into, 'chapters'))) throw new Error(`${market}.tar.xz does not unpack to chapters/`);
  }
  unpacked.set(key, dir);
  return dir;
}

/* The chapters directory for a market, wherever it lives: the tree when it is committed extracted
   (eg, au), the whole market unpacked into a temporary directory when it is not (gb, ca, us).
   Whole market rather than a subset on purpose - the chapters a classifier reaches follow the
   titles it is given, so a fixed list would quietly stop covering the market the moment a title
   changed. */
export function chaptersDir(market) {
  const inTree = path.join(root, 'data', 'tariffs', market, 'chapters');
  if (fs.existsSync(inTree)) return inTree;
  return path.join(marketRoot(market), 'chapters');
}
