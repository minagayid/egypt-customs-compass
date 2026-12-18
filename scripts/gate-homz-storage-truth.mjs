// Gate check: the HomzDoctor page a lead reaches tells the truth about what it keeps.
//
// The landing said "Keeps up to ten cases in this browser, so a carer can come back to each
// person's form" three lines under "This public demonstration keeps nothing". The ten-case
// list belongs to a clinic deployment. This gate holds both halves of that: the landing must
// not promise a case list this deployment cannot give, and the case service must still show
// what really happens on a demonstration - prepare a case, and the page says nothing was
// stored; reload, and it says no cases are saved on this device.
import { createRequire } from 'node:module';
const require = createRequire((process.env.GATE_MODULES_DIR || '/tmp/gatekit') + '/gatekit.cjs');
const puppeteer = require('puppeteer-core');

const BASE = process.env.ATLAS_BASE || 'https://atlasworkbench.pages.dev';
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';

function fail(msg) {
  console.log('homz storage truth FAILED: ' + msg);
  process.exit(1);
}

const LANDINGS = [
  { path: 'homzdoctor/', about: /About this tool|عن الأداة/i, claim: /keeps the draft|بتخزّن المسوّدة/i, qualifier: /clinic deployment|نسخة العيادة/i, promise: /^keeps up to ten cases in this browser, so a carer/i },
  { path: 'ar/homzdoctor/', about: /About this tool|عن الأداة/i, claim: /keeps the draft|بتخزّن المسوّدة/i, qualifier: /clinic deployment|نسخة العيادة/i, promise: /^بتحفظ لحد عشر حالات في المتصفح ده/i },
];

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844 });

  for (const l of LANDINGS) {
    await page.goto(BASE + '/' + l.path, { waitUntil: 'domcontentloaded' });
    await new Promise((r) => setTimeout(r, 500));
    const about = await page.evaluate(() => {
      const d = [...document.querySelectorAll('details')].find((x) => /About|عن الأداة/i.test(x.textContent || ''));
      if (d) d.open = true;
      return d ? d.innerText : '';
    });
    if (!about) fail(l.path + ' has no About block');
    const bullets = about.split('\n').map((x) => x.trim()).filter(Boolean);
    if (bullets.some((b) => l.promise.test(b))) fail(l.path + ' still promises a case list this deployment cannot give: ' + JSON.stringify(bullets.find((b) => l.promise.test(b))));
    if (!bullets.some((b) => l.claim.test(b))) fail(l.path + ' does not say what it does keep (the draft): ' + JSON.stringify(about.slice(0, 300)));
    if (!bullets.some((b) => l.claim.test(b) && l.qualifier.test(b))) fail(l.path + ' mentions the ten-case list without naming the clinic deployment');
  }

  /* The service itself, walked the way a lead walks it. */
  const app = await browser.newPage();
  await app.setViewport({ width: 390, height: 844 });
  await app.goto(BASE + '/homzdoctor/app/', { waitUntil: 'domcontentloaded' });
  await app.evaluate(() => localStorage.clear());
  await app.reload({ waitUntil: 'domcontentloaded' });
  await new Promise((r) => setTimeout(r, 800));
  await app.evaluate(() => document.getElementById('hd-example').click());
  await new Promise((r) => setTimeout(r, 400));
  await app.evaluate(() => { const c = document.getElementById('hd-ack'); if (c && !c.checked) c.click(); });
  await new Promise((r) => setTimeout(r, 200));
  await app.evaluate(() => document.getElementById('hd-submit').click());
  await new Promise((r) => setTimeout(r, 6000));

  const prepared = await app.evaluate(() => ({
    live: (document.getElementById('hd-live') || {}).textContent || '',
    cases: localStorage.getItem('homzdoctor.cases.v1'),
  }));
  if (!/nothing was stored|no case id/i.test(prepared.live)) fail('a demonstration case does not say that nothing was stored: ' + JSON.stringify(prepared.live.slice(0, 200)));
  if (prepared.cases && prepared.cases !== '[]') fail('a demonstration case wrote a case list to this device: ' + prepared.cases.slice(0, 200));

  await app.reload({ waitUntil: 'domcontentloaded' });
  await new Promise((r) => setTimeout(r, 1200));
  const reloaded = await app.evaluate(() => document.body.innerText);
  if (!/no cases are saved on this device|no cases are saved/i.test(reloaded)) fail('after a reload the page does not say that no cases are saved: ' + JSON.stringify(reloaded.slice(-300)));

  console.log('homz storage truth passed: the landing promises only the draft this deployment keeps and names the clinic deployment for the ten-case list; a demonstration case stores nothing, and a reload says so');
} finally {
  await browser.close();
}
