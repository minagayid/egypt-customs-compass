// The five headers the audit asks for, checked against the pages they are served with. A content
// policy that is wrong breaks a page without saying anything, so this test reads every served HTML
// file, finds every inline script and every external origin it loads, and fails if the policy would
// block one of them. It fails the same way if the policy loses a header, so a later edit cannot
// quietly drop one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative } from 'node:path';
import { SECURITY_HEADERS, CONTENT_SECURITY_POLICY, PERMISSIONS_POLICY } from '../functions/_middleware.js';

const ROOT = new URL('..', import.meta.url).pathname;
const SKIP = ['node_modules', '.git', 'atlas-backup-site', 'hf-spaces', 'tests', 'scripts'];

function htmlFiles(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP.includes(name) || name.startsWith('.')) continue;
    const path = join(dir, name);
    const info = statSync(path);
    if (info.isDirectory()) htmlFiles(path, out);
    else if (name.endsWith('.html')) out.push(path);
  }
  return out;
}

const FILES = htmlFiles(ROOT);
const sources = (policy, directive) => {
  const part = policy.split(';').map((p) => p.trim()).find((p) => p.startsWith(directive + ' '));
  return part ? part.slice(directive.length + 1).split(/\s+/) : [];
};

test('the five headers are all declared, with the values the audit names', () => {
  assert.equal(SECURITY_HEADERS['referrer-policy'], 'no-referrer');
  assert.equal(SECURITY_HEADERS['x-content-type-options'], 'nosniff');
  assert.equal(SECURITY_HEADERS['x-frame-options'], 'DENY');
  assert.match(SECURITY_HEADERS['content-security-policy'], /default-src 'self'/);
  assert.match(SECURITY_HEADERS['permissions-policy'], /^geolocation=\(self\)/);
  assert.equal(SECURITY_HEADERS['permissions-policy'], PERMISSIONS_POLICY);
});

test('every inline script in every served page is allowed by its hash', () => {
  const scriptSrc = sources(CONTENT_SECURITY_POLICY, 'script-src');
  const hashes = scriptSrc.filter((s) => s.startsWith("'sha256-"));
  assert.ok(hashes.length > 0, 'at least the one served inline module is named');
  let checked = 0;
  for (const file of FILES) {
    const html = readFileSync(file, 'utf8');
    for (const match of html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)) {
      const digest = 'sha256-' + createHash('sha256').update(match[1], 'utf8').digest('base64');
      assert.ok(hashes.includes("'" + digest + "'"), relative(ROOT, file) + ' has an inline script the policy would block: ' + digest);
      checked += 1;
    }
  }
  assert.ok(checked >= 1, 'the served inline script was actually found and checked');
});

test('every external origin the pages load is allowed by the directive that governs it', () => {
  const allowed = {
    script: sources(CONTENT_SECURITY_POLICY, 'script-src'),
    style: sources(CONTENT_SECURITY_POLICY, 'style-src'),
    img: sources(CONTENT_SECURITY_POLICY, 'img-src'),
    frame: sources(CONTENT_SECURITY_POLICY, 'frame-src'),
  };
  const sameOrigin = (url) => !/^[a-z][a-z0-9+.-]*:/i.test(url) && !url.startsWith('//');
  const covers = (list, url) => list.some((entry) => {
    if (entry === "'self'") return url.startsWith('/') || sameOrigin(url);
    if (entry === 'https:') return url.startsWith('https://');
    if (entry === 'data:') return url.startsWith('data:');
    return url.startsWith(entry);
  });
  const problems = [];
  for (const file of FILES) {
    const html = readFileSync(file, 'utf8');
    const patterns = [
      ['script', /<script[^>]*\bsrc="([^"]+)"/g],
      ['style', /<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g],
      ['img', /<img[^>]*\bsrc="([^"]+)"/g],
      ['frame', /<iframe[^>]*\bsrc="([^"]+)"/g],
    ];
    for (const [kind, pattern] of patterns) {
      for (const match of html.matchAll(pattern)) {
        const url = match[1];
        if (url.startsWith('data:') && kind === 'img') continue;
        if (!covers(allowed[kind], url)) problems.push(relative(ROOT, file) + ' ' + kind + ' ' + url);
      }
    }
  }
  assert.deepEqual(problems, [], 'the policy blocks resources the pages load');
});

test('the policy does not open script-src to inline scripts or to a wildcard', () => {
  const scriptSrc = sources(CONTENT_SECURITY_POLICY, 'script-src');
  assert.ok(!scriptSrc.includes("'unsafe-inline'"), 'inline script is allowed by hash, not by exception');
  assert.ok(!scriptSrc.includes("'unsafe-eval'"));
  assert.ok(!scriptSrc.some((s) => s.includes('*')), 'no wildcard origin');
  assert.ok(!sources(CONTENT_SECURITY_POLICY, 'default-src').some((s) => s.includes('*')));
});

test('the policy the build writes into _headers is the policy the middleware serves', () => {
  /* Two copies of one string is a drift waiting to happen, and this one already drifted once: the
   * build's version refused every form and every Google frame while the middleware served no CSP at
   * all, so the rule never reached a response and nobody saw the difference. */
  const build = readFileSync(new URL('../scripts/build-atlas.py', import.meta.url), 'utf8');
  const declared = [...build.matchAll(/^\s*Content-Security-Policy: (.+)$/gm)].map((m) => m[1].trim());
  assert.ok(declared.length >= 2, 'the site rule and the GenoPedia rule are both declared');
  for (const line of declared) assert.equal(line, CONTENT_SECURITY_POLICY, '_headers and the middleware disagree');
});
