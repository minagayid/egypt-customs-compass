#!/usr/bin/env node
/* Numbers the studio and the lab paint at runtime never reach the built HTML, so the built-page
   checks cannot see them. This reads the rendered page instead: for every value with a unit it
   compares where the digits sit against where the unit sits, because the bidi algorithm reorders
   them without changing the string. Usage: node scripts/check-arabic-runtime-numbers.cjs <base-url> */
const path = require('path');
const puppeteer = require(process.env.PUPPETEER || '/tmp/dl/fix/node_modules/puppeteer-core');

const BASE = process.argv[2] || 'https://atlasworkbench.pages.dev';
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const VALUE = /^([\d][\d.,]*)\s*(mm³|mm²|mm|µm|°|%)$/;

(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1180, height: 1400 });
  const failures = [];
  let checked = 0;

  async function measure(url, trigger) {
    await page.goto(url, { waitUntil: 'networkidle2', timeout: 60000 });
    await new Promise((r) => setTimeout(r, 1500));
    if (trigger) await page.evaluate((re) => {
      const el = [...document.querySelectorAll('button')].find((b) => new RegExp(re).test(b.textContent));
      if (el) el.click();
    }, trigger);
    await new Promise((r) => setTimeout(r, 3500));
    return page.evaluate(() => {
      const out = [];
      const els = [...document.querySelectorAll('.cs-out dd, .num-value, [data-value]')];
      for (const el of els) {
        const text = el.textContent.trim();
        const node = el.querySelector('bdi') || el;
        const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
        const t = walker.nextNode();
        if (!t) continue;
        const m = t.textContent.match(/^(\s*)([\d][\d.,]*)(\s*)(mm³|mm²|mm|µm|°|%)/);
        if (!m) continue;
        const numEnd = m[1].length + m[2].length;
        const rn = document.createRange(); rn.setStart(t, m[1].length); rn.setEnd(t, numEnd);
        const ru = document.createRange(); ru.setStart(t, numEnd + m[3].length); ru.setEnd(t, numEnd + m[3].length + m[4].length);
        const a = rn.getBoundingClientRect(), b = ru.getBoundingClientRect();
        out.push({ text, digitsLeftOfUnit: a.left <= b.left, isolated: !!el.querySelector('bdi[dir="ltr"]') });
      }
      return out;
    });
  }

  for (const [url, trigger] of [
    [`${BASE}/ar/dentaloop/`, 'استخدم المثال'],
    [`${BASE}/dentaloop/`, 'Use the worked example'],
  ]) {
    const rows = await measure(url, trigger);
    for (const row of rows) {
      checked++;
      if (!row.digitsLeftOfUnit) failures.push(`${url} renders "${row.text}" with the unit before the digits`);
      if (url.includes('/ar/') && !row.isolated) failures.push(`${url} prints "${row.text}" without an ltr isolate`);
    }
    if (!rows.length) failures.push(`${url} printed no values with units, so nothing was checked`);
  }

  await browser.close();
  if (failures.length) {
    console.log(`FAIL: ${checked} values read, ${failures.length} problem(s)`);
    for (const f of failures.slice(0, 12)) console.log('  ' + f);
    process.exit(1);
  }
  console.log(`PASS: ${checked} values with units render digits-then-unit, and the Arabic ones are ltr-isolated`);
})().catch((err) => { console.error('check failed to run:', err.message); process.exit(2); });
