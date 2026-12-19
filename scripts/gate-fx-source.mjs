// Gate check: the rate the money path converts at is a source the Sources page names.
//
// Sources opens by saying every live figure on the site comes from one of the registers
// it lists. The customs conversion came from the Central Bank of Egypt's quote, read
// through Frankfurter, and no row said so: a live number with no listed source, on the
// page that promises the opposite. The row is in the one list every locale renders, and
// this gate holds the two ends together: what the API says its source is, and what the
// served page says it read.
import { createRequire } from 'node:module';
const require = createRequire((process.env.GATE_MODULES_DIR || '/tmp/gatekit') + '/gatekit.cjs');
const puppeteer = require('puppeteer-core');

const BASE = process.env.ATLAS_BASE || 'https://atlasworkbench.pages.dev';
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const LANGS = ['', 'ar/', 'de/', 'es/', 'fr/', 'ru/', 'hi/', 'zh-hans/'];

function fail(msg) {
  console.log('fx source FAILED: ' + msg);
  process.exit(1);
}

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844 });

  /* What the money path says it read, from the deployment's own answer. */
  await page.goto(BASE + '/api/customs/fx?base=USD&quote=EGP', { waitUntil: 'domcontentloaded' });
  const raw = await page.evaluate(() => document.body.innerText);
  let fx = null;
  try { fx = JSON.parse(raw); } catch { fx = null; }
  if (!fx || !fx.ok) {
    /* A static copy of the build has no functions behind it, so the endpoint half only
       applies to a deployment. The row half below still has to hold everywhere. */
    if (/atlasworkbench\.pages\.dev/.test(BASE)) fail('the fx endpoint did not answer with a rate: ' + JSON.stringify(raw.slice(0, 200)));
    console.log('note: no fx endpoint on ' + BASE + ', checking the listed row only');
  }
  if (fx && fx.ok) {
    const sourceName = (fx.source && fx.source.name) || '';
    const sourceUrl = (fx.source && fx.source.url) || '';
    if (!/Central Bank of Egypt/i.test(sourceName)) fail('the fx endpoint no longer names the Central Bank of Egypt: ' + sourceName);
    if (!/frankfurter/i.test(sourceUrl)) fail('the fx endpoint no longer reads through Frankfurter: ' + sourceUrl);
  }

  /* The row, in every language tree. */
  for (const lang of LANGS) {
    await page.goto(BASE + '/' + lang + 'sources/', { waitUntil: 'domcontentloaded' });
    await new Promise((r) => setTimeout(r, 250));
    /* Each source is a list item carrying its own use, access and check date. */
    const rows = await page.evaluate(() => [...document.querySelectorAll('li')]
      .filter((li) => li.querySelector('.src-use'))
      .map((li) => ({
        text: (li.innerText || '').replace(/\s+/g, ' ').trim(),
        hrefs: [...li.querySelectorAll('a')].map((a) => a.getAttribute('href')),
      })));
    /* Arabic names the bank in Arabic; the other trees carry the source's own name. */
    const row = rows.find((r) => /Central Bank of Egypt|البنك المركزي المصري/i.test(r.text));
    if (!row) fail((lang || 'en/') + 'sources/ has no row for the Central Bank of Egypt');
    if (!/Frankfurter/i.test(row.text)) fail((lang || 'en/') + ' row does not say it is read through Frankfurter: ' + JSON.stringify(row.text));
    if (!row.hrefs.some((h) => /api\.frankfurter\.dev/.test(h || ''))) fail((lang || 'en/') + ' row does not link the source: ' + JSON.stringify(row.hrefs));

    /* The badge counts what this page lists, so the two cannot drift apart. */
    await page.goto(BASE + '/' + (lang || ''), { waitUntil: 'domcontentloaded' });
    await new Promise((r) => setTimeout(r, 200));
    const badge = await page.evaluate(() => {
      const b = document.querySelector('b');
      const m = /^\s*(\d+)\s*sources, all named/i.exec((b && b.parentElement && b.parentElement.innerText) || '');
      return m ? Number(m[1]) : null;
    });
    if (lang === '' ) {
      if (badge === null) fail('the hub badge no longer states a source count');
      if (badge !== rows.length) fail('the hub badge says ' + badge + ' sources and the Sources page lists ' + rows.length);
    }
  }

  console.log('fx source passed: the money path names the Central Bank of Egypt through Frankfurter, every language lists and links that row, and the hub badge counts what the page lists');
} finally {
  await browser.close();
}
