#!/usr/bin/env node
/**
 * Atlas Workbench test gate.
 *
 * One Playwright job with axe-core that walks every page the site serves, in all
 * eight languages, at a phone width and a desktop width, and fails on the class
 * of defect the manual audit kept finding: a wrong or missing canonical, a wrong
 * lang/dir, a disabled control that looks enabled (and an enabled one that should
 * be shut), an aria-current that does not match the URL, sideways overflow at 360
 * and 390, missing alt text, unlabelled buttons, and axe-core violations at
 * WCAG 2.1 AA.
 *
 * It runs against whatever is served, not a mock: pass --base-url for the live
 * site, or serve the built output and pass its address. Nothing here reads the
 * source tree, so it keeps working when the build renames or minifies assets.
 *
 *   node tests/gate/atlas-gate.mjs --base-url https://atlasworkbench.pages.dev
 *   node tests/gate/atlas-gate.mjs --base-url http://127.0.0.1:4173 --strict
 *
 * Exit codes: 0 clean (or, without --strict, findings reported), 1 new findings,
 * 2 the gate could not run.
 */
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import { fingerprint } from './fingerprint.mjs';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { captureNavSnapshot, navCurrentFindings } from './nav-current.mjs';

const LANGS = ['en', 'ar', 'es', 'de', 'fr', 'ru', 'hi', 'zh-hans'];
const RTL = new Set(['ar']);
const SITE_NAME = 'Atlas Workbench';

// Pages that are served but not listed in sitemap.xml (noindex or utility pages).
// Kept short and named here so a page cannot drift out of the walk silently.
// /brief/, /hub/ and /hub/calendar/ were retired on 18 December 2026: all eight languages
// now 301 them to the locale root, verified route by route on production head 1d09e75.
// They are removed from this list by decision, not because their findings stopped
// happening, so the gate stops asking for a page the site deliberately no longer serves.
// These noindex comparison forms now serve all eight locales and are mandatory.
const REQUIRED_NO_INDEX_ROUTES = ['/customs/check/', '/customs/origin/'];
const EXTRA_ROUTES = ['/homzdoctor/app/', '/homzdoctor/clinic/', '/procad/scan/', '/dentaloop/lab/', ...REQUIRED_NO_INDEX_ROUTES];

// A page is not always served in all eight languages, and demanding alternates for
// languages that answer 404 is worse than demanding none: the fix for that finding
// would be to publish links to 404s. Each entry is a rule with its reason, and every
// one was checked against the served site on 23 December 2026 rather than assumed.
// Anything not matched here is expected in all eight.
const SERVED_IN_RULES = [
  { match: (b) => b === '/homzdoctor/app/', langs: ['en', 'ar'], why: 'clinical intake: English and Arabic by decision, a mistranslated symptom screen is worse than an English one' },
  { match: (b) => b === '/homzdoctor/clinic/', langs: ['en', 'ar'], why: 'clinician review: same decision as intake' },
  { match: (b) => b === '/homzdoctor/me/', langs: ['en', 'ar'], why: 'account home: es, de and fr redirect to the English page, ru, hi and zh-hans answer 404' },
  { match: (b) => /\/account\/$/.test(b), langs: ['en', 'ar'], why: 'account pages: es, de, fr, ru, hi and zh-hans all answer 404' },
  { match: (b) => /\/verified-register\/$/.test(b), langs: ['en'], why: 'noindex receipt page, served in English only' },
];
// What the build actually serves, filled in by discoverRoutes: base path -> the locales
// that publish it. A page that exists in two languages cannot carry hreflang for eight,
// and asking it to would ask for links to 404s, so the expectation comes from the build
// rather than from a hand-kept list. The rules above stay for routes the sitemap does not
// list (noindex and utility pages), and for them they win.
let AVAILABLE = new Map();
// Every route the site declares, before --locales narrows the walk: the check below asks
// whether a linked page was declared at all, which a language filter must not change.
let DECLARED = new Set();
// The site's own redirect table, when the served build carries one: a path the site redirects
// is not an undeclared page, and a static file server does not apply _redirects for us.
let REDIRECTS = [];
async function loadRedirects() {
  try {
    const res = await fetch(`${ORIGIN}/_redirects`);
    if (!res.ok) return [];
    const text = await res.text();
    return text.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
      .map((l) => l.split(/\s+/)).filter((p) => p.length >= 2)
      .map(([from, to, code]) => ({ from, to, code: Number(code) || 302 }));
  } catch { return []; }
}
const redirectFor = (p) => REDIRECTS.find((r) => r.from === p
  || (r.from.endsWith('*') && p.startsWith(r.from.slice(0, -1)))
  || (r.from.endsWith('/') && p === r.from));
