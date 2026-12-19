// Gate check: a device that used an earlier build is told the truth about its cases.
//
// This page used to save cases, so a returning visitor's browser still holds one. On a
// demonstration deployment the page then said "1 case is saved on this device" beside
// "This deployment is a demonstration: it does not keep cases". Both sentences were
// about the same device and only one of them could be right. The cases are the
// visitor's own data, so they are named as an earlier version's and left in place,
// with Open and Delete where they were.
//
// The gate runs on a dirty profile on purpose: a clean one has nothing to contradict.
import { createRequire } from 'node:module';
const require = createRequire((process.env.GATE_MODULES_DIR || '/tmp/gatekit') + '/gatekit.cjs');
const puppeteer = require('puppeteer-core');

const BASE = process.env.ATLAS_BASE || 'https://atlasworkbench.pages.dev';
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const CASES_KEY = 'homzdoctor.cases.v2';

function fail(msg) {
  console.log('homz earlier cases FAILED: ' + msg);
  process.exit(1);
}

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844 });
  await page.goto(BASE + '/homzdoctor/app/', { waitUntil: 'domcontentloaded' });

  /* An entry in the shape the earlier build wrote: id, token, headline, status, date. */
  await page.evaluate((key) => {
    localStorage.clear();
    localStorage.setItem(key, JSON.stringify([{
      id: 'case-from-an-earlier-build',
      token: 'token-from-an-earlier-build',
      headline: 'Knee pain when climbing stairs, two weeks',
      status: 'waiting',
      created_at: '2026-12-18T20:15:00.000Z',
    }]));
  }, CASES_KEY);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await new Promise((r) => setTimeout(r, 1200));

  const painted = await page.evaluate(() => ({
    summary: (document.getElementById('hd-cases-summary') || {}).textContent || '',
    storeNote: (document.getElementById('hd-store-note') || {}).textContent || '',
  }));

  if (!/earlier version of this page/i.test(painted.summary)) fail('the count does not say the case came from an earlier version: ' + JSON.stringify(painted.summary));
  if (!/no longer keeps cases/i.test(painted.summary)) fail('the count does not say this demonstration no longer keeps cases: ' + JSON.stringify(painted.summary));
  if (/^1 case is saved on this device\.$/.test(painted.summary.trim())) fail('the old bare count is still served next to the demonstration sentence');
  if (!/does not keep cases|nothing is kept/i.test(painted.storeNote)) fail('the demonstration sentence is no longer on the page: ' + JSON.stringify(painted.storeNote));

  /* The visitor can still reach their own case: the row, and the two controls. */
  await page.evaluate(() => { const b = document.getElementById('hd-cases-toggle'); if (b) b.click(); });
  await new Promise((r) => setTimeout(r, 400));
  const row = await page.evaluate(() => {
    const li = document.querySelector('.hd-case-row');
    if (!li) return null;
    return { text: li.innerText.replace(/\s+/g, ' ').trim(), buttons: [...li.querySelectorAll('button')].map((b) => b.textContent.trim()) };
  });
  if (!row) fail('the saved case is not listed, so the visitor cannot reach it');
  if (!/Knee pain when climbing stairs/.test(row.text)) fail('the row does not carry the case headline: ' + JSON.stringify(row.text));
  if (row.buttons.length < 2) fail('the row has no Open and Delete: ' + JSON.stringify(row.buttons));

  /* Delete works: armed, then pressed, and the row leaves the list and the device. */
  await page.evaluate(() => {
    const li = document.querySelector('.hd-case-row');
    const del = [...li.querySelectorAll('button')].find((b) => /delete|احذف|مسح/i.test(b.textContent || ''));
    del.click();
    del.click();
  });
  await new Promise((r) => setTimeout(r, 3500));
  const after = await page.evaluate((key) => ({
    rows: document.querySelectorAll('.hd-case-row').length,
    stored: localStorage.getItem(key),
    summary: (document.getElementById('hd-cases-summary') || {}).textContent || '',
    live: (document.getElementById('hd-live') || {}).textContent || '',
  }), CASES_KEY);
  if (after.rows !== 0) fail('the row is still listed after Delete: ' + JSON.stringify(after));
  if (after.stored && JSON.parse(after.stored).length) fail('the case is still on the device after Delete: ' + after.stored);
  if (!/no cases are saved/i.test(after.summary)) fail('after Delete the count does not say the device is empty: ' + JSON.stringify(after.summary));
  /* The demonstration refuses every write at the storage choke point, so the case cannot
     be deleted on the server from here. The line has to say that rather than imply it went. */
  if (!/nothing was deleted on the server|removed from this device/i.test(after.live)) fail('after Delete the page does not say the removal was from this device only: ' + JSON.stringify(after.live));

  console.log('homz earlier cases passed: a case saved by an earlier build is named as such beside the demonstration sentence, listed with Open and Delete, and Delete removes it from the list and the device');
} finally {
  await browser.close();
}
