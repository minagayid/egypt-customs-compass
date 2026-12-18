// Gate check: the Denta Lab trees do not drift apart.
//
// One language kept a stale copy of denta.js for months and lost the case on reload without
// anyone noticing, because nothing compared the trees. This does not compare bytes — the
// locales legitimately differ in text — it compares behaviour: for every locale, the script
// the page actually loads carries the storage wiring, and the chart the page renders has the
// same 32 teeth with their labels and data attributes, and a ticked tooth survives a reload.
import { createRequire } from 'node:module';
const require = createRequire((process.env.GATE_MODULES_DIR || '/tmp/gatekit') + '/gatekit.cjs');
const puppeteer = require('puppeteer-core');

const BASE = process.env.ATLAS_BASE || 'https://atlasworkbench.pages.dev';
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const LANGS = ['', 'ar/', 'de/', 'es/', 'fr/', 'ru/', 'hi/', 'zh-hans/'];

function fail(msg) {
  console.log('dentaloop trees FAILED: ' + msg);
  process.exit(1);
}

const MARKERS = [
  ['saveCase', /function saveCase\(/],
  ['restoreCase', /function restoreCase\(/],
  ['versioned key', /atlas\.dentaloop\.case/],
  ['saves on a chart change', /saveCase\(\)/],
  ['numbering path', /fromFdi/],
];

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  const scripts = new Map();

  for (const lang of LANGS) {
    const url = BASE + '/' + lang + 'dentaloop/lab/';
    await page.goto(url, { waitUntil: 'domcontentloaded' });

    const shape = await page.evaluate(() => {
      const cells = [...document.querySelectorAll('.d-t')];
      const src = [...document.querySelectorAll('script[src]')].map((s) => s.getAttribute('src')).find((s) => /denta\.js/.test(s)) || null;
      const orderSrc = [...document.querySelectorAll('script[src]')].map((s) => s.getAttribute('src')).find((s) => /lab-order\.js/.test(s)) || null;
      const i18nSrc = [...document.querySelectorAll('script[src]')].map((s) => s.getAttribute('src')).find((s) => /lab-order-i18n\.js/.test(s)) || null;
      return {
        src,
        cells: cells.length,
        withData: cells.filter((c) => c.dataset && c.dataset.f != null).length,
        withLabel: cells.filter((c) => (c.getAttribute('aria-label') || c.textContent || '').trim().length > 0).length,
        orderSrc,
        i18nSrc,
      };
    });

    if (!shape.src) fail(lang + 'dentaloop/lab/ loads no denta.js');
    if (shape.cells !== 32) fail(lang + 'dentaloop/lab/ draws ' + shape.cells + ' teeth, not 32');
    if (shape.withData !== 32) fail(lang + 'dentaloop/lab/ has ' + shape.withData + ' teeth carrying a data attribute, not 32');
    if (shape.withLabel !== 32) fail(lang + 'dentaloop/lab/ has ' + shape.withLabel + ' labelled teeth, not 32');

    // The script the page really loads, read from the served site.
    const absolute = new URL(shape.src, url).href;
    if (!scripts.has(absolute)) {
      const res = await fetch(absolute, { headers: { 'cache-control': 'no-cache' } });
      if (!res.ok) fail('the script ' + absolute + ' answered ' + res.status);
      scripts.set(absolute, await res.text());
    }
    const js = scripts.get(absolute);
    for (const [name, re] of MARKERS) {
      if (!re.test(js)) fail(lang + ' loads ' + absolute + ', which has no ' + name);
    }

    /* The wording lives in per-language files, so it is checked per tree: the order script
       this tree loads must ask for a missing sent date, and its dictionary must carry the
       sentence in every locale block, not only in English. */
    if (!shape.orderSrc) fail(lang + 'dentaloop/lab/ loads no lab-order.js');
    if (!shape.i18nSrc) fail(lang + 'dentaloop/lab/ loads no lab-order-i18n.js');
    for (const [what, rel] of [['lab-order.js', shape.orderSrc], ['lab-order-i18n.js', shape.i18nSrc]]) {
      const u = new URL(rel, url).href;
      if (!scripts.has(u)) {
        const res = await fetch(u, { headers: { 'cache-control': 'no-cache' } });
        if (!res.ok) fail('the script ' + u + ' answered ' + res.status);
        scripts.set(u, await res.text());
      }
      const body = scripts.get(u);
      if (what === 'lab-order.js') {
        if (!/need_sent_date/.test(body)) fail(lang + 'lab-order.js has no need_sent_date');
        if (!/!String\(order\.sent \|\| ''\)\.trim\(\)/.test(body)) fail(lang + 'lab-order.js still calls an empty sent date invalid');
      } else {
        const hits = (body.match(/m_need_sent_date:/g) || []).length;
        if (hits !== 8) fail(lang + 'lab-order-i18n.js carries m_need_sent_date in ' + hits + ' of 8 locale blocks');
      }
    }

    // The behaviour, not just the markers: a tooth must survive the reload in this tree.
    await page.evaluate(() => {
      const b = [...document.querySelectorAll('.d-t')].find((el) => el.dataset.f === '16');
      if (b) b.click();
    });
    await new Promise((r) => setTimeout(r, 250));
    await page.reload({ waitUntil: 'domcontentloaded' });
    await new Promise((r) => setTimeout(r, 250));
    const back = await page.evaluate(() => (document.getElementById('sum') || {}).innerText || '');
    if (!/16 \/ 3 \/ UR6/.test(back)) fail(lang + 'dentaloop/lab/ lost the case on reload: ' + JSON.stringify(back.slice(0, 120)));
    await page.evaluate(() => localStorage.clear());
  }

  console.log('dentaloop trees passed: 8 trees, 32 labelled teeth each, one behaviour set, the missing sent date worded in all 8 locales, the case survives a reload in every tree (' + scripts.size + ' distinct scripts)');
} finally {
  await browser.close();
}