const servedIn = (route) => {
  const b = basePath(route);
  if (REQUIRED_NO_INDEX_ROUTES.includes(b)) return LANGS;
  const rule = SERVED_IN_RULES.find((r) => r.match(b));
  if (rule) return rule.langs;
  const seen = AVAILABLE.get(b);
  return seen && seen.size ? [...seen] : LANGS;
};

function parseArgs(argv) {
  const out = { baseUrl: '', widths: [390, 1440], overflowWidths: [360, 390, 1440], workers: 4, json: '', baseline: '', strict: false, only: '', timeout: 30000 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === '--base-url') out.baseUrl = next();
    else if (a === '--widths') out.widths = next().split(',').map(Number);
    else if (a === '--overflow-widths') out.overflowWidths = next().split(',').map(Number);
    else if (a === '--workers') out.workers = Number(next());
    else if (a === '--json') out.json = next();
    else if (a === '--baseline') out.baseline = next();
    else if (a === '--only') out.only = next();
    else if (a === '--timeout') out.timeout = Number(next());
    else if (a === '--strict') out.strict = true;
    else if (a === '--axe-all-widths') out.axeAllWidths = true;
    else if (a === '--locales') out.locales = next().split(',');
    else if (a === '--fixture') out.fixture = next();
    else if (a === '--expect') out.expect = next().split(',');
    else if (a === '--canonical-origin') out.canonicalOrigin = next();
    else if (a === '--help' || a === '-h') { console.log('see the header of this file'); process.exit(0); }
    else { console.error(`unknown argument: ${a}`); process.exit(2); }
  }
  if (!out.baseUrl && !out.fixture) { console.error('--base-url (or --fixture) is required'); process.exit(2); }
  out.baseUrl = out.baseUrl.replace(/\/+$/, '');
  return out;
}

const ARGS = parseArgs(process.argv.slice(2));
let ORIGIN = ARGS.baseUrl;
// Where the pages say they live. Normally the same as ORIGIN; separate when the gate
// runs against a local copy of the build, whose canonical and hreflang must still be
// the production URLs rather than 127.0.0.1.
let CANON = (ARGS.canonicalOrigin || ARGS.baseUrl || '').replace(/\/+$/, '');

const localeOf = (route) => {
  const first = route.split('/').filter(Boolean)[0];
  return LANGS.includes(first) ? first : 'en';
};
const pref = (lang) => (lang === 'en' ? '' : `/${lang}`);
const basePath = (route) => {
  const lang = localeOf(route);
  return lang === 'en' ? route : route.slice(lang.length + 1);
};

