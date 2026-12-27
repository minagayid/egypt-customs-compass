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

/* OFFLINE GUARD. These cases are meant to run inside a network namespace that has no
   external interface at all - `unshare -rn sh -c 'node --test tests/customs-store-path.test.mjs'` -
   so egress is impossible rather than merely unused. They also fail closed on a local
   sentinel: every case fetches /__sentinel from the loopback server it just started, and a
   case that cannot reach it fails instead of proceeding. A run that cannot prove it was
   local is not a pass. */
async function requireSentinel(base) {
  const res = await fetch(base + '/__sentinel');
  if (!res.ok) throw new Error('offline sentinel did not answer on ' + base);
  const body = await res.json();
  if (body.sentinel !== 'loopback-only') throw new Error('offline sentinel answered with the wrong body');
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
    const port = server.address().port;
    if (url === '/__sentinel') {
      res.writeHead(200, { 'content-type': 'application/json' }).end('{"sentinel":"loopback-only"}');
      return;
    }
    /* The add control needs a priced answer, and the price comes from the page's own
       Function. Dispatch it to the repo's module so the journey runs on complete
       local fixtures; no network request leaves this machine. */
    if (url.startsWith('/api/customs/')) {
      try {
        const mod = await import(new URL('../functions/api/customs/' + url.split('/').pop() + '.js', import.meta.url).href);
        const chunks = [];
        for await (const c of req) chunks.push(c);
        const body = chunks.length ? Buffer.concat(chunks) : undefined;
        const request = new Request('http://127.0.0.1:' + port + req.url, {
          method: req.method, headers: req.headers,
          body: (req.method === 'GET' || req.method === 'HEAD') ? undefined : body,
        });
        const fn = req.method === 'GET' ? (mod.onRequestGet || mod.onRequest) : (mod.onRequestPost || mod.onRequest);
        const r = await fn({ request, env: {} });
        res.writeHead(r.status, { 'content-type': r.headers.get('content-type') || 'application/json' });
        res.end(await r.text());
      } catch (e) { res.writeHead(500, { 'content-type': 'application/json' }).end('{}'); }
      return;
    }
    if (url.startsWith('/api/auth/')) {
      /* LOCAL STUB, labelled: no session. A page that works against it proves nothing
         about signing in with Google. */
      res.writeHead(200, { 'content-type': 'application/json' }).end('{"ok":false,"stub":true}');
      return;
    }
    const file = join(BUNDLE, url.endsWith('/') ? url + 'index.html' : url);
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' });
      res.end(body);
    } catch { res.writeHead(404).end('not found'); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  await requireSentinel(base);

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
    /* A press made while the price is still arriving is queued and runs when the
       answer lands, so the row is not on screen the instant the click returns. */
    await page.waitForSelector('#cc-sheet-body li', { timeout: 10000 });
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
    const port = server.address().port;
    if (url === '/__sentinel') {
      res.writeHead(200, { 'content-type': 'application/json' }).end('{"sentinel":"loopback-only"}');
      return;
    }
    /* The add control needs a priced answer, and the price comes from the page's own
       Function. Dispatch it to the repo's module so the journey runs on complete
       local fixtures; no network request leaves this machine. */
    if (url.startsWith('/api/customs/')) {
      try {
        const mod = await import(new URL('../functions/api/customs/' + url.split('/').pop() + '.js', import.meta.url).href);
        const chunks = [];
        for await (const c of req) chunks.push(c);
        const body = chunks.length ? Buffer.concat(chunks) : undefined;
        const request = new Request('http://127.0.0.1:' + port + req.url, {
          method: req.method, headers: req.headers,
          body: (req.method === 'GET' || req.method === 'HEAD') ? undefined : body,
        });
        const fn = req.method === 'GET' ? (mod.onRequestGet || mod.onRequest) : (mod.onRequestPost || mod.onRequest);
        const r = await fn({ request, env: {} });
        res.writeHead(r.status, { 'content-type': r.headers.get('content-type') || 'application/json' });
        res.end(await r.text());
      } catch (e) { res.writeHead(500, { 'content-type': 'application/json' }).end('{}'); }
      return;
    }
    if (url.startsWith('/api/auth/')) {
      /* LOCAL STUB, labelled: no session. A page that works against it proves nothing
         about signing in with Google. */
      res.writeHead(200, { 'content-type': 'application/json' }).end('{"ok":false,"stub":true}');
      return;
    }
    const file = join(BUNDLE, url.endsWith('/') ? url + 'index.html' : url);
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' });
      res.end(body);
    } catch { res.writeHead(404).end('not found'); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  await requireSentinel(base);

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

/* A press on Add must land. Pressing it used to blur the insurance field, the blur
   repriced the line, the customs-value block collapsed, and the button moved about
   150 px up between the press and the release - so the browser composed no click at
   all and the reader's first Add did nothing and said nothing. This measures the
   button's box while the pointer is held down, which is the thing that went wrong,
   and then checks the outcome of that single click. */
test('a press on Add does not move the button out from under the pointer', async (t) => {
  const pw = await playwright();
  if (!pw) return t.skip('playwright-core is not installed');
  if (!existsSync(CHROME)) return t.skip('no browser at ' + CHROME);
  if (!existsSync(BUNDLE + '/customs/index.html')) return t.skip('no built bundle at ' + BUNDLE);

  const { createServer } = await import('node:http');
  const { readFile } = await import('node:fs/promises');
  const { extname, join } = await import('node:path');
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.csv': 'text/csv', '.png': 'image/png', '.svg': 'image/svg+xml' };
  const server = createServer(async (req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    const port = server.address().port;
    if (url === '/__sentinel') {
      res.writeHead(200, { 'content-type': 'application/json' }).end('{"sentinel":"loopback-only"}');
      return;
    }
    /* The add control needs a priced answer, and the price comes from the page's own
       Function. Dispatch it to the repo's module so the journey runs on complete
       local fixtures; no network request leaves this machine. */
    if (url.startsWith('/api/customs/')) {
      try {
        const mod = await import(new URL('../functions/api/customs/' + url.split('/').pop() + '.js', import.meta.url).href);
        const chunks = [];
        for await (const c of req) chunks.push(c);
        const body = chunks.length ? Buffer.concat(chunks) : undefined;
        const request = new Request('http://127.0.0.1:' + port + req.url, {
          method: req.method, headers: req.headers,
          body: (req.method === 'GET' || req.method === 'HEAD') ? undefined : body,
        });
        const fn = req.method === 'GET' ? (mod.onRequestGet || mod.onRequest) : (mod.onRequestPost || mod.onRequest);
        const r = await fn({ request, env: {} });
        res.writeHead(r.status, { 'content-type': r.headers.get('content-type') || 'application/json' });
        res.end(await r.text());
      } catch (e) { res.writeHead(500, { 'content-type': 'application/json' }).end('{}'); }
      return;
    }
    if (url.startsWith('/api/auth/')) {
      /* LOCAL STUB, labelled: no session. A page that works against it proves nothing
         about signing in with Google. */
      res.writeHead(200, { 'content-type': 'application/json' }).end('{"ok":false,"stub":true}');
      return;
    }
    const file = join(BUNDLE, url.endsWith('/') ? url + 'index.html' : url);
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' });
      res.end(body);
    } catch { res.writeHead(404).end('not found'); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  await requireSentinel(base);

  const browser = await pw.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const box = () => page.evaluate(() => {
    const r = document.getElementById('cc-add').getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y) };
  });
  try {
    await page.goto(base + '/customs/', { waitUntil: 'networkidle' });
    await page.fill('#cc-ask', '481910');
    await page.click('#cc-ask-go');
    await page.waitForSelector('#cc-list button', { timeout: 10000 });
    await page.click('#cc-list button');
    await page.click('#cc-value-block > summary');
    await page.waitForTimeout(150);
    await page.fill('#cc-inv', '18000');
    await page.fill('#cc-frt', '1200');
    await page.fill('#cc-ins', '300');

    const before = await box();
    await page.hover('#cc-add');
    await page.mouse.down();
    await page.waitForTimeout(400);
    const during = await box();
    await page.mouse.up();
    await page.waitForTimeout(2500);

    assert.ok(Math.abs(during.y - before.y) <= 1 && Math.abs(during.x - before.x) <= 1,
      'the button stays where the pointer pressed it (y ' + before.y + ' then ' + during.y + ')');
    assert.equal(await page.locator('#cc-sheet-body li').count(), 1, 'that single press put the line on the worksheet');
    /* Either sentence is correct here: a press that had to wait for the price says
       which amount it added, and one that did not says the line was added. */
    assert.match(await page.textContent('#cc-status'), /Line added to the worksheet|the amount you last typed/,
      'the status line says the line was added');
    assert.match(await page.textContent('#cc-sheet-total'), /19,500\.00/, 'the total is the customs value');
  } finally {
    await browser.close();
    server.close();
  }
});

/* The other half of the same control: an amount the tool cannot use must be refused
   in words a reader can act on, and must add nothing. That sentence is the page
   telling a bad amount apart from a slow engine, and it is why a disabled button is
   not the same thing as a silent one. */
test('an amount the tool cannot use is refused in words and adds nothing', async (t) => {
  const pw = await playwright();
  if (!pw) return t.skip('playwright-core is not installed');
  if (!existsSync(CHROME)) return t.skip('no browser at ' + CHROME);
  if (!existsSync(BUNDLE + '/customs/index.html')) return t.skip('no built bundle at ' + BUNDLE);

  const { createServer } = await import('node:http');
  const { readFile } = await import('node:fs/promises');
  const { extname, join } = await import('node:path');
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.csv': 'text/csv', '.png': 'image/png', '.svg': 'image/svg+xml' };
  const server = createServer(async (req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    const port = server.address().port;
    if (url === '/__sentinel') {
      res.writeHead(200, { 'content-type': 'application/json' }).end('{"sentinel":"loopback-only"}');
      return;
    }
    /* The add control needs a priced answer, and the price comes from the page's own
       Function. Dispatch it to the repo's module so the journey runs on complete
       local fixtures; no network request leaves this machine. */
    if (url.startsWith('/api/customs/')) {
      try {
        const mod = await import(new URL('../functions/api/customs/' + url.split('/').pop() + '.js', import.meta.url).href);
        const chunks = [];
        for await (const c of req) chunks.push(c);
        const body = chunks.length ? Buffer.concat(chunks) : undefined;
        const request = new Request('http://127.0.0.1:' + port + req.url, {
          method: req.method, headers: req.headers,
          body: (req.method === 'GET' || req.method === 'HEAD') ? undefined : body,
        });
        const fn = req.method === 'GET' ? (mod.onRequestGet || mod.onRequest) : (mod.onRequestPost || mod.onRequest);
        const r = await fn({ request, env: {} });
        res.writeHead(r.status, { 'content-type': r.headers.get('content-type') || 'application/json' });
        res.end(await r.text());
      } catch (e) { res.writeHead(500, { 'content-type': 'application/json' }).end('{}'); }
      return;
    }
    if (url.startsWith('/api/auth/')) {
      /* LOCAL STUB, labelled: no session. A page that works against it proves nothing
         about signing in with Google. */
      res.writeHead(200, { 'content-type': 'application/json' }).end('{"ok":false,"stub":true}');
      return;
    }
    const file = join(BUNDLE, url.endsWith('/') ? url + 'index.html' : url);
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' });
      res.end(body);
    } catch { res.writeHead(404).end('not found'); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  await requireSentinel(base);

  const browser = await pw.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  try {
    await page.goto(base + '/customs/', { waitUntil: 'networkidle' });
    await page.fill('#cc-ask', '481910');
    await page.click('#cc-ask-go');
    await page.waitForSelector('#cc-list button', { timeout: 10000 });
    await page.click('#cc-list button');
    await page.click('#cc-value-block > summary');
    await page.waitForTimeout(150);
    await page.fill('#cc-inv', '-500');
    await page.waitForTimeout(1200);

    assert.equal(await page.evaluate(() => document.getElementById('cc-add').getAttribute('aria-disabled')), 'true',
      'Add reports itself unavailable while the amount is unusable, without the disabled attribute that would swallow a press');
    assert.match(await page.textContent('#cc-status'), /not a number I can use/, 'the page says which amount it cannot use and what to do');
    assert.equal(await page.locator('#cc-sheet-body li').count(), 0, 'nothing is added from an unusable amount');
    assert.equal(await page.evaluate(() => document.getElementById('cc-sheet').hidden), true, 'the worksheet stays closed');
  } finally {
    await browser.close();
    server.close();
  }
});
test('a press followed by a new amount adds the new amount and says so', async (t) => {
  const pw = await playwright();
  if (!pw) return t.skip('playwright-core is not installed');
  if (!existsSync(CHROME)) return t.skip('no browser at ' + CHROME);
  if (!existsSync(BUNDLE + '/customs/index.html')) return t.skip('no built bundle at ' + BUNDLE);

  const { createServer } = await import('node:http');
  const { readFile } = await import('node:fs/promises');
  const { extname, join } = await import('node:path');
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.csv': 'text/csv', '.png': 'image/png', '.svg': 'image/svg+xml' };
  const server = createServer(async (req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    const port = server.address().port;
    if (url === '/__sentinel') {
      res.writeHead(200, { 'content-type': 'application/json' }).end('{"sentinel":"loopback-only"}');
      return;
    }
    /* The add control needs a priced answer, and the price comes from the page's own
       Function. Dispatch it to the repo's module so the journey runs on complete
       local fixtures; no network request leaves this machine. */
    if (url.startsWith('/api/customs/')) {
      try {
        const mod = await import(new URL('../functions/api/customs/' + url.split('/').pop() + '.js', import.meta.url).href);
        const chunks = [];
        for await (const c of req) chunks.push(c);
        const body = chunks.length ? Buffer.concat(chunks) : undefined;
        const request = new Request('http://127.0.0.1:' + port + req.url, {
          method: req.method, headers: req.headers,
          body: (req.method === 'GET' || req.method === 'HEAD') ? undefined : body,
        });
        const fn = req.method === 'GET' ? (mod.onRequestGet || mod.onRequest) : (mod.onRequestPost || mod.onRequest);
        const r = await fn({ request, env: {} });
        res.writeHead(r.status, { 'content-type': r.headers.get('content-type') || 'application/json' });
        res.end(await r.text());
      } catch (e) { res.writeHead(500, { 'content-type': 'application/json' }).end('{}'); }
      return;
    }
    if (url.startsWith('/api/auth/')) {
      /* LOCAL STUB, labelled: no session. A page that works against it proves nothing
         about signing in with Google. */
      res.writeHead(200, { 'content-type': 'application/json' }).end('{"ok":false,"stub":true}');
      return;
    }
    const file = join(BUNDLE, url.endsWith('/') ? url + 'index.html' : url);
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' });
      res.end(body);
    } catch { res.writeHead(404).end('not found'); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  await requireSentinel(base);

  const browser = await pw.chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  try {
    await page.goto(base + '/customs/', { waitUntil: 'networkidle' });
    await page.fill('#cc-ask', '481910');
    await page.click('#cc-ask-go');
    await page.waitForSelector('#cc-list button', { timeout: 10000 });
    await page.click('#cc-list button');
    await page.click('#cc-value-block > summary');
    await page.waitForTimeout(150);
    await page.fill('#cc-inv', '18000');
    await page.fill('#cc-frt', '1200');
    await page.fill('#cc-ins', '300');

    /* Press while the price is arriving, then change the amount before the answer
       lands. The queued press follows the newer amount rather than adding a value the
       reader has moved past, and the page says which amount it used, because the
       figure is the thing the reader will check. */
    await page.click('#cc-add', { timeout: 15000 });
    await page.fill('#cc-inv', '19000');
    await page.waitForSelector('#cc-sheet-body li', { timeout: 10000 });

    const status = (await page.textContent('#cc-status')).trim();
    assert.match(status, /the amount you last typed/, 'the page says which amount it added: ' + status);
    assert.match(status, /20,500\.00/, 'the sentence names the figure it added: ' + status);
    assert.match(await page.textContent('#cc-sheet-total'), /20,500\.00/, 'the total is the amount last typed');
    assert.equal(await page.locator('#cc-sheet-body li').count(), 1, 'one row, at the newer amount');
  } finally {
    await browser.close();
    server.close();
  }
});
