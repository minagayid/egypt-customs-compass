// Gate check: an empty order field is reported as missing, not as invalid.
// "The sent date is not a date" was the one line in the missing-field list that accused the
// reader instead of telling them what to add, and it fired on an untouched form. This reads
// the served page, presses Record this version with nothing typed, and requires the sent date
// to be named as missing in the language on screen, in all eight trees.
import { createRequire } from 'node:module';
const require = createRequire((process.env.GATE_MODULES_DIR || '/tmp/gatekit') + '/gatekit.cjs');
const puppeteer = require('puppeteer-core');

const BASE = process.env.ATLAS_BASE || 'https://atlasworkbench.pages.dev';
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const LANGS = ['', 'ar/', 'de/', 'es/', 'fr/', 'ru/', 'hi/', 'zh-hans/'];

const MISSING = {
  '': /add the sent date/i,
  'ar/': /أضف تاريخ الإرسال/,
  'de/': /Sendedatum ergänzen/i,
  'es/': /Añade la fecha de envío/i,
  'fr/': /Ajoutez la date d’envoi/i,
  'ru/': /Укажите дату отправки/i,
  'hi/': /भेजने की तारीख जोड़ें/,
  'zh-hans/': /请填写寄出日期/,
};

function fail(msg) {
  console.log('dentaloop missing wording FAILED: ' + msg);
  process.exit(1);
}

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  for (const lang of LANGS) {
    await page.goto(BASE + '/' + lang + 'dentaloop/lab/', { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'domcontentloaded' });
    await new Promise((r) => setTimeout(r, 300));

    /* The identity fields are asked for first, so fill them and leave the sent date empty:
       that is the state the reader was in when the page accused them. */
    await page.evaluate(() => {
      const set = (id, v) => { const el = document.getElementById(id); if (el) { el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); } };
      set('lo_dentist', 'Dr Gate');
      set('lo_practice', 'Gate practice');
      set('lo_contact', 'gate@example.com');
      set('lo_lab', 'Gate lab');
      set('lo_sent', '');
    });
    await new Promise((r) => setTimeout(r, 300));

    const pressed = await page.evaluate(() => {
      const b = [...document.querySelectorAll('button')].find((x) => /record this version|سجّل|Version|versión|version|версию|संस्करण|版本/i.test(x.textContent || ''));
      if (!b) return false;
      b.click();
      return true;
    });
    if (!pressed) fail(lang + 'dentaloop/lab/ has no Record this version button');
    await new Promise((r) => setTimeout(r, 600));

    /* The fixes live in the Checks list (#lo-find); #lo-need only carries the sentence above it. */
    const text = await page.evaluate(() => (document.getElementById('lo-find') || {}).innerText || document.body.innerText);
    if (/not a date|kein Datum|n’est pas une date|no es una fecha|указана неверно|सही तारीख नहीं|格式不正确|ليس تاريخًا/i.test(text)) {
      fail(lang + 'still calls an empty sent date invalid: ' + JSON.stringify(text.slice(0, 160)));
    }
    if (!MISSING[lang].test(text)) fail(lang + 'does not name the sent date as missing: ' + JSON.stringify(text.slice(0, 160)));
  }
  /* The other half: the invalid branch must still be there. It can no longer be reached
     from a stored case, because the lab order stopped being persisted on 19 December (the
     chart is kept, the order clears), and a date input cannot hold a non-date. So it is
     proven against the served script instead: the missing check, and the invalid check
     still after it. */
  for (const lang of LANGS) {
    const url = BASE + '/' + lang + 'dentaloop/lab/lab-order.js';
    const res = await fetch(url, { headers: { 'cache-control': 'no-cache' } });
    if (!res.ok) fail('the order script answered ' + res.status + ' at ' + url);
    const body = await res.text();
    if (!/!String\(order\.sent \|\| ''\)\.trim\(\)\) add\('error',\s*'need_sent_date'\)/.test(body)) fail(lang + 'lab-order.js no longer asks for a missing sent date');
    if (!/else if \(!isDate\(order\.sent\)\) add\('error',\s*'bad_sent_date'\)/.test(body)) fail(lang + 'lab-order.js no longer calls a typed sent date invalid');
  }

  console.log('dentaloop missing wording passed: an empty sent date reads as missing in all eight trees, and the invalid check is still in the served script of every tree');
} finally {
  await browser.close();
}