// ---------- discovery ----------
// A tiny static server for the self test, so the gate can be pointed at a page
// that carries every defect on purpose and prove it still catches them.
async function startFixtureServer(dir) {
  const root = path.resolve(dir);
  const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' };
  const server = http.createServer(async (req, res) => {
    const rel = decodeURIComponent((req.url || '/').split('?')[0]);
    // A path that ends in a slash is a directory: serve its index.html, the way a static
    // host does, so a fixture can stand in for a route the gate treats specially.
    const clean = rel.replace(/^\/+/, '');
    const file = path.join(root, rel.endsWith('/') ? path.join(clean, 'index.html') : clean);
    if (!file.startsWith(root)) { res.writeHead(403); res.end('no'); return; }
    try {
      const body = await fs.readFile(file);
      res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' });
      res.end(body);
    } catch { res.writeHead(404); res.end('not found'); }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { server, origin: `http://127.0.0.1:${server.address().port}` };
}

// Every page in the fixture directory, so one page can carry one defect and a failure
// names which page proved which assertion. A directory's index.html is that directory's
// route, which is how a fixture stands in for a route the gate treats specially.
async function fixtureRoutes(dir) {
  const root = path.resolve(dir);
  const out = [];
  async function walk(d) {
    for (const e of (await fs.readdir(d, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) { await walk(full); continue; }
      if (!e.name.endsWith('.html')) continue;
      const rel = path.relative(root, full).split(path.sep).join('/');
      out.push({ route: rel === 'index.html' ? '/' : '/' + rel.replace(/\/index\.html$/, '/'), optional: false });
    }
  }
  await walk(root);
  return out.sort((a, b) => a.route.localeCompare(b.route));
}

async function discoverRoutes() {
  const routes = new Set();
  const listed = new Set();
  const available = new Map();
  const note = (p) => {
    const b = basePath(p);
    if (!available.has(b)) available.set(b, new Set());
    available.get(b).add(localeOf(p));
  };
  try {
    const res = await fetch(`${ORIGIN}/sitemap.xml`);
    if (res.ok) {
      const xml = await res.text();
      for (const m of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
        try {
          const u = new URL(m[1].trim());
          let p = u.pathname;
          if (!p.endsWith('/')) p += '/';
          routes.add(p); listed.add(p); note(p);
        } catch { /* not a URL, skip */ }
      }
    }
  } catch (e) {
    console.error(`sitemap not readable: ${e.message}`);
  }
  for (const lang of LANGS) for (const r of EXTRA_ROUTES) { routes.add(`${pref(lang)}${r}`); note(`${pref(lang)}${r}`); }
  AVAILABLE = available;
  DECLARED = new Set([...routes]);
  let list = [...routes].sort().map((route) => ({ route, optional: !listed.has(route) && !REQUIRED_NO_INDEX_ROUTES.includes(basePath(route)) }));
  if (ARGS.locales) list = list.filter((r) => ARGS.locales.includes(localeOf(r.route)));
  if (ARGS.only) list = list.filter((r) => r.route.includes(ARGS.only));
  return list;
}

// ---------- helpers shared with the page ----------
const pageHelpers = `
  const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const sel = (el) => { if (!el || el.nodeType !== 1) return ''; let s = el.tagName.toLowerCase();
    if (el.id) s += '#' + el.id;
    const cls = (el.className && typeof el.className === 'string') ? el.className.trim().split(/\\s+/).slice(0, 2).join('.') : '';
    if (cls) s += '.' + cls; return s; };
  const accName = (el) => {
    const al = el.getAttribute('aria-label'); if (al && al.trim()) return al.trim();
    const by = el.getAttribute('aria-labelledby');
    if (by) { const t = by.split(/\\s+/).map((id) => { const n = document.getElementById(id); return n ? (n.textContent || '') : ''; }).join(' ').trim(); if (t) return t; }
    const txt = (el.textContent || '').replace(/\\s+/g, ' ').trim(); if (txt) return txt;
    const ti = el.getAttribute('title'); if (ti && ti.trim()) return ti.trim();
    const img = el.querySelector('img[alt]'); if (img && (img.getAttribute('alt') || '').trim()) return img.getAttribute('alt').trim();
    const inp = el.querySelector('input[type=submit],input[type=button]'); if (inp && inp.value) return inp.value;
    return '';
  };
`;

// ---------- one page ----------
async function auditRoute(browser, route, optional = false) {
  const lang = localeOf(route);
  const expectedCanonical = `${CANON}${route}`;
  const expectedDir = RTL.has(lang) ? 'rtl' : 'ltr';
  const findings = [];
  const info = [];
  const add = (assertion, message, extra = {}) => findings.push({ assertion, route, lang, message, ...extra });

  const context = await browser.newContext({ viewport: { width: ARGS.widths[0], height: 900 }, locale: lang === 'ar' ? 'ar-EG' : 'en-US', reducedMotion: 'reduce' });
  const page = await context.newPage();
  let loaded = false;
  try {
    const res = await page.goto(`${ORIGIN}${route}`, { waitUntil: 'load', timeout: ARGS.timeout });
    if (!res || res.status() >= 400) {
      // A page listed in the sitemap must serve. A utility page that a language does
      // not carry is not a defect, so it is skipped rather than reported.
      if (!(optional && res && res.status() === 404)) add('A00-route-serves', `HTTP ${res ? res.status() : 'no response'}`);
      return { route, findings, info, pages: 0, skipped: !!(optional && res && res.status() === 404) };
    }
    await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
    loaded = true;

    // A route that redirects is one finding, not a cascade. Without this, following a
    // redirect makes every canonical and hreflang check compare the landing page against
    // the URL that was asked for, and one retirement reads as two hundred defects.
    const landed = new URL(page.url()).pathname;
    if (landed !== route) {
      // A route this language does not serve is not a defect, whether the site answers 404
      // or sends the reader to the version that does exist. Only a redirect on a route that
      // IS supposed to be served here is worth a finding.
      const servedHere = servedIn(route).includes(localeOf(route));
      const samePage = landed === basePath(route);
      if (!servedHere && samePage) return { route, findings, info, pages: 0, skipped: true };
      add('A00-route-redirect', `${route} redirects to ${landed}`);
      return { route, findings, info, pages: 0 };
    }

    // ---- head: canonical, lang/dir, hreflang ----
    const head = await page.evaluate(() => ({
      lang: document.documentElement.getAttribute('lang'),
      dir: document.documentElement.getAttribute('dir'),
      robots: (document.querySelector('meta[name="robots"]') || {}).content || '',
      canonical: [...document.querySelectorAll('link[rel="canonical"]')].map((l) => l.getAttribute('href')),
      alternates: [...document.querySelectorAll('link[rel="alternate"][hreflang]')].map((l) => ({ hreflang: (l.getAttribute('hreflang') || '').toLowerCase(), href: l.getAttribute('href') || '' })),
      links: [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href') || ''),
      origin: location.origin,
    }));

    // A noindex page is not a page search engines index, so it does not need to name
    // itself canonical. Recorded as a rule rather than fixed as a defect.
    const noindex = /noindex/i.test(head.robots || '');
    if (noindex && head.canonical.length === 0) { /* canonical optional on noindex */ }
    else if (head.canonical.length === 0) add('A01-canonical-present', 'no <link rel="canonical">');
    if (head.canonical.length > 1) add('A01-canonical-present', `${head.canonical.length} canonical links`);
    if (head.canonical.length === 1) {
      const c = head.canonical[0];
      if (!/^https?:\/\//.test(c)) add('A02-canonical-absolute', `canonical is not absolute: ${c}`);
      else {
        let u; try { u = new URL(c); } catch { u = null; }
        if (!u) add('A02-canonical-absolute', `canonical is not a URL: ${c}`);
        else {
          if (u.origin !== CANON) add('A03-canonical-host', `canonical host ${u.origin} is not ${CANON}`);
          if (u.search || u.hash) add('A04-canonical-clean', `canonical carries query or fragment: ${c}`);
          const want = new URL(expectedCanonical).pathname;
          if (u.pathname !== want) add('A05-canonical-self', `canonical path ${u.pathname} is not this page's ${want}`);
        }
      }
    }
    if ((head.lang || '').toLowerCase() !== lang) add('A06-html-lang', `html lang is ${JSON.stringify(head.lang)}, expected ${lang}`);
    if ((head.dir || '').toLowerCase() !== expectedDir) add('A07-html-dir', `html dir is ${JSON.stringify(head.dir)}, expected ${expectedDir}`);

    const langs = servedIn(route);
    const resolved = head.alternates.map((a) => {
      let href = a.href;
      if (!/^https?:\/\//.test(href)) { try { href = new URL(href, `${CANON}${route}`).href; } catch { /* keep raw */ } }
      return { ...a, resolved: href };
    });
    const singleLanguage = langs.length < 2;
    const hreflangs = new Set(resolved.map((a) => a.hreflang));
    // A page served in one language has nothing to alternate with, so it needs no
    // hreflang at all. Asking for one would be asking for a link to itself.
    const missing = singleLanguage ? [] : langs.filter((l) => !hreflangs.has(l));
    if (missing.length) add('A08-hreflang-set', `missing hreflang for ${missing.join(', ')}`);
    if (!singleLanguage && !hreflangs.has('x-default')) add('A08-hreflang-set', 'missing hreflang x-default');
    for (const a of (singleLanguage ? [] : resolved)) {
      if (a.hreflang === 'x-default') {
        if (a.resolved !== `${CANON}${basePath(route)}`) add('A09-hreflang-target', `x-default points at ${a.href}, expected ${CANON}${basePath(route)}`);
      } else if (LANGS.includes(a.hreflang)) {
        const want = `${CANON}${pref(a.hreflang)}${basePath(route)}`;
        if (a.resolved !== want) add('A09-hreflang-target', `hreflang ${a.hreflang} points at ${a.href}, expected ${want}`);
      } else {
        add('A09-hreflang-target', `unknown hreflang ${a.hreflang}`);
      }
    }
    const relative = head.alternates.filter((a) => !/^https?:\/\//.test(a.href));
    if (relative.length) info.push({ assertion: 'note-hreflang-relative', route, message: `${relative.length} hreflang href(s) are relative, not absolute` });

    // Language-current checks remain independent of responsive navigation.
    const current = await page.evaluate(() => ({
      langMarked: [...document.querySelectorAll('[aria-current][hreflang]')].map(el => ({ hreflang: el.getAttribute('hreflang') })),
      langOffers: [...document.querySelectorAll('a[hreflang][href]')].map(el => (el.getAttribute('hreflang') || '').toLowerCase()),
    }));
    // Real viewport checks also exercise the native mobile disclosure rather than
    // counting mutually exclusive copies together or ignoring hidden-copy defects.
    const checkNav = async (width) => {
      const report = (snapshot, phase) => {
        for (const f of navCurrentFindings(snapshot, route, width, phase)) add(f.assertion, f.message, { width });
      };
      const first = await page.evaluate(captureNavSnapshot);
      if (!first.responsive || width > 380) { report(first, 'normal'); return; }
      const summary = page.locator('nav, [role="navigation"]').first().locator('details.nav-disclosure > summary');
      report(first, 'closed');
      try {
        if (first.disclosure?.open) { await summary.click({ timeout: 2000 }); report(await page.evaluate(captureNavSnapshot), 'closed'); }
        await summary.click({ timeout: 2000 });
        report(await page.evaluate(captureNavSnapshot), 'opened');
      } catch (error) {
        add('A10-aria-current-nav', 'mobile navigation summary could not be operated: ' + String(error.message || error), { width });
      } finally {
        const last = await page.evaluate(captureNavSnapshot);
        if (last.disclosure?.open) {
          try { await summary.click({ timeout: 2000 }); report(await page.evaluate(captureNavSnapshot), 'closed'); }
          catch (error) { add('A10-aria-current-nav', 'mobile navigation summary could not be closed', { width }); }
        }
      }
    };
    if (current.langMarked.length > 1) add('A12-aria-current-language', `${current.langMarked.length} language links marked aria-current, expected at most 1`);
    else if (current.langMarked.length === 1 && current.langMarked[0].hreflang !== lang) add('A12-aria-current-language', `language switch marks ${current.langMarked[0].hreflang}, page is ${lang}`);
    else if (current.langMarked.length === 0 && current.langOffers.includes(lang)) add('A12-aria-current-language', `the switch offers ${lang} but marks nothing as current`);

    // ---- images, accessible names, disabled appearance ----
    const dom = await page.evaluate(`(() => { ${pageHelpers}
      const imgs = [...document.querySelectorAll('img')].filter(vis);
      const noAlt = imgs.filter((i) => !i.hasAttribute('alt')).map((i) => ({ src: (i.getAttribute('src') || '').slice(0, 120), sel: sel(i) }));
      const badAlt = imgs.filter((i) => { const a = (i.getAttribute('alt') || '').trim();
        return a && (/\\.(png|jpe?g|gif|svg|webp|avif)$/i.test(a) || /^(image|img|photo|untitled)[ _-]?\\d*/i.test(a)); })
        .map((i) => ({ alt: (i.getAttribute('alt') || '').slice(0, 80), sel: sel(i) }));
      const controls = [...document.querySelectorAll('button, a[href], [role="button"], input[type="submit"], input[type="button"]')].filter(vis);
      const unnamed = controls.filter((c) => !accName(c)).map((c) => ({ sel: sel(c), text: (c.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 60) }));
      const disabled = [...document.querySelectorAll('[disabled], [aria-disabled="true"]')].filter(vis);
      const enabledByTag = {};
      for (const el of [...document.querySelectorAll('button, a[href], input, select, textarea')]) {
        if (!vis(el) || el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true') continue;
        if (!enabledByTag[el.tagName]) { const s = getComputedStyle(el); enabledByTag[el.tagName] = { opacity: s.opacity, cursor: s.cursor, bg: s.backgroundColor, fg: s.color, border: s.borderTopColor }; }
      }
      const lookEnabled = [];
      for (const el of disabled) {
        const s = getComputedStyle(el); const peer = enabledByTag[el.tagName];
        const same = peer && Math.abs(Number(s.opacity) - Number(peer.opacity)) < 0.01 && s.cursor === peer.cursor && s.backgroundColor === peer.bg && s.color === peer.fg && s.borderTopColor === peer.border;
        if (same || (!peer && Number(s.opacity) >= 0.99 && s.cursor !== 'not-allowed')) {
          lookEnabled.push({ sel: sel(el), reason: el.getAttribute('aria-disabled') === 'true' ? 'aria-disabled' : 'disabled' });
        }
      }
      return { noAlt, badAlt, unnamed: unnamed.slice(0, 10), unnamedCount: unnamed.length, lookEnabled: lookEnabled.slice(0, 10), lookEnabledCount: lookEnabled.length, disabledCount: disabled.length };
    })()`);
    for (const i of dom.noAlt) add('A13-img-alt-present', `img without alt: ${i.src}`, { selector: i.sel });
    for (const i of dom.badAlt) add('A14-img-alt-meaningful', `alt text looks like a filename: ${JSON.stringify(i.alt)}`, { selector: i.sel });
    for (const u of dom.unnamed) add('A15-control-name', `control has no accessible name`, { selector: u.sel });
    for (const d of dom.lookEnabled) add('A16-disabled-looks-enabled', `control marked ${d.reason} is styled exactly like an enabled one`, { selector: d.sel });

    // ---- widths: overflow and axe ----
    let pagesRun = 0;
    for (const width of ARGS.widths) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(120);
      await checkNav(width);
      const overflow = await page.evaluate(`(() => { ${pageHelpers}
        const vw = document.documentElement.clientWidth;
        const docW = document.documentElement.scrollWidth;
        const bad = [];
        if (docW > vw + 1) {
          for (const el of document.querySelectorAll('body *')) {
            const r = el.getBoundingClientRect();
            if (r.width > 0 && r.right > vw + 1) bad.push({ sel: sel(el), right: Math.round(r.right) });
            if (bad.length >= 5) break;
          }
        }
        return { vw, docW, bad };
      })()`);
      const overflowChecked = ARGS.overflowWidths.includes(width) || ARGS.overflowWidths.length === 0;
      if (overflow.docW > overflow.vw + 1 && overflowChecked) {
        add('A17-no-horizontal-overflow', `page scrolls sideways at ${width}px: ${overflow.docW}px wide in a ${overflow.vw}px viewport (${overflow.bad.map((b) => b.sel).join(', ')})`, { width, selector: overflow.bad[0] ? overflow.bad[0].sel : '' });
      }
      // 360 is checked as its own pass because the phone the audit used is narrower than 390.
      if (!ARGS.widths.includes(360) && width === ARGS.widths[0]) {
        await page.setViewportSize({ width: 360, height: 900 });
        await page.waitForTimeout(120);
        await checkNav(360);
        const narrow = await page.evaluate(`(() => { ${pageHelpers}
          const vw = document.documentElement.clientWidth; const docW = document.documentElement.scrollWidth;
          const bad = []; if (docW > vw + 1) { for (const el of document.querySelectorAll('body *')) { const r = el.getBoundingClientRect();
            if (r.width > 0 && r.right > vw + 1) bad.push({ sel: sel(el) }); if (bad.length >= 5) break; } }
          return { vw, docW, bad }; })()`);
        if (ARGS.overflowWidths.includes(360) && narrow.docW > narrow.vw + 1) add('A17-no-horizontal-overflow', `page scrolls sideways at 360px: ${narrow.docW}px wide in a ${narrow.vw}px viewport (${narrow.bad.map((b) => b.sel).join(', ')})`, { width: 360, selector: narrow.bad[0] ? narrow.bad[0].sel : '' });
        await page.setViewportSize({ width, height: 900 });
        await page.waitForTimeout(80);
      }

      // axe runs once per page, at the phone width, because a violation that depends
      // on the viewport is rare and the phone is the width the audit used. --axe-all-widths
      // widens it when a change is suspected to be width-dependent.
      const runAxe = width === ARGS.widths[0] || ARGS.axeAllWidths;
      const axe = runAxe ? await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze() : { violations: [] };
      pagesRun++;
      for (const v of axe.violations) {
        add('A18-axe-wcag21aa', `${v.id} (${v.impact}): ${v.help} [${v.nodes.length} node${v.nodes.length === 1 ? '' : 's'}]`, { width, selector: v.nodes[0] && v.nodes[0].target ? String(v.nodes[0].target[0]) : '', rule: v.id });
      }
    }

    // ---- behaviour: a control that should be shut ----
    if (/\/dentaloop\/lab\/$/.test(route)) {
      const lab = await page.evaluate(`(() => { ${pageHelpers}
        const issue = document.getElementById('lo-issue'); const print = document.getElementById('lo-printbtn');
        const need = document.getElementById('lo-need');
        return {
          present: !!(issue && print),
          issueDisabled: issue ? issue.disabled : null,
          issueAria: issue ? issue.getAttribute('aria-disabled') : null,
          printDisabled: print ? print.disabled : null,
          printAria: print ? print.getAttribute('aria-disabled') : null,
          needText: need ? (need.textContent || '').trim() : '',
          needHidden: need ? need.hidden : null,
        };
      })()`);
      if (!lab.present) add('A19-lab-order-gate', 'lab order panel or its Record/Print buttons are not on the page');
      else {
        if (lab.issueDisabled !== true || lab.printDisabled !== true) add('A20-disabled-when-invalid', `Record/Print are enabled with the required fields empty (issue disabled=${lab.issueDisabled}, print disabled=${lab.printDisabled})`);
        if (lab.issueAria !== 'true' || lab.printAria !== 'true') add('A20-disabled-when-invalid', `Record/Print do not carry aria-disabled=true (issue=${lab.issueAria}, print=${lab.printAria})`);
        if (!lab.needText) add('A20-disabled-when-invalid', 'nothing on the page says which fields are missing');
      }
    }
    return { route, findings, info, pages: pagesRun, links: head.links || [], origin: head.origin };
  } catch (e) {
    add('A00-route-serves', `page could not be audited: ${e.message.split('\n')[0]}`);
    return { route, findings, info, pages: 0 };
  } finally {
    await context.close().catch(() => {});
    if (!loaded) { /* already recorded */ }
  }
}

// ---------- run ----------

async function main() {
  let fixtureServer = null;
  let routes;
  if (ARGS.fixture) {
    const f = await startFixtureServer(ARGS.fixture);
    fixtureServer = f.server;
    ORIGIN = f.origin;
    // A fixture page cannot know which port the self test will serve on, so its
    // canonical and hreflang are written against a fixed origin and the gate is told
    // what that is. Without this the only canonical a fixture could satisfy is a
    // relative one, and the host, query and path assertions could not be provoked.
    CANON = (ARGS.canonicalOrigin || f.origin).replace(/\/+$/, '');
    routes = await fixtureRoutes(ARGS.fixture);
    // The same filters a real walk takes, so one fixture can be run on its own.
    if (ARGS.only) routes = routes.filter((r) => r.route.includes(ARGS.only));
    if (ARGS.locales) routes = routes.filter((r) => ARGS.locales.includes(localeOf(r.route)));
  } else {
    routes = await discoverRoutes();
    REDIRECTS = await loadRedirects();
  }
  if (!routes.length) { console.error('no routes discovered'); process.exit(2); }
  console.log(`${SITE_NAME} gate: ${routes.length} routes x ${ARGS.widths.join('/')}px against ${ORIGIN}`);

  const browser = await chromium.launch();
  const queue = [...routes];
  const results = [];
  let done = 0;
  async function worker() {
    while (queue.length) {
      const item = queue.shift();
      const route = item.route;
      const r = await auditRoute(browser, route, item.optional);
      results.push(r);
      done++;
      if (done % 10 === 0 || done === routes.length) process.stdout.write(`  ${done}/${routes.length} pages\n`);
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, ARGS.workers) }, worker));
  await browser.close();

  const findings = results.flatMap((r) => r.findings);
  const infos = results.flatMap((r) => r.info || []);

  /* Every page the site links to must be one the walk was told to check. A route that is
   * published but listed neither in sitemap.xml nor in SERVED_IN_RULES falls out of the
   * route list, so nothing above it is checked - not its hreflang, not its canonical, not
   * its alt text - and the gate stays green while the page is wrong. That is the failure
   * this whole file exists to prevent, so an undeclared route is a finding, not a skip. */
  if (!ARGS.fixture) {
    const declared = DECLARED;
    const undeclared = new Map();
    for (const r of results) {
      if (!r.links || !r.origin) continue;
      for (const href of r.links) {
        let u;
        try { u = new URL(href, r.origin); } catch { continue; }
        if (u.origin !== new URL(ORIGIN).origin) continue;
        let p = u.pathname;
        if (p.startsWith('/api/') || p.startsWith('/downloads/')) continue;
        if (p.includes('.') || p.startsWith('/_')) continue;
        if (!p.endsWith('/')) p += '/';
        if (declared.has(p)) continue;
        if (!undeclared.has(p)) undeclared.set(p, new Set());
        undeclared.get(p).add(r.route);
      }
    }
    for (const [p, from] of [...undeclared].sort()) {
      /* A link is not a page until the site answers with one. A path covered by a redirect
       * rule is not an undeclared page - it is the site sending the reader somewhere it does
       * serve - and a path that 404s is a dead link, which is its own finding. Only a 200 is a
       * page that exists with no route check behind it. */
      let status = 0;
      const rule = redirectFor(p);
      if (rule) { infos.push({ assertion: 'note-link-redirects', route: p, message: `linked from ${from.size} page(s); the build's _redirects sends it to ${rule.to} (${rule.code}), so it is not a page` }); continue; }
      try {
        const res = await fetch(`${ORIGIN}${p}`, { redirect: 'manual' });
        status = res.status;
      } catch { status = 0; }
      if (status >= 300 && status < 400) { infos.push({ assertion: 'note-link-redirects', route: p, message: `linked from ${from.size} page(s); answers ${status} and is served elsewhere, so it is not an undeclared page` }); continue; }
      if (status === 404) {
        /* A static file server answers 404 for a route a Function owns, and this gate cannot
         * tell that apart from a dead link, so it records rather than accuses. The assertion
         * that matters here is the one above it: a page that answers 200 with no route check
         * behind it is red. */
        infos.push({ assertion: 'note-link-unserved', route: p, message: `linked from ${from.size} page(s); the served build answers 404, which may be a Function route rather than a dead link` });
        continue;
      }
      if (status !== 200) { infos.push({ assertion: 'note-link-unchecked', route: p, message: `linked from ${from.size} page(s); answers ${status || 'no response'} when fetched, so it was not classified` }); continue; }
      findings.push({
        assertion: 'A21-route-declared',
        route: p,
        message: `answers 200, is linked from ${from.size} page(s), and is declared nowhere (absent from sitemap.xml and SERVED_IN_RULES), so no route check ever ran on it`,
      });
    }
  }
  const byAssertion = {};
  for (const f of findings) (byAssertion[f.assertion] ||= []).push(f);

  console.log('\n--- findings by assertion ---');
  for (const [a, list] of Object.entries(byAssertion).sort()) {
    const routesHit = new Set(list.map((f) => f.route));
    console.log(`${a.padEnd(28)} ${String(list.length).padStart(4)} finding(s) on ${routesHit.size} route(s)`);
  }
  console.log(`\ntotal findings: ${findings.length}`);

  const unique = new Map();
  for (const f of findings) unique.set(fingerprint(f), f);
  let baseline = [];
  if (ARGS.baseline) {
    try {
      const raw = JSON.parse(await fs.readFile(ARGS.baseline, 'utf8'));
      baseline = (Array.isArray(raw) ? raw : (raw.entries || [])).filter((k) => !String(k).startsWith('S'));
    } catch { baseline = []; }
  }
  const known = new Set(baseline);
  const fresh = [...unique.entries()].filter(([k]) => !known.has(k));
  // When only part of the site is walked, every baseline entry outside that part would
  // look fixed. Report those only on a full walk.
  const partial = !!(ARGS.only || ARGS.locales || ARGS.fixture);
  const stale = partial ? [] : [...known].filter((k) => !unique.has(k));

  if (ARGS.baseline) {
    console.log(`baseline: ${known.size} known, ${fresh.length} new, ${stale.length} no longer reproduced`);
    for (const [, f] of fresh) console.log(`NEW  ${f.assertion}  ${f.route}  ${f.lang}${f.width ? ` @${f.width}px` : ''}  ${f.message}${f.selector ? `  <${f.selector}>` : ''}`);
    for (const k of stale) console.log(`GONE ${k}`);
  } else {
    const shown = [...unique.values()];
    const limit = Number(process.env.GATE_PRINT || 400);
    for (const f of shown.slice(0, limit)) console.log(`${f.assertion}  ${f.route}  ${f.lang}${f.width ? ` @${f.width}px` : ''}  ${f.message}${f.selector ? `  <${f.selector}>` : ''}`);
    if (shown.length > limit) console.log(`... ${shown.length - limit} more`);
  }

  const out = {
    site: ORIGIN,
    partial,
    ran_at: new Date().toISOString(),
    routes: routes.length,
    widths: ARGS.widths,
    overflow_widths: ARGS.overflowWidths,
    findings,
    info: infos,
    by_assertion: Object.fromEntries(Object.entries(byAssertion).map(([k, v]) => [k, v.length])),
  };
  if (ARGS.json) await fs.writeFile(ARGS.json, JSON.stringify(out, null, 2));

  if (fixtureServer) fixtureServer.close();
  if (ARGS.expect) {
    const fired = new Set(findings.map((f) => f.assertion));
    const missing = ARGS.expect.filter((id) => !fired.has(id));
    if (missing.length) {
      console.error(`self test: these assertions did not fire on a page built to trigger them: ${missing.join(', ')}`);
      process.exit(1);
    }
    console.log(`self test: all ${ARGS.expect.length} expected assertions fired`);
  }
  if (ARGS.strict && fresh.length) process.exit(1);
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(2); });
