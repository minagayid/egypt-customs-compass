#!/usr/bin/env node
/**
 * The model lab's race: a result must never be painted for a fixture that is no longer selected.
 *
 * The page asks a server for one fixture's reading. If the reader changes the selection while that
 * request is in the air, the answer that lands belongs to a fixture that is no longer on screen.
 * Painted anyway, the page shows one fixture's answer under another fixture's name and labels it a
 * live model response, on a page whose whole claim is "this is what the model returned for this
 * input".
 *
 * These are the states a route walk cannot reach, in the order the defect was found:
 *   1. slow success   - A's answer lands after the reader selected B
 *   2. slow failure   - A's failure lands after the reader selected B
 *   3. A to B to A    - the answer painted is A's and is labelled live
 *   4. superseded     - A is run, the reader switches to B and runs again, then A lands late
 *   5. labelling      - a model answer reads as live, a fallback reads as the fixed screen
 *   6. eight locales  - the race again in every language, with that language's own strings
 *
 *   node tests/model-lab-race.mjs --base-url http://127.0.0.1:4173
 *
 * Fictional fixtures only, and the network is mocked: this test never asks a real model anything.
 */
import { chromium } from 'playwright';

let BASE = '';
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i] === '--base-url') BASE = String(process.argv[++i] || '').replace(/\/+$/, '');
}
if (!BASE) { console.error('--base-url is required'); process.exit(2); }
const LOCALES = ['en', 'ar', 'es', 'de', 'fr', 'ru', 'hi', 'zh-hans'];
const FIXTURES = [
  { id: 'A', intake: { story: 'sore throat and fever for three days', age: 30 } },
  { id: 'B', intake: { story: 'crushing chest pain that started an hour ago', age: 70 } },
];
const LIVE = {
  en: 'Live response for a fictional case; independent verification required.',
  ar: 'رد مباشر لحالة وهمية؛ لازم مراجعة مستقلة.',
  es: 'Respuesta en vivo para un caso ficticio; se requiere verificación independiente.',
  de: 'Live-Antwort für einen fiktiven Fall; unabhängige Prüfung erforderlich.',
  fr: 'Réponse en direct pour un cas fictif ; vérification indépendante requise.',
  ru: 'Живой ответ для вымышленного случая; нужна независимая проверка.',
  hi: 'काल्पनिक केस के लिए सीधा जवाब; स्वतंत्र जाँच ज़रूरी है।',
  'zh-hans': '虚构病例的实时回答；需要独立核验。',
};
const READY = {
  en: 'Ready: fixed server-owned examples only.',
  ar: 'جاهز: أمثلة ثابتة مملوكة للسيرفر بس، مش بياناتك.',
  es: 'Listo: solo ejemplos fijos propiedad del servidor.',
  de: 'Bereit: nur feste, servereigene Beispiele.',
  fr: 'Prêt : uniquement des exemples fixes fournis par le serveur.',
  ru: 'Готово: только фиксированные примеры с сервера.',
  hi: 'तैयार: सिर्फ़ सर्वर के तय उदाहरण।',
  'zh-hans': '就绪：仅限服务器自有的固定示例。',
};

const results = [];
async function t(name, fn){ try{ await fn(); }catch(e){ check(name, false, 'threw: '+String(e).split('\n')[0].slice(0,120)); } }
function check(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  <- ' + detail}`);
}

async function openPage(browser, locale) {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  const waiters = [];
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 120)));
  await page.route('**/api/homz/demo-assess', async (route) => {
    const req = route.request();
    if (req.method() === 'GET') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ mode: 'fictional_only', fixtures: FIXTURES }) });
    }
    const body = JSON.parse(req.postData() || '{}');
    const spec = await new Promise((resolve) => waiters.push({ body, resolve }));
    return route.fulfill({ status: spec.status, contentType: 'application/json', body: JSON.stringify(spec.json) });
  });
  await page.goto(`${BASE}/${locale === 'en' ? '' : locale + '/'}homzdoctor/model-lab/`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelectorAll('#fixture option').length >= 2, null, { timeout: 10000 });
  return { page, waiters, errors };
}

const snapshot = async (page) => ({
  result: (await page.locator('#result').innerText().catch(() => '')).trim(),
  status: (await page.locator('#status').innerText().catch(() => '')).trim(),
  title: (await page.locator('#result-title').innerText().catch(() => '')).trim(),
  reason: await page.evaluate(() => document.getElementById('result').dataset.reason || ''),
  selected: await page.evaluate(() => document.getElementById('fixture').value),
  disabled: await page.locator('#run').isDisabled().catch(() => null),
});

const success = (tag) => ({ status: 200, json: { assessment: { provider: 'p', model: 'm', summary: tag, differential: [tag], tests: [tag] }, clinical_release: false } });
const failure = () => ({ status: 500, json: { error: 'cap' } });

const browser = await chromium.launch();

// 1. slow success: the answer for A lands after the reader selected B
await t("1. slow success: the answer for A lands after the reader selected B", async () => {
  const { page, waiters } = await openPage(browser, 'en');
  await page.selectOption('#fixture', 'A');
  await page.click('#run');
  await page.waitForFunction(() => true);
  while (waiters.length < 1) await page.waitForTimeout(50);
  await page.selectOption('#fixture', 'B');
  await page.waitForTimeout(200);
  waiters[0].resolve(success('ANSWER-FOR-A'));
  await page.waitForTimeout(600);
  const s = await snapshot(page);
  check('slow success: nothing from A is painted after switching to B',
    !s.result.includes('ANSWER-FOR-A') && s.result === '' && s.status !== LIVE.en && s.reason === '',
    JSON.stringify(s));
  await page.close();
});

