#!/usr/bin/env node
/**
 * Atlas gate, second pass: the states a sitemap walk cannot reach.
 *
 * The route walk in atlas-gate.mjs loads each page and checks what it declares. The
 * defects a person actually hits cluster after they do something: a customs line
 * typed in, a brief submitted to Innovator, teeth picked on the lab chart. This file
 * drives those states and runs the same checks on them.
 *
 *   node tests/gate/scenarios.mjs --base-url http://127.0.0.1:4173 \
 *     --canonical-origin https://atlasworkbench.pages.dev \
 *     --baseline tests/gate/baseline.json --strict
 *
 * Kept separate from the route walk on purpose: these checks depend on a state, so
 * they cannot be a pure function of the served HTML, and mixing them into the route
 * walk would make a page-load failure look like a behaviour failure.
 */
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import fs from 'node:fs/promises';
import { fingerprint } from './fingerprint.mjs';

const LANGS = ['en', 'ar'];
const pref = (lang) => (lang === 'en' ? '' : `/${lang}`);

const ARGS = { baseUrl: '', json: '', baseline: '', strict: false, timeout: 30000, only: '' };
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  const next = () => process.argv[++i];
  if (a === '--base-url') ARGS.baseUrl = next();
  else if (a === '--json') ARGS.json = next();
  else if (a === '--baseline') ARGS.baseline = next();
  else if (a === '--only') ARGS.only = next();
  else if (a === '--timeout') ARGS.timeout = Number(next());
  else if (a === '--strict') ARGS.strict = true;
  else if (a === '--canonical-origin') { /* accepted for symmetry; states carry no canonical */ }
  else { console.error(`unknown argument: ${a}`); process.exit(2); }
}
if (!ARGS.baseUrl) { console.error('--base-url is required'); process.exit(2); }
const ORIGIN = ARGS.baseUrl.replace(/\/+$/, '');

const SCENARIOS = [
  {
    id: 'customs-line',
    why: 'a line typed in words, which is the path Mina asked for at 17:39 and the one the audit found money bugs in',
    route: (lang) => `${pref(lang)}/customs/`,
    async setup(page, lang) {
      const line = lang === 'ar' ? 'باراسيتامول ٥٠٠ مجم، ١٢٠ علبة، من الصين' : 'paracetamol 500 mg, 120 boxes, from China';
      await page.fill('#cc-ask', line, { timeout: 8000 });
      const go = page.locator('#cc-ask-go');
      if (await go.count()) await go.first().click();
      else await page.press('#cc-ask', 'Enter');
      await page.waitForFunction(() => {
        const s = document.getElementById('cc-answer-status');
        return s && (s.textContent || '').trim().length > 0;
      }, null, { timeout: 25000 }).catch(() => {});
      // A match in words asks for confirmation before it shows money; agree to it so the
      // loaded state is the one with a figure on screen.
      const confirmGo = page.locator('#cc-a-confirm-go');
      if (await confirmGo.count() && await confirmGo.first().isVisible().catch(() => false)) {
        await confirmGo.first().click().catch(() => {});
        await page.waitForTimeout(1200);
      }
      await page.waitForTimeout(800);
    },
    async check(page) {
      const out = [];
      const state = await page.evaluate(() => {
        const status = document.getElementById('cc-answer-status');
        const answer = document.getElementById('cc-answer');
        const text = answer ? (answer.innerText || '') : '';
        return { status: status ? (status.textContent || '').trim() : '', text: text.slice(0, 4000), hasAnswer: !!answer };
      });
      // The panel can answer without a status line: status carries progress and refusals,
      // the answer itself carries the line. What must not happen is both being empty.
      if (!state.hasAnswer) out.push(['S01-state-reached', 'the customs answer panel is not on the page']);
      else if (!state.status && state.text.trim().length < 40) out.push(['S01-state-reached', 'a line typed in words produced neither a status nor an answer']);
      if (/\bNaN\b|\bundefined\b/.test(state.text)) out.push(['S02-no-broken-values', `the answer text carries NaN or undefined: ${state.text.replace(/\s+/g, ' ').slice(0, 200)}`]);
      return out;
    },
  },
  {
    id: 'innovator-brief',
    why: 'a brief submitted, which is the state the concept panel and the result table only exist in',
    route: (lang) => `${pref(lang)}/innovator/`,
    async setup(page, lang) {
      const brief = lang === 'ar'
        ? 'جهاز محمول لقياس نسبة السكر في الدم من غير وخز، للمرضى في البيت'
        : 'a handheld device that measures blood glucose without a finger prick, for patients at home';
      await page.fill('#iv-q', brief, { timeout: 8000 });
      await page.press('#iv-q', 'Enter');
      await page.waitForTimeout(12000);
    },
    async check(page) {
      const out = [];
      const state = await page.evaluate(() => {
        const main = document.querySelector('main');
        const text = main ? (main.innerText || '') : '';
        return { text: text.slice(0, 4000), len: text.length };
      });
      if (state.len < 200) out.push(['S01-state-reached', 'the Innovator page lost its content after a brief was submitted']);
      if (/\bNaN\b|\bundefined\b/.test(state.text)) out.push(['S02-no-broken-values', 'the page shows NaN or undefined after a brief was submitted']);
      return out;
    },
  },
  {
    id: 'dentaloop-lab-teeth',
    why: 'teeth picked on the chart, which is when Copy and the bridge rule are decided',
    route: (lang) => `${pref(lang)}/dentaloop/lab/`,
    async setup(page) {
      // The chart's tooth buttons carry their FDI number; pick two, which is an invalid
      // bridge, then ask the page to copy.
      const teeth = page.locator('[data-tooth], .tooth, [data-fdi]');
      const n = await teeth.count();
      for (let i = 0; i < Math.min(2, n); i++) await teeth.nth(i).click().catch(() => {});
      await page.waitForTimeout(600);
    },
    async check(page) {
      const out = [];
      const state = await page.evaluate(() => {
        const cp = document.getElementById('cp');
        const hint = document.getElementById('cph');
        return { hasCopy: !!cp, disabled: cp ? cp.disabled : null, aria: cp ? cp.getAttribute('aria-disabled') : null, hint: hint ? (hint.textContent || '').trim() : '' };
      });
      if (!state.hasCopy) out.push(['S01-state-reached', 'the lab page has no Copy control after teeth were picked']);
      else if (state.disabled !== true) out.push(['S05-lab-copy-gate', `Copy is enabled with an invalid bridge (aria-disabled=${state.aria}, hint=${JSON.stringify(state.hint.slice(0, 80))})`]);
      return out;
    },
  },
];

