#!/usr/bin/env node
/**
 * Does the gate say the same thing twice?
 *
 * A gate that blocks a deploy has to be deterministic: the same tree must produce the same
 * findings, or a red run cannot be told apart from a flake and the first thing anyone does
 * is re-run it until it is green. This runs the gate twice over the same fixtures and
 * compares the findings as sets, ignoring order, timing and the run timestamp.
 *
 *   node tests/gate/determinism.mjs                       # two runs over the fixtures
 *   node tests/gate/determinism.mjs --runs 3
 *   node tests/gate/determinism.mjs --compare a.json b.json   # two stored reports
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fingerprint } from './fingerprint.mjs';

const argv = process.argv.slice(2);
const opts = { runs: 2, fixture: 'tests/gate/fixtures', baseUrl: '', compare: [] };
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--runs') opts.runs = Number(argv[++i]);
  else if (a === '--fixture') opts.fixture = argv[++i];
  else if (a === '--base-url') opts.baseUrl = argv[++i];
  else if (a === '--compare') opts.compare = [argv[++i], argv[++i]];
  else { console.error(`unknown argument: ${a}`); process.exit(2); }
}

const load = async (file) => JSON.parse(await fs.readFile(file, 'utf8'));

function compare(reports) {
  const sets = reports.map((r) => new Set((r.findings || []).map(fingerprint)));
  const counts = reports.map((r) => r.routes);
  const first = sets[0];
  const problems = [];
  for (const [i, s] of sets.entries()) {
    for (const k of s) if (!first.has(k)) problems.push(`run ${i + 1} has a finding run 1 did not: ${k}`);
    for (const k of first) if (!s.has(k)) problems.push(`run ${i + 1} is missing a finding run 1 had: ${k}`);
  }
  if (new Set(counts).size > 1) problems.push(`the walks covered different numbers of routes: ${counts.join(', ')}`);
  return { problems, sets, counts };
}

async function runGate(out) {
  const args = ['tests/gate/atlas-gate.mjs', '--json', out, '--canonical-origin', 'https://gate.test', '--workers', '2'];
  if (opts.baseUrl) args.push('--base-url', opts.baseUrl);
  else args.push('--fixture', opts.fixture);
  const started = Date.now();
  const code = await new Promise((resolve) => {
    const child = spawn(process.execPath, args, { encoding: 'utf8' });
    child.stdout.on('data', () => {});
    child.stderr.on('data', () => {});
    child.on('close', resolve);
  });
  return { code, ms: Date.now() - started, report: await load(out) };
}

if (opts.compare.length === 2) {
  const { problems } = compare([await load(opts.compare[0]), await load(opts.compare[1])]);
  if (problems.length) { for (const p of problems.slice(0, 20)) console.log(p); console.log(`determinism: ${problems.length} difference(s)`); process.exit(1); }
  console.log('determinism: the two reports agree');
  process.exit(0);
}

const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'gate-determinism-'));
const reports = [];
for (let i = 0; i < opts.runs; i++) {
  const out = path.join(dir, `run-${i + 1}.json`);
  const res = await runGate(out);
  if (res.code !== 0) { console.error(`run ${i + 1} exited ${res.code}`); process.exit(2); }
  reports.push(res.report);
  console.log(`run ${i + 1}: ${res.report.findings.length} findings over ${res.report.routes} routes in ${(res.ms / 1000).toFixed(1)} s`);
}
const { problems } = compare(reports);
if (problems.length) {
  for (const p of problems.slice(0, 20)) console.log(p);
  console.log(`determinism: ${problems.length} difference(s) across ${opts.runs} run(s)`);
  process.exit(1);
}
console.log(`determinism: ${opts.runs} runs agree, ${reports[0].findings.length} findings each`);