// 2. slow failure: the failure for A lands after switching to B, and the fallback must not be the one for A
await t("2. slow failure: the failure for A lands after switching to B, and the fallback must not be the one for A", async () => {
  const { page, waiters } = await openPage(browser, 'en');
  await page.selectOption('#fixture', 'A');
  await page.click('#run');
  while (waiters.length < 1) await page.waitForTimeout(50);
  await page.selectOption('#fixture', 'B');
  await page.waitForTimeout(200);
  waiters[0].resolve(failure());
  await page.waitForTimeout(600);
  const s = await snapshot(page);
  check('slow failure: no fixed-screen answer for A appears under B',
    s.result === '' && s.reason === '' && !/sore throat/i.test(s.result),
    JSON.stringify(s));
  await page.close();
});

// 3. A to B to A, then run: the answer is A's and is labelled live
await t("3. A to B to A, then run: the answer is A’s and is labelled live", async () => {
  const { page, waiters } = await openPage(browser, 'en');
  await page.selectOption('#fixture', 'B');
  await page.selectOption('#fixture', 'A');
  await page.click('#run');
  while (waiters.length < 1) await page.waitForTimeout(50);
  waiters[0].resolve(success('ANSWER-FOR-A'));
  await page.waitForTimeout(600);
  const s = await snapshot(page);
  check('A to B to A: the answer painted is A\'s and is labelled live',
    s.result.includes('ANSWER-FOR-A') && s.status === LIVE.en && s.selected === 'A',
    JSON.stringify(s));
  await page.close();
});

// 4. superseded request: run A, switch to B, run B, then let A land late
await t("4. superseded request: the late answer for A never paints over B", async () => {
  const { page, waiters } = await openPage(browser, 'en');
  await page.selectOption('#fixture', 'A');
  await page.click('#run');
  while (waiters.length < 1) await page.waitForTimeout(50);
  await page.selectOption('#fixture', 'B');
  await page.waitForTimeout(150);
  // A reader who changes the selection must be able to run again: the page re-enables the button
  // when the selection changes, and a page that leaves it disabled has its own defect.
  const reenabled = await page.locator('#run').isEnabled().catch(() => false);
  if (!reenabled) { check('4. superseded request: the late answer for A never paints over B', false, 'the Run button stayed disabled after the selection changed'); await page.close(); return; }
  await page.click('#run', { timeout: 5000 }).catch(() => {});
  while (waiters.length < 2) await page.waitForTimeout(50);
  waiters[0].resolve(success('LATE-FOR-A'));
  await page.waitForTimeout(500);
  const mid = await snapshot(page);
  waiters[1].resolve(success('ANSWER-FOR-B'));
  await page.waitForTimeout(600);
  const s = await snapshot(page);
  check('4. superseded request: the late answer for A never paints over B',
    !mid.result.includes('LATE-FOR-A') && s.result.includes('ANSWER-FOR-B') && !s.result.includes('LATE-FOR-A') && s.selected === 'B',
    JSON.stringify({ mid, s }));
  await page.close();
});

// 5. an actual model response and a labelled fixed screen are distinguishable
await t("5. an actual model response and a labelled fixed screen are distinguishable", async () => {
  const { page, waiters } = await openPage(browser, 'en');
  await page.selectOption('#fixture', 'A');
  await page.click('#run');
  while (waiters.length < 1) await page.waitForTimeout(50);
  waiters[0].resolve(success('MODEL-ANSWER'));
  await page.waitForTimeout(600);
  const live = await snapshot(page);
  await page.click('#run');
  while (waiters.length < 2) await page.waitForTimeout(50);
  waiters[1].resolve(failure());
  await page.waitForTimeout(600);
  const fixed = await snapshot(page);
  check('a model answer reads as live and a fallback reads as the fixed screen',
    live.status === LIVE.en && live.result.includes('MODEL-ANSWER') && !live.title.includes('Fixed') &&
    fixed.status !== LIVE.en && fixed.title.toLowerCase().includes('fixed') && fixed.reason !== '',
    JSON.stringify({ live, fixed }));
  await page.close();
});

// 6. the race, in all eight locales, with the locale's own strings
for (const loc of LOCALES) {
  const { page, waiters, errors } = await openPage(browser, loc);
  const ready = (await page.locator('#status').innerText().catch(() => '')).trim();
  await page.selectOption('#fixture', 'A');
  await page.click('#run');
  while (waiters.length < 1) await page.waitForTimeout(50);
  await page.selectOption('#fixture', 'B');
  await page.waitForTimeout(200);
  waiters[0].resolve(success('ANSWER-FOR-A'));
  await page.waitForTimeout(600);
  const s = await snapshot(page);
  check(`locale ${loc}: ready line is localised and the stale answer is not painted`,
    ready === READY[loc] && s.result === '' && s.status !== LIVE[loc] && errors.length === 0,
    JSON.stringify({ ready, s, errors }));
  await page.close();
}

await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