const probe = async (page) => {
  const overflow = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const docW = document.documentElement.scrollWidth;
    const bad = [];
    if (docW > vw + 1) {
      for (const el of document.querySelectorAll('body *')) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.right > vw + 1) {
          bad.push(el.tagName.toLowerCase() + (el.id ? '#' + el.id : ''));
          if (bad.length >= 5) break;
        }
      }
    }
    return { vw, docW, bad };
  });
  const unnamed = await page.evaluate(() => {
    const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
    const name = (el) => {
      const al = el.getAttribute('aria-label'); if (al && al.trim()) return al.trim();
      const by = el.getAttribute('aria-labelledby');
      if (by) { const t = by.split(/\s+/).map((id) => document.getElementById(id)).filter(Boolean).map((n) => n.textContent || '').join(' ').trim(); if (t) return t; }
      const txt = (el.textContent || '').replace(/\s+/g, ' ').trim(); if (txt) return txt;
      const ti = el.getAttribute('title'); if (ti && ti.trim()) return ti.trim();
      return '';
    };
    return [...document.querySelectorAll('button, a[href], [role="button"]')].filter(vis).filter((el) => !name(el))
      .map((el) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '')).slice(0, 8);
  });
  return { overflow, unnamed };
};

async function runScenario(browser, scenario, lang) {
  const route = scenario.route(lang);
  const label = `${route}#${scenario.id}`;
  const findings = [];
  const add = (assertion, message, extra = {}) => findings.push({ assertion, route: label, lang, message, ...extra });
  const context = await browser.newContext({ viewport: { width: 390, height: 900 }, locale: lang === 'ar' ? 'ar-EG' : 'en-US', reducedMotion: 'reduce' });
  const page = await context.newPage();
  try {
    const res = await page.goto(`${ORIGIN}${route}`, { waitUntil: 'load', timeout: ARGS.timeout });
    if (!res || res.status() >= 400) { add('S01-state-reached', `HTTP ${res ? res.status() : 'no response'}`); return findings; }
    await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
    await scenario.setup(page, lang);
    for (const [id, msg] of await scenario.check(page, lang)) add(id, msg);
    const { overflow, unnamed } = await probe(page);
    if (overflow.docW > overflow.vw + 1) add('S03-no-horizontal-overflow', `sideways at 390 in the loaded state: ${overflow.docW}px in ${overflow.vw}px (${overflow.bad.join(', ')})`, { width: 390 });
    for (const u of unnamed) add('S04-control-name', 'control has no accessible name in the loaded state', { selector: u });
    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    for (const v of axe.violations) add('S04-axe-wcag21aa', `${v.id} (${v.impact}): ${v.help} [${v.nodes.length}]`, { rule: v.id, selector: v.nodes[0] && v.nodes[0].target ? String(v.nodes[0].target[0]) : '' });
    return findings;
  } catch (e) {
    add('S01-state-reached', `scenario could not run: ${e.message.split('\n')[0]}`);
    return findings;
  } finally {
    await context.close().catch(() => {});
  }
}

const fp = fingerprint;

async function main() {
  const list = ARGS.only ? SCENARIOS.filter((s) => s.id.includes(ARGS.only)) : SCENARIOS;
  console.log(`Atlas gate, states: ${list.length} scenarios x ${LANGS.length} languages against ${ORIGIN}`);
  const browser = await chromium.launch();
  const findings = [];
  for (const s of list) for (const lang of LANGS) {
    const f = await runScenario(browser, s, lang);
    findings.push(...f);
    console.log(`  ${s.id} ${lang}: ${f.length} finding(s)`);
  }
  await browser.close();

  const unique = new Map();
  for (const f of findings) unique.set(fp(f), f);
  let baseline = [];
  if (ARGS.baseline) { try { const raw = JSON.parse(await fs.readFile(ARGS.baseline, 'utf8')); baseline = (Array.isArray(raw) ? raw : raw.entries || []).filter((k) => String(k).startsWith('S')); } catch { baseline = []; } }
  const known = new Set(baseline);
  const fresh = [...unique.entries()].filter(([k]) => !known.has(k));
  for (const f of unique.values()) console.log(`${f.assertion}  ${f.route}  ${f.message}`);
  if (ARGS.baseline) console.log(`baseline: ${known.size} known, ${fresh.length} new`);
  // partial: this pass covers three states in two languages, not the whole site, and
// baseline.mjs must not prune the page walk's entries from a report like this one.
if (ARGS.json) await fs.writeFile(ARGS.json, JSON.stringify({ site: ORIGIN, ran_at: new Date().toISOString(), partial: true, findings, new_count: fresh.length }, null, 2));
  if (ARGS.strict && fresh.length) process.exit(1);
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(2); });
