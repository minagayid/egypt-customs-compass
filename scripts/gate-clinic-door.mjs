// Gate check: the clinician door says what it actually opens, in every language.
//
// The landing offered "Clinician page" next to "Open the case service". The clinician page is a
// sign-in form for the clinic's one account, with no public sign-up, so a lead who pressed it
// arrived at a password box they could not use. The label was changed to say it is a sign-in.
//
// Then the other half broke: a deployment with no clinic store has no sign-in to make, and the
// page opens the queue the pipeline builds from one fictional sentence. The label still said
// "Clinician sign-in", over a page that asked for nothing, and two visitors walking the sites as
// ordinary users read that in their first minute.
//
// So this no longer checks one label. It reads the label and the page behind it and fails when
// they disagree, in either direction: a sign-in label over a queue, or a queue label over a
// sign-in. The old invitation, "Clinician page", is still refused outright.
import { createRequire } from 'node:module';
const require = createRequire((process.env.GATE_MODULES_DIR || '/tmp/gatekit') + '/gatekit.cjs');
const puppeteer = require('puppeteer-core');

const BASE = process.env.ATLAS_BASE || 'https://atlasworkbench.pages.dev';
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';

const LANGS = [
  { path: '', signIn: /clinician sign-in/i, queue: /clinician queue/i, old: /^clinician page$/i },
  { path: 'ar/', signIn: /دخول الدكتور/, queue: /طابور الدكتور/, old: /^صفحة الدكتور$/ },
  { path: 'de/', signIn: /anmeldung für ärztinnen/i, queue: /warteschlange für ärztinnen/i, old: /^seite für ärztinnen und ärzte$/i },
  { path: 'fr/', signIn: /connexion soignant/i, queue: /file du soignant/i, old: /^page pour les soignants$/i },
  { path: 'es/', signIn: /acceso del médico/i, queue: /cola del médico/i, old: /^página del médico$/i },
  { path: 'ru/', signIn: /вход для врачей/i, queue: /очередь врача/i, old: /^страница для врачей$/i },
  { path: 'hi/', signIn: /चिकित्सक साइन-इन/, queue: /चिकित्सक कतार/, old: /^चिकित्सकों के लिए पृष्ठ$/ },
  { path: 'zh-hans/', signIn: /医生登录/, queue: /医生队列/, old: /^医生页面$/ },
];

function fail(msg) {
  console.log('clinic door FAILED: ' + msg);
  process.exit(1);
}

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844 });

  /* What the landing promises, in each language, before the door is opened. */
  const promised = new Set();
  for (const l of LANGS) {
    await page.goto(BASE + '/' + l.path + 'homzdoctor/', { waitUntil: 'domcontentloaded' });
    await new Promise((r) => setTimeout(r, 900));
    const links = await page.evaluate(() => [...document.querySelectorAll('a[href*="/homzdoctor/clinic"]')]
      .map((a) => ({ href: a.getAttribute('href'), text: (a.textContent || '').replace(/\s+/g, ' ').trim(), hidden: a.offsetParent === null })));
    if (!links.length) fail((l.path || 'en/') + 'homzdoctor/ has no clinician link at all');
    for (const link of links) {
      if (link.hidden) continue;
      if (l.old.test(link.text)) fail((l.path || 'en/') + ' still invites a stranger with ' + JSON.stringify(link.text));
      const saysSignIn = l.signIn.test(link.text);
      const saysQueue = l.queue.test(link.text);
      if (!saysSignIn && !saysQueue) {
        fail((l.path || 'en/') + ' clinician link names neither door: ' + JSON.stringify(link.text));
      }
      promised.add(saysSignIn ? 'sign-in' : 'queue');
    }
  }

  /* The door itself, as a signed-out visitor meets it, read once for each promise made. */
  const clinic = await browser.newPage();
  await clinic.setViewport({ width: 390, height: 844 });
  await clinic.goto(BASE + '/homzdoctor/clinic/', { waitUntil: 'domcontentloaded' });
  await new Promise((r) => setTimeout(r, 1500));
  const door = await clinic.evaluate(() => ({
    text: document.body.innerText.slice(0, 1400),
    hasEmail: Boolean(document.getElementById('hd-email')),
    hasPassword: Boolean(document.getElementById('hd-password')),
    signInShown: Boolean(document.getElementById('hd-signin-view')) && document.getElementById('hd-signin-view').offsetParent !== null,
    queue: document.querySelectorAll('[data-case], .hd-case').length,
  }));
  const asksForSignIn = door.hasEmail && door.hasPassword && door.signInShown;
  const showsQueue = door.queue > 0;

  if (promised.has('sign-in') && !asksForSignIn) {
    fail('the landing promises a sign-in and the page behind it does not ask for one: ' + JSON.stringify(door.text.slice(0, 220)));
  }
  if (promised.has('queue') && !showsQueue) {
    fail('the landing promises a queue and the page behind it shows none: ' + JSON.stringify(door.text.slice(0, 220)));
  }
  /* A queue on a deployment with no account behind it says, on the page, that nothing is kept. */
  if (showsQueue && !/nothing is stored|kept nowhere|does not store/i.test(door.text)) {
    fail('the open queue does not say that nothing is stored: ' + JSON.stringify(door.text.slice(0, 220)));
  }
  if (asksForSignIn && showsQueue) {
    fail('a signed-out visitor is shown cases on the clinician page: ' + String(door.queue));
  }

  console.log('clinic door passed: every landing names the door it opens (' + [...promised].join(' and ') +
    '), and the page behind it is that door');
} finally {
  await browser.close();
}
