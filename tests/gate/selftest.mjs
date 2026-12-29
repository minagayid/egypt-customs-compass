#!/usr/bin/env node
/**
 * The gate's own self test.
 *
 * A gate that cannot be shown to catch a defect is worse than no gate, so this runs both
 * passes against pages built to carry one defect each and fails if any assertion stays
 * quiet. It also runs a clean page and fails if anything is reported there, because a gate
 * that starts over-reporting is the other way it stops being trusted.
 *
 * Every assertion either pass can make is provoked here. Two runs are not fixture pages:
 * A21 compares the walk against a site's own sitemap, so it needs a site, and the states
 * pass needs states, so both are served from a directory here. Those two are also the runs
 * that use the real code paths rather than the fixture path, which is what a change to the
 * fixtures could quietly break.
 *
 *   npm run gate:selftest
 */
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';

const CANON = 'https://gate.test';
const GATE = 'tests/gate/atlas-gate.mjs';
const STATES = 'tests/gate/scenarios.mjs';
const types = { '.html': 'text/html; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.svg': 'image/svg+xml' };

// The gate serves its own fixture pages; the two site-shaped runs need a static server, and
// that server lives here rather than in a blocking spawn so the child can reach it.
async function serveSite(dir) {
  const root = path.resolve(dir);
  const server = http.createServer(async (req, res) => {
    const rel = decodeURIComponent((req.url || '/').split('?')[0]);
    const clean = rel.replace(/^\/+/, '');
    const file = path.join(root, rel.endsWith('/') ? path.join(clean, 'index.html') : clean);
    try {
      const body = await fs.readFile(file);
      res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' });
      res.end(body);
    } catch { res.writeHead(404); res.end('not found'); }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { server, origin: `http://127.0.0.1:${server.address().port}` };
}

const pageIds = [
  'A00-route-redirect',
  'A01-canonical-present',
  'A02-canonical-absolute',
  'A03-canonical-host',
  'A04-canonical-clean',
  'A05-canonical-self',
  'A06-html-lang',
  'A07-html-dir',
  'A08-hreflang-set',
  'A09-hreflang-target',
  'A10-aria-current-nav',
  'A11-aria-current-matches-url',
  'A12-aria-current-language',
  'A13-img-alt-present',
  'A14-img-alt-meaningful',
  'A15-control-name',
  'A16-disabled-looks-enabled',
  'A17-no-horizontal-overflow',
  'A18-axe-wcag21aa',
  'A20-disabled-when-invalid',
];

const runs = [
  {
    name: 'every page-level assertion, one defect per fixture page',
    script: GATE,
    args: ['--fixture', 'tests/gate/fixtures', '--canonical-origin', CANON, '--workers', '2'],
    expect: pageIds,
  },
  {
    name: 'the lab order panel, when the page does not carry it',
    script: GATE,
    args: ['--fixture', 'tests/gate/fixtures-lab-missing', '--canonical-origin', CANON, '--workers', '2'],
    expect: ['A19-lab-order-gate'],
  },
  {
    name: 'a clean page reports nothing',
    script: GATE,
    args: ['--fixture', 'tests/gate/fixtures', '--only', 'plain.html', '--canonical-origin', CANON, '--workers', '2'],
    expect: [],
    expectZero: true,
  },
  {
    name: 'a page that answers 200 and is declared nowhere',
    script: GATE,
    site: 'tests/gate/fixtures-site',
    args: [],
    expect: ['A21-route-declared'],
  },
  {
    name: 'the states pass, on states built to be wrong',
    script: STATES,
    site: 'tests/gate/fixtures-states',
    args: [],
    expect: ['S01-state-reached', 'S02-no-broken-values', 'S03-no-horizontal-overflow', 'S04-control-name', 'S04-axe-wcag21aa', 'S05-lab-copy-gate'],
  },
];

let failed = 0;
for (const run of runs) {
  let site = null;
  const argv = [run.script, ...run.args];
  if (run.site) {
    site = await serveSite(run.site);
    argv.push('--base-url', site.origin);
  }
  if (run.expect && run.expect.length && run.script === GATE) argv.push('--expect', run.expect.join(','));
  // Asynchronous on purpose: two of these runs serve their fixture site from this process,
  // so a blocking spawn would leave the child waiting on a server that cannot answer it.
  const started = Date.now();
  const res = await new Promise((resolve) => {
    const child = spawn(process.execPath, argv, { encoding: 'utf8' });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    child.on('close', (status) => resolve({ status, out }));
  });
  if (site) site.server.close();
  const ms = Date.now() - started;
  const total = Number((res.out.match(/total findings: (\d+)/) || [])[1]);
  // The states pass has no --expect, so its expected ids are read off the findings it prints.
  const missing = (run.expect || []).filter((id) => !new RegExp(`(^|\\n)${id}\\b`).test(res.out));
  const ok = res.status === 0 && !missing.length && (!run.expectZero || total === 0);
  if (!ok) failed++;
  const what = run.expectZero
    ? `${total === 0 ? 'no' : `${total}`} finding(s) on a clean page`
    : `${(run.expect || []).length} expected assertion(s)`;
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${run.name} - ${what} - ${(ms / 1000).toFixed(1)} s`);
  if (!ok) {
    if (missing.length) console.log(`  did not fire: ${missing.join(', ')}`);
    console.log(res.out.split('\n').filter((l) => l.trim()).slice(-12).join('\n'));
  }
}
if (failed) {
  console.error(`self test: ${failed} of ${runs.length} run(s) failed`);
  process.exit(1);
}
console.log(`self test: ${runs.length} run(s) passed`);
