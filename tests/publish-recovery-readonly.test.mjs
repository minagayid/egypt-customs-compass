// The publish path must not be able to move production by accident.
//
// On 25 December the publish job ran `verify-served-revision.py --repair` on every push to main.
// An unreadable read - a 403, a timeout, JSON it could not parse - arrived at the repair path
// looking exactly like a mismatch, because the reader returns an error marker and the comparison
// treats a missing field as a difference. The repair then walked back through older deployments,
// wrote a rollback on each until one "took", and compared only the commit.
//
// These tests are about calls made, not about outcomes. Each case runs the real script against a
// stub that records the method of every request it receives, and asserts that the recording of
// writes is empty - or, for the one path that is allowed to write, that it is exactly one POST to
// the deployment the operator named. A script that raises before writing and a script that writes
// nothing are different facts, and only the second one is what we want.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const VERIFY = path.join(ROOT, 'scripts', 'verify-served-revision.py');
const RECOVER = path.join(ROOT, 'scripts', 'recover-production.py');

const TARGET = { commit: 'aaaa1111', build: 'aaaa1111', functions: 'f0f0f0f0', bundle: 'b0b0b0b0' };
const OLD = { commit: 'bbbb2222', build: 'bbbb2222', functions: 'e1e1e1e1', bundle: 'c1c1c1c1' };

// One stub serves both the site and the Cloudflare API. `site` says what /version.json answers;
// `afterWrite` is what it answers once a rollback has been accepted, so the four-field readback
// is exercised rather than assumed.
function stub({ site, afterWrite = null, hang = false, status = 200, body = null, pageToken = null }) {
  const requests = [];
  let current = site;
  const server = createServer((req, res) => {
    requests.push({ method: req.method, url: req.url });
    if (hang) return; // never answers; the client's own timeout has to end the read
    if (req.method === 'POST') {
      if (afterWrite) current = afterWrite;
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ success: true, result: {} }));
    }
    if (req.url === '/' || req.url.startsWith('/?') || req.url.startsWith('/index')) {
      // The page's own asset URL carries the build token. It is what the reader actually loaded,
      // so the verify step reads it as a second identity beside the manifest.
      const token = pageToken === null ? (current && current.build) || '' : pageToken;
      res.writeHead(200, { 'content-type': 'text/html' });
      return res.end(`<html><head><script src="/site/site.js?v=${token}"></script></head><body>x</body></html>`);
    }
    if (req.url.startsWith('/version.json')) {
      if (body !== null) {
        res.writeHead(status, { 'content-type': 'application/json' });
        return res.end(body);
      }
      res.writeHead(status, { 'content-type': 'application/json' });
      return res.end(JSON.stringify(current));
    }
    res.writeHead(404, { 'content-type': 'application/json' });
    res.end('{}');
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        url: `http://127.0.0.1:${port}`,
        requests,
        writes: () => requests.filter((r) => r.method !== 'GET' && r.method !== 'HEAD'),
        close: () => new Promise((done) => server.close(done)),
      });
    });
  });
}

function expectedFile(identity) {
  const dir = mkdtempSync(path.join(tmpdir(), 'atlas-version-'));
  const file = path.join(dir, 'version.json');
  writeFileSync(file, JSON.stringify(identity));
  return file;
}

