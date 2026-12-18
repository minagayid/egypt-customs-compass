// Gate check: on the served Innovator page, the Chat tab carries the disclosure and a
// consent control a reader can reach, and Send actually leaves once it is ticked.
import { createRequire } from 'node:module';
const require = createRequire((process.env.GATE_MODULES_DIR || '/tmp/gatekit') + '/gatekit.cjs');
const puppeteer = require('puppeteer-core');

const BASE = process.env.ATLAS_BASE || 'https://atlasworkbench.pages.dev';
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';

function fail(msg) {
  console.log('innovator chat FAILED: ' + msg);
  process.exit(1);
}

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(BASE + '/innovator/', { waitUntil: 'domcontentloaded' });

  await page.evaluate(() => document.getElementById('iv-tab-chat').click());
  await new Promise((r) => setTimeout(r, 400));

  // 1. the panel itself carries the disclosure and a reachable consent box
  const panel = await page.evaluate(() => {
    const pane = document.getElementById('iv-pane-chat');
    const box = document.getElementById('tk-consent');
    const note = document.getElementById('tk-disclose');
    const r = box ? box.getBoundingClientRect() : null;
    return {
      hidden: pane ? pane.hidden : null,
      hasBox: Boolean(box),
      boxVisible: Boolean(r && r.width > 0 && r.height > 0),
      noteVisible: Boolean(note && note.getBoundingClientRect().height > 0),
      noteText: note ? note.innerText.slice(0, 80) : '',
    };
  });
  if (panel.hidden) fail('the chat panel did not open');
  if (!panel.hasBox) fail('the chat panel has no consent control');
  if (!panel.boxVisible) fail('the chat consent control is not visible');
  if (!panel.noteVisible) fail('the chat panel does not show the disclosure');

  // 2. Send without consent sends nothing and says so in this panel
  const requests = [];
  page.on('request', (r) => { if (r.url().includes('/api/innovator/')) requests.push(r.url()); });
  await page.type('#tk-input', 'A clamp that holds a cable at a fixed tension');
  await page.evaluate(() => document.getElementById('tk-send').click());
  await new Promise((r) => setTimeout(r, 1500));
  const refused = await page.evaluate(() => (document.getElementById('iv-pane-chat') || {}).innerText || '');
  if (requests.length) fail('something left the page before consent: ' + requests.join(', '));
  if (!/nothing has been sent/i.test(refused)) fail('the refusal was not shown in the chat panel: ' + JSON.stringify(refused.slice(0, 120)));

  // 3. the box a reader never ticked arrives empty
  const fresh = await page.evaluate(() => {
    const b = document.getElementById('tk-consent');
    const note = document.getElementById('tk-consent-note');
    return { checked: b.checked, noteShown: note ? !note.hidden : null };
  });
  if (fresh.checked) fail('the consent box was pre-ticked on a load where the reader never ticked it');
  if (fresh.noteShown) fail('the earlier-in-session line showed before anything was ticked');

  // 4. tick, then send: it leaves
  await page.evaluate(() => { const b = document.getElementById('tk-consent'); b.click(); });
  await new Promise((r) => setTimeout(r, 300));
  await page.evaluate(() => document.getElementById('tk-send').click());
  await new Promise((r) => setTimeout(r, 6000));
  if (!requests.length) fail('after consenting, Send still sent nothing');

  // 5. after a reload the box is still empty and a line says the session carries the tick
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.evaluate(() => document.getElementById('iv-tab-chat').click());
  await new Promise((r) => setTimeout(r, 400));
  const after = await page.evaluate(() => {
    const b = document.getElementById('tk-consent');
    const note = document.getElementById('tk-consent-note');
    const disclose = document.getElementById('tk-disclose');
    return {
      checked: b.checked,
      noteShown: note ? !note.hidden : null,
      noteText: note ? note.innerText.slice(0, 60) : '',
      disclosureShown: Boolean(disclose && disclose.getBoundingClientRect().height > 0),
    };
  });
  if (after.checked) fail('after the reload the box came back ticked');
  if (!after.noteShown) fail('after the reload nothing said the session already carries the tick');
  if (!after.disclosureShown) fail('after the reload the disclosure was not readable');

  console.log('innovator chat passed: disclosure and consent in the panel, blocked before, sent after, reload shows the line and not a ticked box (' + requests.length + ' request)');
} finally {
  await browser.close();
}
