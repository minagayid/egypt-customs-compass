#!/usr/bin/env node
// Model-layer eval for the Atlas site.
// Runs a fixed case set against a base URL and scores what comes back, so a
// change to a prompt, a model or a parameter is a number before and after.
// Usage: node eval.mjs --base https://atlasworkbench.pages.dev --out results.json [--only talk,compose]
import { readFileSync, writeFileSync } from 'node:fs';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, x, i, arr) => {
  if (x.startsWith('--')) a.push([x.slice(2), arr[i + 1]]);
  return a;
}, []));
const BASE = args.base || 'https://atlasworkbench.pages.dev';
const OUT = args.out || 'results.json';
const ONLY = args.only ? args.only.split(',') : null;
const cases = JSON.parse(readFileSync(new URL('./cases.json', import.meta.url), 'utf8'));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const words = (s) => String(s || '').trim().split(/\s+/).filter(Boolean).length;
const NOVELTY = /\b(?:novel(?:ty)?|patent(?:ed|ing)?|non-?obvious|inventive step)\b/i;

async function post(path, body, timeoutMs = 90000) {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(BASE + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* keep text */ }
    return { status: res.status, ms: Date.now() - started, json, text: json ? null : text.slice(0, 400) };
  } catch (error) {
    return { status: 0, ms: Date.now() - started, json: null, text: String(error && error.message || error) };
  } finally {
    clearTimeout(timer);
  }
}

/* ---------------------------------------------------------------- talk */
// A talk turn is good when it parsed, it engaged with the idea, it named what
// it still does not know, and it did not write novelty language.
function scoreTalk(r) {
  const j = r.json || {};
  const checks = {
    ok_status: r.status === 200,
    has_reply: typeof j.reply === 'string' && j.reply.trim().length > 0,
    under_120_words: words(j.reply) > 0 && words(j.reply) <= 120,
    brief_problem: Boolean(j.brief && j.brief.problem),
    asks_for_missing: Array.isArray(j.missing) && j.missing.length > 0,
    no_novelty: !NOVELTY.test(String(j.reply || '')),
    ends_with_question: /\?\s*$/.test(String(j.reply || '').trim()),
    no_restatement: !/^(the device|the system|a system to|this device)/i.test(String(j.reply || '').trim()),
    names_two_options: /(another option|one option|option (1|one)|alternatively|, or |\bor a\b|\bwhile (using|a|the)\b|\bversus\b)/i.test(String(j.reply || '')),
  };
  return { checks, score: Object.values(checks).filter(Boolean).length, max: Object.keys(checks).length };
}

/* ------------------------------------------------------------- compose */
// The invention is good when every required part is there, the unknown
// numbers are marked as unknown rather than invented, and nothing reads as a
// patent claim.
function scoreCompose(r) {
  const j = r.json || {};
  const parts = Array.isArray(j.parts) ? j.parts : [];
  const assembly = Array.isArray(j.assembly) ? j.assembly : [];
  const marked = parts.filter((p) => /to be (chosen|measured)/i.test(String(p.material || '') + ' ' + String(p.size || ''))).length;
  const invented = parts.filter((p) => /\d+\s*(mm|cm|g|kg|ml|l)\b/i.test(String(p.size || ''))).length;
  const checks = {
    ok_status: r.status === 200,
    title: Boolean(j.title),
    summary: Boolean(j.summary),
    parts_3plus: parts.length >= 3,
    assembly_6plus: assembly.length >= 6,
    use: Boolean(j.use),
    no_novelty: !NOVELTY.test(`${j.title || ''} ${j.summary || ''} ${j.use || ''}`),
    unknowns_marked: parts.length === 0 ? false : marked > 0 || invented === 0,
  };
  return { checks, score: Object.values(checks).filter(Boolean).length, max: Object.keys(checks).length, parts: parts.length, assembly: assembly.length };
}

/* --------------------------------------------------------------- image */
function scoreImage(r) {
  const j = r.json || {};
  const prompt = String(j.prompt || '');
  const checks = {
    ok_status: r.status === 200,
    workers_ai: j.kind === 'workers_ai',
    has_image: Boolean(j.dataUrl || j.url),
    prompt_clean: prompt.length > 20 && !/\[object Object\]/.test(prompt),
  };
  return { checks, score: Object.values(checks).filter(Boolean).length, max: Object.keys(checks).length, kind: j.kind || null, reason: j.reason || null };
}

const results = { base: BASE, at: new Date().toISOString(), talk: [], compose: [], image: [] };

if (!ONLY || ONLY.includes('talk')) {
  for (const c of cases.talk) {
    const r = await post('/api/innovator/talk', { mode: 'talk', messages: [{ role: 'user', content: c.message }] });
    results.talk.push({ id: c.id, ...r, ...scoreTalk(r) });
    await sleep(1200);
  }
}
if (!ONLY || ONLY.includes('compose')) {
  for (const c of cases.compose) {
    const r = await post('/api/innovator/talk', { mode: 'compose', messages: c.messages }, 120000);
    results.compose.push({ id: c.id, ...r, ...scoreCompose(r) });
    await sleep(1200);
  }
}
if (!ONLY || ONLY.includes('image')) {
  for (const c of cases.image) {
    const r = await post('/api/innovator/image', { concept: c.concept }, 120000);
    results.image.push({ id: c.id, ...r, ...scoreImage(r) });
    await sleep(1200);
  }
}

const tally = (rows) => rows.length
  ? { cases: rows.length, score: rows.reduce((a, x) => a + x.score, 0), max: rows.reduce((a, x) => a + x.max, 0) }
  : { cases: 0, score: 0, max: 0 };
results.summary = { talk: tally(results.talk), compose: tally(results.compose), image: tally(results.image) };
writeFileSync(OUT, JSON.stringify(results, null, 2));

for (const [name, t] of Object.entries(results.summary)) {
  console.log(`${name}: ${t.score}/${t.max} over ${t.cases} cases`);
  for (const row of results[name]) {
    const failed = Object.entries(row.checks).filter(([, v]) => !v).map(([k]) => k);
    console.log(`  ${row.id} ${row.score}/${row.max} ${row.status} ${row.ms}ms ${failed.length ? 'FAIL: ' + failed.join(',') : 'all pass'}${row.kind ? ' kind=' + row.kind : ''}`);
  }
}
