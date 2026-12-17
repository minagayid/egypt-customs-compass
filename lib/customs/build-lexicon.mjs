// Builds the classification lexicon from the published tariff stores.
//
// Nothing here invents a rate or a title: every heading and HS6 title is copied
// from a published store. Egypt carries the rates and the Arabic line text; the
// United States store supplies the English naming of the same HS6 subheadings,
// because the Egyptian store's own English field is a truncated copy of the
// Arabic one and cannot be searched in English.
//
// Usage: node src/build-lexicon.mjs --eg /tmp/tar/eg --us /tmp/tar/us --out data

import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = args.indexOf('--' + name);
  return i >= 0 && args[i + 1] ? args[i + 1] : dflt;
};
const EG_DIR = opt('eg', '/tmp/tar/eg');
const US_DIR = opt('us', '/tmp/tar/us');
const OUT = opt('out', 'data');

const readChapter = (dir, f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
const chapterFiles = (dir) => fs.readdirSync(dir).filter((f) => /^ch-\d+\.json$/.test(f)).sort();

const egRows = chapterFiles(EG_DIR).flatMap((f) => readChapter(EG_DIR, f));
const usRows = chapterFiles(US_DIR).flatMap((f) => readChapter(US_DIR, f));

const cut = (s, n) => (s && s.length > n ? s.slice(0, n).replace(/[\s,;:.-]+$/, '') : (s || ''));

// ---- English titles, from the US store's "A > B > C" label paths -----------
// A US label is the full path to a 10-digit line. The heading is the first
// segment. The HS6 wording is the shared path down to that subheading plus the
// segment that follows it, which is what separates it from its siblings.
const usPathsByHs6 = new Map();
const usHeadByHs4 = new Map();
for (const r of usRows) {
  const label = r.label_en;
  if (!label) continue;
  const code = r.national_code;
  const segs = label.split('>').map((s) => s.trim()).filter(Boolean);
  if (!segs.length) continue;
  const hs6 = code.slice(0, 6);
  const hs4 = code.slice(0, 4);
  const list = usPathsByHs6.get(hs6) || [];
  list.push(segs);
  usPathsByHs6.set(hs6, list);
  const head = segs[0];
  if (!usHeadByHs4.has(hs4) || head.length < usHeadByHs4.get(hs4).length) usHeadByHs4.set(hs4, head);
}

function hs6Wording(segsList) {
  // Longest common prefix across every line filed under this HS6.
  let prefix = segsList[0].slice();
  for (const segs of segsList.slice(1)) {
    let i = 0;
    while (i < prefix.length && i < segs.length && prefix[i] === segs[i]) i++;
    prefix = prefix.slice(0, i);
  }
  // The shared path past the heading is the subheading wording itself.
  const shared = prefix.slice(1).join(' > ');
  if (shared) return shared;
  // Fallback: the most common segment after the shared prefix.
  const tail = new Map();
  for (const segs of segsList) if (segs.length > prefix.length) {
    const s = segs[prefix.length];
    tail.set(s, (tail.get(s) || 0) + 1);
  }
  let disc = '';
  let bestN = 0;
  for (const [s, n] of tail) if (n > bestN) { disc = s; bestN = n; }
  return disc;
}

const usDiscByHs6 = new Map();
for (const [hs6, segs] of usPathsByHs6) usDiscByHs6.set(hs6, hs6Wording(segs));

// ---- Egyptian lines: one record per national code, rates joined -----------
const byCode = new Map();
for (const r of egRows) {
  const code = r.national_code;
  let rec = byCode.get(code);
  if (!rec) {
    rec = {
      code, hs6: code.slice(0, 6), hs4: code.slice(0, 4), ch: code.slice(0, 2),
      ar: r.label_ar || '', citation: r.legal_citation || '',
      effective_from: r.effective_from || null, duty: null, vat: null,
    };
    byCode.set(code, rec);
  }
  if (r.label_ar && r.label_ar.length > rec.ar.length) rec.ar = r.label_ar;
  const part = {
    method: r.method, rate_bps: r.rate_bps, raw: r.raw_rate_text,
    base: r.valuation_base, scope: r.origin_scope, regime: r.regime,
  };
  if (r.component === 'duty') rec.duty = part;
  else if (r.component === 'vat') rec.vat = part;
}

// ---- Heading text: the Egyptian wording the authority repeats -------------
const arByHs4 = new Map();
for (const rec of byCode.values()) {
  const bucket = arByHs4.get(rec.hs4) || new Map();
  bucket.set(rec.ar, (bucket.get(rec.ar) || 0) + 1);
  arByHs4.set(rec.hs4, bucket);
}

const hs6ByHs4 = new Map();
for (const rec of byCode.values()) {
  const set = hs6ByHs4.get(rec.hs4) || new Set();
  set.add(rec.hs6);
  hs6ByHs4.set(rec.hs4, set);
}

const headings = [];
for (const [hs4, bucket] of [...arByHs4.entries()].sort()) {
  let best = '';
  let bestN = -1;
  for (const [text, n] of bucket) if (n > bestN) { best = text; bestN = n; }
  headings.push({
    hs4,
    ch: hs4.slice(0, 2),
    en: cut(usHeadByHs4.get(hs4) || '', 240),
    ar: cut(best, 240),
    hs6: [...hs6ByHs4.get(hs4)].sort().map((k) => ({ k, d: cut(usDiscByHs6.get(k) || '', 90) })),
  });
}

fs.mkdirSync(OUT, { recursive: true });
const write = (name, obj) => {
  const p = path.join(OUT, name);
  fs.writeFileSync(p, JSON.stringify(obj));
  return `${p} ${(fs.statSync(p).size / 1024).toFixed(0)} KB`;
};

const built = new Date().toISOString();
console.log(write('headings.json', {
  version: 1,
  built_utc: built,
  note: 'Heading and HS6 wording copied from the published Egyptian and United States tariff stores. English wording is the United States naming of the same HS6 subheading. The "d" field is the segment that separates an HS6 from its siblings.',
  headings,
}));

const codes = [...byCode.values()];
console.log(write('lines.json', {
  version: 1,
  built_utc: built,
  jurisdiction: 'EG',
  release: 'EG-egyptian-customs-authority-tariff-2026-12-17',
  lines: codes,
}));

console.log(`headings ${headings.length}, codes ${codes.length}, ` +
  `hs6 with English wording ${codes.filter((r) => (usDiscByHs6.get(r.hs6) || '')).length}, ` +
  `hs4 with English heading ${headings.filter((h) => h.en).length}`);
