// Gate check: on the served HomzDoctor intake page, Show an example then Prepare
// produces a case without the reader touching the slider.
import { createRequire } from 'node:module';
const require = createRequire((process.env.GATE_MODULES_DIR || '/tmp/gatekit') + '/gatekit.cjs');
const puppeteer = require('puppeteer-core');

const BASE = process.env.ATLAS_BASE || 'https://atlasworkbench.pages.dev';
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';

function fail(msg) {
  console.log('homzdoctor example FAILED: ' + msg);
  process.exit(1);
}

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 420, height: 900 });
  await page.goto(BASE + '/homzdoctor/app/', { waitUntil: 'domcontentloaded' });

  const clicked = await page.evaluate(() => {
    const ex = [...document.querySelectorAll('button')].find((b) => /example/i.test(b.textContent || ''));
    if (!ex) return false;
    ex.click();
    return true;
  });
  if (!clicked) fail('no Show an example button on the served page');
  await new Promise((r) => setTimeout(r, 400));

  const severity = await page.evaluate(() => {
    const s = document.getElementById('hd-sev');
    return { value: s && s.value, auto: s && s.dataset.auto };
  });
  if (severity.value !== '4') fail('the example did not set the slider to 4: ' + JSON.stringify(severity));

  // Consent is the disclosure gate, not the severity field; tick it and prepare.
  await page.evaluate(() => {
    const box = [...document.querySelectorAll('input[type=checkbox]')]
      .find((c) => /goes|read where|consent|agree/i.test(((c.closest('label') || {}).innerText || '') + c.id));
    if (box && !box.checked) box.click();
  });
  await new Promise((r) => setTimeout(r, 300));
  await page.evaluate(() => {
    const prep = [...document.querySelectorAll('button')].find((b) => /prepare the case/i.test(b.textContent || ''));
    if (prep) prep.click();
  });
  await new Promise((r) => setTimeout(r, 8000));

  const out = await page.evaluate(() => ({
    text: document.body.innerText,
    view: (document.getElementById('hd-case-view') || {}).innerText || '',
  }));
  if (/how bad it is from 0 to 10/i.test(out.text) && !/4 \/ 10/.test(out.view)) {
    fail('Prepare still asks for the severity the example already set');
  }
  if (!/4 \/ 10/.test(out.view)) fail('no case came back with the example severity: ' + JSON.stringify(out.view.slice(0, 200)));

  console.log('homzdoctor example passed: Show an example then Prepare produced a case reading 4 / 10');
} finally {
  await browser.close();
}
