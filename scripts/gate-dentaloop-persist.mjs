// Gate check: the Denta Lab case survives a reload and a language switch.
// Reads the served site, not the source: loads the lab, ticks a tooth, reloads,
// and asserts the tooth and its numbering come back; then switches language tree
// and asserts the same case is still there.
import { createRequire } from 'node:module';
/* The gate needs a browser driver, and the site must not grow a dependency for it.
   The driver lives outside the repository; GATE_MODULES_DIR points at it. */
const require = createRequire((process.env.GATE_MODULES_DIR || '/tmp/gatekit') + '/gatekit.cjs');
const puppeteer = require('puppeteer-core');

const BASE = process.env.ATLAS_BASE || 'https://atlasworkbench.pages.dev';
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';

function fail(msg) {
  console.log('dentaloop persistence FAILED: ' + msg);
  process.exit(1);
}

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(BASE + '/dentaloop/lab/', { waitUntil: 'domcontentloaded' });

  // A tooth in the permanent dentition, as a person taps it.
  const tapped = await page.evaluate(() => {
    const b = [...document.querySelectorAll('.d-t')].find((el) => el.dataset.f === '16');
    if (!b) return null;
    b.click();
    return b.dataset.f;
  });
  if (!tapped) fail('no tooth 16 on the served page');
  await new Promise((r) => setTimeout(r, 300));

  const before = await page.evaluate(() => (document.getElementById('sum') || {}).innerText || '');
  if (!/16 \/ 3 \/ UR6/.test(before)) fail('the summary did not read 16 / 3 / UR6 before the reload: ' + JSON.stringify(before.slice(0, 200)));

  // The lab order is deliberately not kept any more: the chart is, the order and its free
  // text are not, and the page says so. Type into an order field so the check has
  // something that must NOT come back.
  const typed = await page.evaluate(() => {
    const el = document.querySelector('#lo_case, #lo_practice, #lo_patient, #lo_contact')
      || [...document.querySelectorAll('input[id^=lo_]')].find((i) => i.type === 'text');
    if (!el) return null;
    el.value = 'GATE-1';
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return el.id;
  });
  if (!typed) fail('no lab-order field on the served page to type into');

  await page.reload({ waitUntil: 'domcontentloaded' });
  await new Promise((r) => setTimeout(r, 400));

  const after = await page.evaluate((id) => ({
    sum: (document.getElementById('sum') || {}).innerText || '',
    field: (document.getElementById(id) || {}).value,
  }), typed);
  if (!/16 \/ 3 \/ UR6/.test(after.sum)) fail('after the reload the chart was gone: ' + JSON.stringify(after.sum.slice(0, 200)));
  /* The order does not come back, and that is the decision, not a regression: the owner
     moved persistence to chart controls only, so the gate asserts the clearing and the
     sentence that tells the reader about it, instead of the old restore. */
  if (after.field !== '') fail('after the reload the order field ' + typed + ' still read ' + JSON.stringify(after.field) + ', but the page says order details clear');
  const says = await page.evaluate(() => document.body.innerText);
  if (!/Only the tooth chart is saved|An older draft/i.test(says)) fail('the page does not say that only the chart is saved: ' + JSON.stringify(says.slice(0, 200)));
  const keys = await page.evaluate(() => Object.keys(localStorage));
  if (!keys.includes('atlas.dentaloop.chart.v2')) fail('the chart is not stored under the chart key: ' + JSON.stringify(keys));

  // A language switch is the other thing that reloads the page without warning.
  await page.goto(BASE + '/de/dentaloop/lab/', { waitUntil: 'domcontentloaded' });
  await new Promise((r) => setTimeout(r, 400));
  const inGerman = await page.evaluate(() => ({
    sum: (document.getElementById('sum') || {}).innerText || '',
    lang: document.documentElement.lang,
  }));
  if (!/16 \/ 3 \/ UR6/.test(inGerman.sum)) fail('after the language switch the case was gone: ' + JSON.stringify(inGerman.sum.slice(0, 200)));

  const kept = await page.evaluate(() => [...document.querySelectorAll('.d-meta')].map((e) => e.innerText).join(' '));
  if (!/browser/i.test(kept)) fail('the page does not say the case is kept in this browser');

  // The Arabic tree keeps its own copy of the lab scripts, so it is checked on its own
  // path: the same case, written in English, has to come back in Arabic.
  await page.goto(BASE + '/ar/dentaloop/lab/', { waitUntil: 'domcontentloaded' });
  await new Promise((r) => setTimeout(r, 400));
  const arabic = await page.evaluate(() => ({
    sum: (document.getElementById('sum') || {}).innerText || '',
    dir: document.documentElement.dir,
    kept: [...document.querySelectorAll('.d-meta')].map((e) => e.innerText).join(' '),
  }));
  if (arabic.dir !== 'rtl') fail('the Arabic tree did not render right to left');
  if (!/16 \/ 3 \/ UR6/.test(arabic.sum)) fail('the Arabic tree lost the case: ' + JSON.stringify(arabic.sum.slice(0, 200)));
  if (!/المتصفح/.test(arabic.kept)) fail('the Arabic tree does not say the case is kept in the browser: ' + JSON.stringify(arabic.kept.slice(0, 120)));

  console.log('dentaloop persistence passed: the chart survived reload, the German switch and the Arabic tree, the order field cleared and the page says so (' + (typed || 'no field') + ')');
} finally {
  await browser.close();
}
