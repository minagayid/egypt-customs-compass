import { readFileSync, writeFileSync } from 'node:fs';
const BASE = process.argv[2] || 'https://atlasworkbench.pages.dev';
const OUT = process.argv[3] || 'ab.json';
const cases = JSON.parse(readFileSync(new URL('./cases.json', import.meta.url), 'utf8')).talk;

const RULES = [
  'Follow these rules for the reply you are about to write.',
  'A reply has three parts and nothing else.',
  '1. Name the single unknown that decides the design, and say in one clause why it decides it.',
  '2. Give two concrete options for it, each in one sentence, with the trade-off between them stated plainly. Use only materials and mechanisms that exist and that you can name.',
  '3. Ask exactly one question, the one whose answer picks between the two options. End the reply with that question mark.',
  'Never open by restating the idea. Never write "the device will". No praise, no summary of what the person said.',
  'If the idea cannot work as described, say so in the first sentence and say what would make it work.',
  'If the person has already given everything the design needs, set ready to true and ask nothing.',
].join(' ');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const words = (s) => String(s || '').trim().split(/\s+/).filter(Boolean).length;
const NOVELTY = /\b(?:novel(?:ty)?|patent(?:ed|ing)?|non-?obvious|inventive step)\b/i;

function score(r) {
  const j = r.json || {};
  const reply = String(j.reply || '');
  const checks = {
    ok_status: r.status === 200,
    has_reply: reply.trim().length > 0,
    under_120_words: words(reply) > 0 && words(reply) <= 120,
    brief_problem: Boolean(j.brief && j.brief.problem),
    asks_for_missing: Array.isArray(j.missing) && j.missing.length > 0,
    no_novelty: !NOVELTY.test(reply),
    ends_with_question: /\?\s*$/.test(reply.trim()),
    no_restatement: !/^(the device|the system|a system to|this device)/i.test(reply.trim()),
    names_two_options: /(another option|one option|option (1|one)|alternatively|, or |\bor a\b|\bwhile (using|a|the)\b|\bversus\b)/i.test(reply),
  };
  return { checks, score: Object.values(checks).filter(Boolean).length, max: Object.keys(checks).length };
}

async function call(messages) {
  const t0 = Date.now();
  const res = await fetch(BASE + '/api/innovator/talk', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ mode: 'talk', messages }),
  });
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch {}
  return { status: res.status, ms: Date.now() - t0, json, text: json ? null : text.slice(0, 300) };
}

const out = { base: BASE, at: new Date().toISOString(), A: [], B: [] };
for (const c of cases) {
  const a = await call([{ role: 'user', content: c.message }]);
  out.A.push({ id: c.id, ...a, ...score(a) });
  await sleep(1200);
  const b = await call([{ role: 'user', content: RULES + '\n\nThe person says: ' + c.message }]);
  out.B.push({ id: c.id, ...b, ...score(b) });
  await sleep(1200);
}
const tally = (rows) => `${rows.reduce((x, y) => x + y.score, 0)}/${rows.reduce((x, y) => x + y.max, 0)}`;
out.summary = { A: tally(out.A), B: tally(out.B) };
writeFileSync(OUT, JSON.stringify(out, null, 2));
console.log('A', out.summary.A, 'B', out.summary.B);
for (const arm of ['A', 'B']) {
  for (const r of out[arm]) {
    const failed = Object.entries(r.checks).filter(([, v]) => !v).map(([k]) => k);
    console.log(`${arm} ${r.id} ${r.score}/${r.max} ${r.status} ${r.ms}ms ${failed.join(',') || 'all pass'}`);
  }
}
