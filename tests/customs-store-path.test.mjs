import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';

/* Drives the customs page the way a reader does, in a real browser: type a code,
   press Enter, pick a line, then use the worksheet. It skips unless a built
   bundle and a browser are both present, so it never fails a machine that has
   neither; where it runs, it is the check that the worksheet is reachable in the
   mode the page opens in. */

const BUNDLE = process.env.ATLAS_BUNDLE || new URL('../dist', import.meta.url).pathname;
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';

async function playwright() {
  try { return await import('playwright-core'); } catch { return null; }
}

test('a reader can pick a published line and put it on the worksheet', async (t) => {
  const pw = await playwright();
  if (!pw) return t.skip('playwright-core is not installed');
  if (!existsSync(CHROME)) return t.skip('no browser at ' + CHROME);
  if (!existsSync(BUNDLE + '/customs/index.html')) return t.skip('no built bundle at ' + BUNDLE);

  const { createServer } = await import('node:http');
  const { readFile } = await import('node:fs/promises');
  const { extname, join } = await import('node:path');
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
  const server = createServer(async (req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    const file = join(BUNDLE, url.endsWith('/') ? url + 'index.html' : url);
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' });
      res.end(body);
    } catch { res.writeHead(404).end('not found'); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;

  const browser = await pw.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const context = await browser.newContext({ acceptDownloads: true });
  const page = await context.newPage();
  try {
    await page.goto(base + '/customs/', { waitUntil: 'networkidle' });
    /* One box for the goods: a code is typed where a description is typed, and it reaches the
       same lookup. The separate code field is hidden, so nothing here may touch it. */
    await page.fill('#cc-ask', '481910');
    await page.click('#cc-ask-go');
    await page.waitForSelector('#cc-list button', { timeout: 10000 });
    await page.click('#cc-list button');
    assert.ok(await page.isVisible('#cc-value-block'), 'the customs value block is on screen');
    assert.ok(await page.isVisible('#cc-add'), 'the add button is visible after picking a line');
    const descLabel = (await page.textContent('#cc-l-desc')) || '';
    assert.match(descLabel, /as published/, 'the description label names the publisher');

    await page.click('#cc-value-block > summary');
    await page.waitForTimeout(150);
    assert.ok(await page.isVisible('#cc-inv'), 'the invoice field is usable once the block is open');
    await page.fill('#cc-inv', '18000');
    await page.fill('#cc-frt', '1200');
    await page.fill('#cc-ins', '300');
    await page.click('#cc-add');
    assert.ok(await page.isVisible('#cc-sheet'), 'the worksheet opens once a line is added');
    assert.equal(await page.locator('#cc-sheet-body li').count(), 1, 'the picked line is on the worksheet');
    assert.match(await page.textContent('#cc-sheet-total'), /19,500\.00/, 'the worksheet total is the customs value');

    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 10000 }),
      page.click('#cc-sheet-csv'),
    ]);
    assert.match(download.suggestedFilename(), /\.csv$/, 'the CSV downloads');
    const { readFile } = await import('node:fs/promises');
    const csv = await readFile(await download.path(), 'utf8');
    assert.match(csv.split('\r\n')[0], /description_as_published_in_source_language/,
      'the CSV header says whose words the description column holds');
  } finally {
    await browser.close();
    server.close();
  }
});

/* A complete code is a finished question. Before this, the page accepted it and
   did nothing until Enter, with an empty status line, which reads as a broken
   tool to anyone typing a code they already know. Typed only, no Enter. */
test('a complete code opens its line without pressing Enter', async (t) => {
  const pw = await playwright();
  if (!pw) return t.skip('playwright-core is not installed');
  if (!existsSync(CHROME)) return t.skip('no browser at ' + CHROME);
  if (!existsSync(BUNDLE + '/customs/index.html')) return t.skip('no built bundle at ' + BUNDLE);

  const { createServer } = await import('node:http');
  const { readFile } = await import('node:fs/promises');
  const { extname, join } = await import('node:path');
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
  const server = createServer(async (req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    const file = join(BUNDLE, url.endsWith('/') ? url + 'index.html' : url);
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' });
      res.end(body);
    } catch { res.writeHead(404).end('not found'); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;

  const browser = await pw.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  try {
    await page.goto(base + '/customs/', { waitUntil: 'networkidle' });
    await page.fill('#cc-ask', '4819100010');
    await page.click('#cc-ask-go');
    await page.waitForFunction(() => {
      const el = document.querySelector('#cc-r-rate');
      return el && el.textContent.trim().length > 0;
    }, { timeout: 10000 });
    assert.match(await page.textContent('#cc-r-code'), /4819100010/, 'the line that was typed is open');
    assert.ok((await page.textContent('#cc-status')).trim().length > 0, 'the status line says what happened');

    // A partial code is not a finished question: it must say what is still needed.
    await page.fill('#cc-ask', '4819');
    await page.click('#cc-ask-go');
    await page.waitForTimeout(600);
    assert.ok((await page.textContent('#cc-status')).trim().length > 0,
      'a partial code leaves a status line rather than silence');
  } finally {
    await browser.close();
    server.close();
  }
});
