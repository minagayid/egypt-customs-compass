// Heading names for a store whose schedule prints no heading names of its own.
//
//   node scripts/build-store-headings.mjs ca   > data/customs/headings-ca.json
//   node scripts/build-store-headings.mjs gb   > data/customs/headings-gb.json
//
// The classifier needs one name per four-digit heading. Where the publisher prints it we use
// it; where the store only carries line labels, the heading takes the longest label beneath it
// that is not a placeholder ("Other" names half a schedule and describes nothing), and each
// six-digit subheading takes its own shortest label. Every word comes from a row in the store.
import fs from 'node:fs';
import path from 'node:path';

const jurisdiction = (process.argv[2] || '').toLowerCase();
if (!jurisdiction) {
  process.stderr.write('usage: node scripts/build-store-headings.mjs <store-dir-name>\n');
  process.exit(2);
}
const dir = path.resolve(`data/tariffs/${jurisdiction}/chapters`);
const PLACEHOLDER = /^(other|parts|other articles|similar articles|other\b.{0,20})[\s.,;]*$/i;

const byHs4 = new Map();
for (const file of fs.readdirSync(dir).sort()) {
  if (!/^ch-\d+\.json$/.test(file)) continue;
  for (const r of JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'))) {
    const code = String(r.national_code || '').replace(/[^0-9]/g, '');
    if (code.length < 6) continue;
    const hs4 = code.slice(0, 4);
    const hs6 = code.slice(0, 6);
    // A Canadian line reads "Heading text. > Line text"; the line part is the product.
    const label = String(r.label_en || '').split('>').pop().trim();
    if (!label) continue;
    let h = byHs4.get(hs4);
    if (!h) { h = { hs4, ch: code.slice(0, 2), labels: new Set(), hs6: new Map() }; byHs4.set(hs4, h); }
    h.labels.add(label);
    const prev = h.hs6.get(hs6);
    if (!prev || label.length < prev.length) h.hs6.set(hs6, label);
  }
}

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

process.stdout.write(JSON.stringify({
  jurisdiction: jurisdiction.toUpperCase(),
  generated_from: `data/tariffs/${jurisdiction}/chapters`,
  headings,
}, null, 1));