// Asynchronous on purpose: the stub lives in this process, so a blocking spawn would stop the
// event loop that has to answer the script's requests and every read would time out.
function run(script, args) {
  return new Promise((resolve) => {
    const child = spawn('python3', [script, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    const timer = setTimeout(() => child.kill('SIGKILL'), 60000);
    child.on('close', (code) => { clearTimeout(timer); resolve({ code, out }); });
  });
}

function verifyArgs(base, identity) {
  return ['--base', base, '--expected', expectedFile(identity), '--wait', '0', '--read-timeout', '1'];
}

test('a 403 on the identity is unreadable, and nothing is written', async () => {
  const s = await stub({ site: TARGET, status: 403, body: 'forbidden' });
  const r = await run(VERIFY, verifyArgs(s.url, TARGET));
  await s.close();
  assert.equal(r.code, 2, r.out);
  assert.deepEqual(s.writes(), [], 'the verify path wrote something');
});

test('a timeout on the identity is unreadable, and nothing is written', async () => {
  const s = await stub({ site: TARGET, hang: true });
  const r = await run(VERIFY, verifyArgs(s.url, TARGET));
  await s.close();
  assert.equal(r.code, 2, r.out);
  assert.deepEqual(s.writes(), [], 'the verify path wrote something');
});

test('invalid JSON is unreadable, and nothing is written', async () => {
  const s = await stub({ site: TARGET, body: '<html>not json</html>' });
  const r = await run(VERIFY, verifyArgs(s.url, TARGET));
  await s.close();
  assert.equal(r.code, 2, r.out);
  assert.deepEqual(s.writes(), [], 'the verify path wrote something');
});

test('a partial identity is unreadable, and nothing is written', async () => {
  const s = await stub({ site: { commit: TARGET.commit } });
  const r = await run(VERIFY, verifyArgs(s.url, TARGET));
  await s.close();
  assert.equal(r.code, 2, r.out);
  assert.deepEqual(s.writes(), [], 'the verify path wrote something');
});

test('the same commit with a different bundle is a mismatch, and nothing is written', async () => {
  // The case a four-field identity exists for: a commit-only comparison calls this a match.
  const s = await stub({ site: { ...TARGET, bundle: 'ffff9999' } });
  const r = await run(VERIFY, verifyArgs(s.url, TARGET));
  await s.close();
  assert.equal(r.code, 1, r.out);
  assert.deepEqual(s.writes(), [], 'the verify path wrote something');
});

test('a served identity that matches is a pass, and nothing is written', async () => {
  const s = await stub({ site: TARGET });
  const r = await run(VERIFY, verifyArgs(s.url, TARGET));
  await s.close();
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(s.writes(), [], 'the verify path wrote something');
  assert.match(r.out, /build token aaaa1111/);
});

test('a manifest that agrees while the page carries another build is a mismatch', async () => {
  // The stale-manifest case: version.json was cached and returned the right hashes, but the HTML
  // the reader got is from a different build. The token is the truth, and nothing may be written.
  const s = await stub({ site: TARGET, pageToken: 'ffff9999' });
  const r = await run(VERIFY, verifyArgs(s.url, TARGET));
  await s.close();
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /page carries build token ffff9999/);
  assert.deepEqual(s.writes(), [], 'the verify path wrote something');
});

test('a page with no build token is unreadable, and nothing is written', async () => {
  const s = await stub({ site: TARGET, pageToken: '' });
  const r = await run(VERIFY, verifyArgs(s.url, TARGET));
  await s.close();
  assert.equal(r.code, 2, r.out);
  assert.deepEqual(s.writes(), [], 'the verify path wrote something');
});

function recoverArgs(s, extra = []) {
  return ['--base', s.url, '--deployment', 'dep-0123456789',
    '--expected-commit', TARGET.commit, '--expected-build', TARGET.build,
    '--expected-functions', TARGET.functions, '--expected-bundle', TARGET.bundle,
    '--account', 'acct', '--project', 'atlasworkbench', '--token', 'tok',
    '--api-base', `${s.url}/api`, '--wait', '0', '--read-timeout', '1', ...extra];
}

test('recovery refuses to write when production cannot be read', async () => {
  const s = await stub({ site: OLD, status: 403, body: 'forbidden' });
  const r = await run(RECOVER, recoverArgs(s));
  await s.close();
  assert.equal(r.code, 2, r.out);
  assert.deepEqual(s.writes(), [], 'a write landed on top of an unreadable state');
});

test('recovery writes once, to the named deployment, and proves all four fields', async () => {
  const s = await stub({ site: OLD, afterWrite: TARGET });
  const r = await run(RECOVER, recoverArgs(s));
  await s.close();
  assert.equal(r.code, 0, r.out);
  const writes = s.writes();
  assert.equal(writes.length, 1, `expected exactly one write, saw ${writes.length}`);
  assert.equal(writes[0].method, 'POST');
  assert.match(writes[0].url, /\/deployments\/dep-0123456789\/rollback$/);
});

test('recovery fails loudly when the commit lands but the bundle does not', async () => {
  const s = await stub({ site: OLD, afterWrite: { ...TARGET, bundle: 'ffff9999' } });
  const r = await run(RECOVER, recoverArgs(s));
  await s.close();
  assert.equal(r.code, 1, r.out);
  assert.equal(s.writes().length, 1, 'recovery must not retry the write');
  assert.match(r.out, /bundle/);
});

test('recovery writes nothing when production already serves the target', async () => {
  const s = await stub({ site: TARGET });
  const r = await run(RECOVER, recoverArgs(s));
  await s.close();
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(s.writes(), [], 'a write landed when nothing needed moving');
});
