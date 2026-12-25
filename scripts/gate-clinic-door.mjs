// Gate check: the HomzDoctor landing does not invite a stranger through a door that
// refuses them.
//
// The landing offered "Clinician page" next to "Open the case service". The clinician
// page is a sign-in form for the clinic's one account, with no public sign-up, so a
// lead who pressed it arrived at a password box they could not use. The label now says
// what the door is, in every language, and the gate checks both halves: the label, and
// that the page behind it really is a sign-in rather than an open queue.
import { createRequire } from 'node:module';
const require = createRequire((process.env.GATE_MODULES_DIR || '/tmp/gatekit') + '/gatekit.cjs');
const puppeteer = require('puppeteer-core');

const BASE = process.env.ATLAS_BASE || 'https://atlasworkbench.pages.dev';
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';

const LANGS = [
  { path: '', signIn: /clinician sign-in/i, old: /^clinician page$/i },
  { path: 'ar/', signIn: /دخول الدكتور/, old: /^صفحة الدكتور$/ },
  { path: 'de/', signIn: /anmeldung für ärztinnen/i, old: /^seite für ärztinnen und ärzte$/i },
  { path: 'fr/', signIn: /connexion soignant/i, old: /^page pour les soignants$/i },
  { path: 'es/', signIn: /acceso del médico/i, old: /^página del médico$/i },
  { path: 'ru/', signIn: /вход для врачей/i, old: /^страница для врачей$/i },
  { path: 'hi/', signIn: /चिकित्सक साइन-इन/, old: /^चिकित्सकों के लिए पृष्ठ$/ },
  { path: 'zh-hans/', signIn: /医生登录/, old: /^医生页面$/ },
];

function fail(msg) {
  console.log('clinic door FAILED: ' + msg);
  process.exit(1);
}

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844 });

  for (const l of LANGS) {
    await page.goto(BASE + '/' + l.path + 'homzdoctor/', { waitUntil: 'domcontentloaded' });
    await new Promise((r) => setTimeout(r, 300));
    const links = await page.evaluate(() => [...document.querySelectorAll('a[href*="/homzdoctor/clinic"]')]
      .map((a) => ({ href: a.getAttribute('href'), text: (a.textContent || '').replace(/\s+/g, ' ').trim(), hidden: a.offsetParent === null })));
    if (!links.length) fail((l.path || 'en/') + 'homzdoctor/ has no clinician link at all');
    for (const link of links) {
      if (link.hidden) continue;
      if (l.old.test(link.text)) fail((l.path || 'en/') + ' still invites a stranger with ' + JSON.stringify(link.text));
      if (!l.signIn.test(link.text)) fail((l.path || 'en/') + ' clinician link does not say it is a sign-in: ' + JSON.stringify(link.text));
    }
  }

  /* The door itself, as a signed-out visitor meets it. */
  const clinic = await browser.newPage();
  await clinic.setViewport({ width: 390, height: 844 });
  await clinic.goto(BASE + '/homzdoctor/clinic/', { waitUntil: 'domcontentloaded' });
  await new Promise((r) => setTimeout(r, 1200));
  const door = await clinic.evaluate(() => ({
    text: document.body.innerText.slice(0, 900),
    hasEmail: Boolean(document.getElementById('hd-email')),
    hasPassword: Boolean(document.getElementById('hd-password')),
    queue: document.querySelectorAll('[data-case], .hd-case').length,
  }));
  if (!door.hasEmail || !door.hasPassword) fail('the clinician page no longer asks for a sign-in, so the label is wrong: ' + JSON.stringify(door.text.slice(0, 200)));
  if (door.queue > 0) fail('a signed-out visitor is shown cases on the clinician page: ' + String(door.queue));

  console.log('clinic door passed: every landing labels the clinician door as a sign-in in its own language, the old invitation is gone, and the page behind it asks for the clinic account');
} finally {
  await browser.close();
}
