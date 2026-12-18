// Gate check: the claims made tonight, measured on the served site rather than the source.
//   1. every locale's Sources page lists the same number of sources, with live links
//   2. the hub badge on each locale counts what that locale's Sources page lists
//   3. the sign-in chip is hidden while the store holds no account
//   4. a code pasted in the authority grouping is answered as a line
import { createRequire } from 'node:module';

const BASE = process.env.ATLAS_BASE || 'https://atlasworkbench.pages.dev';
const LANGS = ['', 'de/', 'es/', 'fr/', 'ru/', 'hi/', 'zh-hans/', 'ar/'];

function fail(msg) {
  console.log('served claims FAILED: ' + msg);
  process.exit(1);
}

const get = async (path) => {
  const r = await fetch(BASE + path, { headers: { 'cache-control': 'no-cache' } });
  if (!r.ok) fail(path + ' answered ' + r.status);
  return r.text();
};

// ---- 1 and 2: sources and badge ------------------------------------------------
let expected = null;
for (const lang of LANGS) {
  const page = await get('/' + lang + 'sources/');
  const rows = (page.match(/class="src-use"/g) || []).length;
  const links = [...page.matchAll(/<a href="(https?:\/\/[^"]+)"/g)].map((m) => m[1]);
  if (!rows) fail(lang + 'sources/ lists no sources');
  if (expected === null) expected = rows;
  if (rows !== expected) fail(lang + 'sources/ lists ' + rows + ' sources against ' + expected + ' in English');
  if (links.length < rows) fail(lang + 'sources/ has ' + links.length + ' links for ' + rows + ' sources');

  const home = await get('/' + lang);
  const badge = (home.match(/<b>([0-9\u0660-\u0669]+)<\/b>[^<]*/g) || [])
    .map((s) => s.replace(/<[^>]*>/g, ''))
    .find((s) => /source|quelle|fuente|источник|स्रोत|来源|مصدر/i.test(s));
  if (!badge) fail(lang + ' home has no source badge');
  const digits = badge.replace(/[^0-9\u0660-\u0669]/g, '')
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));
  if (Number(digits) !== rows) fail(lang + ' badge says ' + digits + ' while its sources page lists ' + rows);
}

// The links are checked once, from the English page: the list is the same everywhere.
const en = await get('/sources/');
const urls = [...new Set([...en.matchAll(/<a href="(https?:\/\/[^"]+)"/g)].map((m) => m[1]))];
if (urls.length !== expected) fail('English sources page links ' + urls.length + ' distinct URLs for ' + expected + ' rows');
for (const url of urls) {
  let status = 0;
  try {
    const r = await fetch(url, { redirect: 'follow', headers: { 'user-agent': 'Mozilla/5.0 (compatible; atlas-gate)' }, signal: AbortSignal.timeout(20000) });
    status = r.status;
  } catch (e) {
    fail('link did not answer at all: ' + url + ' (' + e.message + ')');
  }
  // 403 is bot protection in front of a real page, not a dead link; 404 and 410 are dead.
  if (status >= 400 && status !== 403 && status !== 429) fail('link ' + url + ' answered ' + status);
}

// ---- 2b: every tree that serves the lab carries the same storage wiring -------
const TREES = ['', 'ar/'];
for (const lang of TREES) {
  const js = await get('/' + lang + 'dentaloop/lab/denta.js');
  if (!/localStorage\.setItem\(CASE_KEY/.test(js)) fail(lang + 'dentaloop/lab/denta.js never writes the case');
  if (!/function restoreCase/.test(js)) fail(lang + 'dentaloop/lab/denta.js never reads the case back');
  const body = (name) => {
    const at = js.indexOf('function ' + name + '(');
    if (at < 0) return '';
    const next = js.indexOf('\nfunction ', at + 1);
    return js.slice(at, next < 0 ? undefined : next);
  };
  if (!/saveCase\(\)/.test(body('render'))) fail(lang + 'dentaloop/lab/denta.js does not save on render');
  if (!/saveCase\(\)/.test(body('partial'))) fail(lang + 'dentaloop/lab/denta.js does not save when the chart changes');
  if (!/saveCase\(\)/.test(body('loRefresh'))) fail(lang + 'dentaloop/lab/denta.js does not save when the order changes');
}

// ---- 3: the sign-in chip ------------------------------------------------------
const customs = await get('/customs/');
const chip = (customs.match(/id="nav-signin"[^>]*>/) || [''])[0];
if (!chip) fail('/customs/ has no sign-in chip element');
const setup = await (await fetch(BASE + '/api/auth/setup', { headers: { 'cache-control': 'no-cache' } })).json();
if (setup.accounts === false && setup.signup !== true && !/hidden/.test(chip)) {
  fail('the chip is visible while the store holds no account: ' + chip);
}

// ---- 4: a code in the authority grouping --------------------------------------
const ask = await (await fetch(BASE + '/api/customs/estimate', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ input: '39/26/90/90/15', kind: 'text' }),
})).json();
const code = (ask.line || {}).code;
if (code !== '3926909015') fail('the authority grouping was not read as a line: ' + JSON.stringify(code));

console.log('served claims passed: ' + expected + ' sources with links in ' + LANGS.length + ' locales, badge matches, chip hidden, citation read back');
