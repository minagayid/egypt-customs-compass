// What the catalogue actually covers, from the store's own index, and what Egypt
// actually carries, from the chapters themselves.
//
// This exists because three different quantities were being called "codes":
// 8,868 unique national codes, 19,303 published rate rows, and the previous
// release's 17,700 duty+VAT rows. The page must say which one it is counting,
// and must not imply coverage wider than the four jurisdictions in the index.
//
// Usage: node scripts/coverage.mjs [--base https://atlasworkbench.pages.dev] [--out data]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const BASE = opt('base', 'https://atlasworkbench.pages.dev');
const OUT = opt('out', path.join(root, 'data/customs'));

const res = await fetch(`${BASE}/data/tariffs/index.json`);
if (!res.ok) {
  console.error(`index: HTTP ${res.status}`);
  process.exit(1);
}
const index = await res.json();

// Egypt, counted from the chapters the engine reads.
const egDir = path.join(root, 'data/tariffs/eg/chapters');
const files = fs.readdirSync(egDir).filter((f) => /^ch-\d+\.json$/.test(f)).sort();
const rows = [];
for (const f of files) rows.push(...JSON.parse(fs.readFileSync(path.join(egDir, f), 'utf8')));
const codes = new Set(rows.map((r) => r.national_code));
const byComponent = {};
for (const r of rows) byComponent[r.component] = (byComponent[r.component] || 0) + 1;
const chaptersPresent = files.map((f) => f.match(/(\d+)\.json/)[1]);

const eg = index.stores.find((s) => s.jurisdiction === 'EG');
const coverage = {
  generated_from: `${BASE}/data/tariffs/index.json`,
  generated_at: index.generated_utc || null,
  // What the page may say it covers. Nothing outside this list.
  jurisdictions: index.stores.map((s) => ({
    code: s.jurisdiction,
    name_en: s.name_en,
    chapters: s.chapters.length,
    chapter_77: s.chapters.includes('77'),
    release: s.release.id,
    as_of: s.release.as_of_date,
    can_give_an_amount: s.jurisdiction === 'EG',
  })),
  not_in_the_catalogue: ['GB', 'CA'],
  // The three quantities, named for what they count.
  egypt: {
    commodity_codes: codes.size,
    rate_rows: rows.length,
    rate_rows_by_component: byComponent,
    duty_and_vat_rows: (byComponent.duty || 0) + (byComponent.vat || 0),
    chapters: chaptersPresent.length,
    chapters_present: chaptersPresent,
    chapters_absent: ['77'],
    chapter_77_note: 'Chapter 77 is reserved in the Harmonized System and has no page in the store; the store\'s own Australian release note says so. It is not covered and must not be presented as covered.',
  },
  // What the hero may say, in one line, with the counting named.
  hero: {
    en: `${codes.size.toLocaleString('en-US')} commodity codes across ${chaptersPresent.length} chapters, carrying ${rows.length.toLocaleString('en-US')} published rate rows. Egypt, the United States, Australia and the European Union; the United Kingdom and Canada are not in the catalogue.`,
    note: 'The 17,700 that appeared before was the previous release\'s duty and VAT row count, not a code count. Today that same measure is 18,313 rows, and the code count is 8,868.',
  },
};

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'coverage.json'), JSON.stringify(coverage, null, 2) + '\n');

console.log('jurisdictions:', coverage.jurisdictions.map((j) => `${j.code}(${j.chapters}ch${j.chapter_77 ? ',77' : ''})`).join(' '));
console.log('not in the catalogue:', coverage.not_in_the_catalogue.join(', '));
console.log('egypt: codes', coverage.egypt.commodity_codes, '| rate rows', coverage.egypt.rate_rows, '| duty+vat', coverage.egypt.duty_and_vat_rows, '| chapters', coverage.egypt.chapters);
console.log('by component:', JSON.stringify(coverage.egypt.rate_rows_by_component));
console.log('chapter 77 present in any store:', coverage.jurisdictions.some((j) => j.chapter_77));
console.log(`written ${path.join(OUT, 'coverage.json')}`);
