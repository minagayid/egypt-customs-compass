#!/usr/bin/env node
/**
 * Maintain tests/gate/baseline.json without letting it drift upwards by accident.
 *
 *   node tests/gate/baseline.mjs --reports gate-report.json gate-scenarios.json
 *   node tests/gate/baseline.mjs --reports r1.json r2.json --write --reason "why a count went up"
 *
 * Entries that no longer reproduce are dropped silently, because that is the list
 * shrinking, which is the point. A fingerprint that is not already in the file is only
 * added when --reason is given, and the reason is written into the file next to the
 * date, so a count going up is a decision with a sentence in the commit rather than a
 * quiet edit. Without --write it only prints what would change.
 */
import fs from 'node:fs/promises';

const args = { reports: [], write: false, reason: '', file: 'tests/gate/baseline.json' };
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a === '--reports') { args.reports = []; while (process.argv[i + 1] && !process.argv[i + 1].startsWith('--')) args.reports.push(process.argv[++i]); }
  else if (a === '--file') args.file = process.argv[++i];
  else if (a === '--reason') args.reason = process.argv[++i];
  else if (a === '--write') args.write = true;
  else if (a === '--prune-only') args.pruneOnly = true;
  else { console.error(`unknown argument: ${a}`); process.exit(2); }
}
if (!args.reports.length) { console.error('--reports <json...> is required'); process.exit(2); }

const fp = (f) => [f.assertion, f.route, f.rule || f.selector || '', String(f.width || ''), (f.message || '').replace(/\d+/g, '#').slice(0, 140)].join('|');

let current = { entries: [], notes: [] };
try {
  const raw = JSON.parse(await fs.readFile(args.file, 'utf8'));
  current = Array.isArray(raw) ? { entries: raw, notes: [] } : { entries: raw.entries || [], notes: raw.notes || [] };
} catch { /* first run */ }

const seen = new Set();
for (const file of args.reports) {
  const report = JSON.parse(await fs.readFile(file, 'utf8'));
  for (const f of report.findings || []) seen.add(fp(f));
}

const before = new Set(current.entries);
const removed = [...before].filter((k) => !seen.has(k));
const added = [...seen].filter((k) => !before.has(k));

console.log(`baseline: ${before.size} entries, ${removed.length} no longer reproduce, ${added.length} would be added`);
for (const k of removed) console.log(`  drop ${k}`);
for (const k of added) console.log(`  add  ${k}`);

if (args.pruneOnly) {
  const kept = current.entries.filter((k) => seen.has(k));
  console.log(`prune only: ${current.entries.length} -> ${kept.length} entries, nothing added`);
  if (!args.write) { console.log('dry run; pass --write to save'); process.exit(0); }
  const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
  const notes = [...current.notes, `${stamp}: ${current.entries.length - kept.length} entries pruned because they no longer reproduce. Nothing added.`];
  await fs.writeFile(args.file, JSON.stringify({ updated_at: new Date().toISOString(), notes, entries: kept.sort() }, null, 1) + '\n');
  console.log(`wrote ${args.file} with ${kept.length} entries`);
  process.exit(0);
}
if (added.length && !args.reason) {
  console.error('refusing to add entries without --reason: a count going up is a decision, not an edit');
  process.exit(1);
}
if (!args.write) { console.log('dry run; pass --write to save'); process.exit(0); }

const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
const notes = [...current.notes];
if (added.length) notes.push(`${stamp}: ${added.length} entr${added.length === 1 ? 'y' : 'ies'} added. ${args.reason}`);
if (removed.length) notes.push(`${stamp}: ${removed.length} entr${removed.length === 1 ? 'y' : 'ies'} no longer reproduce. Say in the commit whether that is a fix or a page that stopped existing.`);

await fs.writeFile(args.file, JSON.stringify({ updated_at: new Date().toISOString(), notes, entries: [...seen].sort() }, null, 1) + '\n');
console.log(`wrote ${args.file} with ${seen.size} entries`);
