// Per-item answers for one benchmark set, so two commits can be diffed item by item.
// usage: node scripts/peritem.mjs <items.json> <out.json>
import fs from 'node:fs';
import { depsFor } from './customs-benchmark.mjs';
import { handleEstimate } from '../lib/customs/handler.mjs';

const [itemsPath, outPath] = process.argv.slice(2);
const items = JSON.parse(fs.readFileSync(itemsPath, 'utf8'));
const out = {};
for (const market of ['EG', 'AU', 'GB', 'CA']) {
  const deps = depsFor(market);
  out[market] = [];
  for (const item of items) {
    const truth = item.code.slice(0, 4);
    const exact = String(item.code);
    let rec = { text: item.text, truth, exact };
    try {
      const a = await handleEstimate({ input: item.text, kind: 'text', jurisdiction: market }, deps);
      const codes = a.ok ? (a.needs_choice ? (a.candidates || []).map((c) => String(c.code)) : [String(a.line && a.line.code)]) : [];
      rec.kind = !a.ok ? 'refused' : a.needs_choice ? 'candidates' : a.line ? 'single' : 'none';
      rec.codes = codes;
      rec.chapter_hit = codes.some((c) => c.slice(0, 4) === truth);
      rec.exact_hit = codes.some((c) => c.startsWith(exact));
    } catch (e) {
      rec.kind = 'error';
      rec.codes = [];
      rec.chapter_hit = false;
      rec.exact_hit = false;
    }
    out[market].push(rec);
  }
}
fs.writeFileSync(outPath, JSON.stringify(out));
console.log('wrote', outPath, Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.length])));
