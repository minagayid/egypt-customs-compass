// The Australian store prints its line text in English and its headings nowhere:
// every row carries a national code and a label, and the four-digit heading has
// no name of its own. The classifier needs one, so it is taken from the lines
// beneath it: the shortest label in the heading names the heading, and the
// shortest label for each six-digit subheading names the subheading. Nothing is
// invented here; every word comes from a row in the store.
//
//   node scripts/build-au-headings.mjs  >  data/customs/headings-au.json

import fs from 'node:fs';
import path from 'node:path';

const dir = path.resolve('data/tariffs/au/chapters');
const byHs4 = new Map();

for (const file of fs.readdirSync(dir).sort()) {
  if (!/^ch-\d+\.json$/.test(file)) continue;
  for (const r of JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'))) {
    const code = String(r.national_code || '').replace(/[^0-9]/g, '');
    if (code.length < 6) continue;
    const hs4 = code.slice(0, 4);
    const hs6 = code.slice(0, 6);
    const label = String(r.label_en || '').trim();
    if (!label) continue;
    let h = byHs4.get(hs4);
    if (!h) { h = { hs4, ch: code.slice(0, 2), labels: new Set(), ar: '', hs6: new Map() }; byHs4.set(hs4, h); }
    h.labels.add(label);
    const prev = h.hs6.get(hs6);
    if (!prev || label.length < prev.length) h.hs6.set(hs6, label);
  }
}

// "Other" names half the schedule and describes nothing, so a heading takes the
// longest label beneath it that is not one of those placeholders.
const PLACEHOLDER = /^(other|parts|other articles|similar articles)[\s.,;]*$/i;
const nameOf = (labels) => {
  const real = [...labels].filter((l) => !PLACEHOLDER.test(l));
  const pool = real.length ? real : [...labels];
  return pool.reduce((a, b) => (b.length > a.length ? b : a), '');
};

const headings = [...byHs4.values()]
  .sort((a, b) => a.hs4.localeCompare(b.hs4))
  .map((h) => ({
    hs4: h.hs4,
    ch: h.ch,
    en: nameOf(h.labels),
    ar: '',
    hs6: [...h.hs6.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([k, d]) => ({ k, d })),
  }));

process.stdout.write(JSON.stringify({ jurisdiction: 'AU', generated_from: 'data/tariffs/au/chapters', headings }, null, 1));
