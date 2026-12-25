// Measure the model path the way the phrase table was measured.
//
// The production audit asked for the escalation decision to move from the table to the model, and
// for the model to be judged on the same unseen fixtures, with missed, over-triaged and correct
// counted separately. This script runs every fixture sentence through the deployed measurement
// route, which calls the free Workers AI binding and returns the model's own severity class.
//
// It reports two things per set and language:
//   - floor+model: the level the page would show, which is the higher of the table and the model
//   - model only:  what the model alone said, so the comparison is visible rather than implied
//
//   node scripts/homz-model-audit.mjs [setFilter] [baseUrl]
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';

const base = process.argv[3] || 'https://atlasworkbench.pages.dev';
const filter = process.argv[2] || '';
const RANK = { routine: 0, urgent: 1, emergency: 2 };
const files = ['', '-2', '-3', '-4'].map((s) => 'homz-floor-cases-independent' + s + '.json');
const SIGNAL = 'homz-model-signal-12.json';
const cases = [];
for (const file of files) {
  const data = JSON.parse(readFileSync(new URL('../tests/fixtures/' + file, import.meta.url), 'utf8'));
  const set = file.includes('-4') ? '4' : file.includes('-3') ? '3' : file.includes('-2') ? '2' : '1';
  for (const c of data.cases) cases.push({ ...c, set });
}
if (filter === 'signal') {
  const data = JSON.parse(readFileSync(new URL('../tests/fixtures/' + SIGNAL, import.meta.url), 'utf8'));
  cases.length = 0;
  for (const c of data.cases) cases.push({ ...c, set: 'signal' });
}
const chosen = filter && filter !== 'signal' ? cases.filter((c) => c.set === filter) : cases;

// Results are appended as they arrive, so a run that is cut short keeps what it already paid for
// and the next run resumes rather than spending the free allowance twice.
const ROWS = '/tmp/model-audit-rows.jsonl';

/* Which build answered. /version.json is served from cache and can name an older deploy, so the
   identity is taken from the page's own asset token - the ?v=<build> baked into the HTML that a
   browser actually loaded - and version.json is reported beside it rather than trusted alone. */
async function servedIdentity() {
  const stamp = Date.now();
  const identity = { page_token: null, manifest_build: null, manifest_commit: null, manifest_built_at: null };
  try {
    const html = await (await fetch(base + '/homzdoctor/?cb=' + stamp, { headers: { 'cache-control': 'no-cache' } })).text();
    const match = html.match(/\?v=([a-f0-9]{8})/);
    if (match) identity.page_token = match[1];
  } catch {}
  try {
    const manifest = await (await fetch(base + '/version.json?cb=' + stamp, { headers: { 'cache-control': 'no-cache' } })).json();
    identity.manifest_build = manifest.build || null;
    identity.manifest_commit = manifest.commit || null;
    identity.manifest_built_at = manifest.built_at || null;
  } catch {}
  identity.agree = Boolean(identity.page_token && identity.manifest_build && identity.page_token === identity.manifest_build);
  return identity;
}
const done = new Map();
if (existsSync(ROWS) && !process.env.HOMZ_MODEL_AUDIT_FRESH) {
  for (const line of readFileSync(ROWS, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try { const row = JSON.parse(line); if (row.model) done.set(row.id, row); } catch {}
  }
}

async function ask(c, attempt = 0) {
  try {
    const res = await fetch(base + '/api/homz/measure', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: c.text }),
    });
    const body = await res.json();
    if (!res.ok) {
      if (attempt < 2 && (res.status === 429 || res.status === 502)) {
        await new Promise((r) => setTimeout(r, 4000 * (attempt + 1)));
        return ask(c, attempt + 1);
      }
      return { ...c, error: body.error || res.status, detail: body.detail };
    }
    return { ...c, ...body };
  } catch (error) {
    if (attempt < 2) {
      await new Promise((r) => setTimeout(r, 3000));
      return ask(c, attempt + 1);
    }
    return { ...c, error: 'network', detail: String(error && error.message) };
  }
}

async function pool(items, size, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: size }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  }));
  return out;
}

const todo = chosen.filter((c) => !done.has(c.id));
const fresh = await pool(todo, 4, ask);
for (const row of fresh) appendFileSync(ROWS, JSON.stringify(row) + '\n');
const rows = chosen.map((c) => fresh.find((r) => r.id === c.id) || done.get(c.id));
const identity = await servedIdentity();
console.log('build: page token ' + (identity.page_token || 'unknown') + ', manifest ' + (identity.manifest_build || 'unknown')
  + ' (' + (identity.manifest_built_at || 'no date') + '), agree: ' + identity.agree);
writeFileSync('/tmp/model-audit.json', JSON.stringify({ identity, rows }, null, 1));

const verdict = (got, expected) => {
  if (!got) return 'error';
  const d = RANK[got] - RANK[expected];
  return d === 0 ? 'correct' : d > 0 ? 'over' : 'miss';
};

for (const set of [...new Set(rows.map((r) => r.set))]) {
  for (const lang of ['en', 'ar']) {
    const set_rows = rows.filter((r) => r.set === set && r.lang === lang);
    if (!set_rows.length) continue;
    const count = (list, key) => {
      const tally = { correct: 0, over: 0, miss: 0, error: 0 };
      for (const r of list) tally[verdict(key === 'eff' ? r.effective : r.model, r.expected)] += 1;
      return tally;
    };
    const eff = count(set_rows, 'eff');
    const mod = count(set_rows, 'mod');
    console.log(`set ${set} ${lang} n=${set_rows.length} | floor+model: ${eff.correct} correct / ${eff.over} over / ${eff.miss} miss / ${eff.error} error | model only: ${mod.correct} / ${mod.over} / ${mod.miss} / ${mod.error}`);
  }
}
const bad = rows.filter((r) => r.error);
if (bad.length) {
  console.log('\nfailures:');
  for (const r of bad.slice(0, 10)) console.log(' ', r.id, r.error, r.detail || '');
}
const disagreements = rows.filter((r) => r.model && r.floor !== r.model);
console.log('\nfloor vs model disagreements:', disagreements.length, 'of', rows.length);
for (const r of disagreements.slice(0, 20)) console.log(' ', r.set, r.id, 'floor', r.floor, 'model', r.model, 'expected', r.expected);
