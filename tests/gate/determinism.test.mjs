import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const TOOL = 'tests/gate/determinism.mjs';
const report = (findings, routes = 3) => ({ routes, findings });

async function pair(a, b) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'gate-det-'));
  const pa = path.join(dir, 'a.json');
  const pb = path.join(dir, 'b.json');
  await fs.writeFile(pa, JSON.stringify(a) + '\n');
  await fs.writeFile(pb, JSON.stringify(b) + '\n');
  return [pa, pb];
}
const run = (a, b) => spawnSync(process.execPath, [TOOL, '--compare', a, b], { encoding: 'utf8' });

test('identical reports agree', async () => {
  const f = [{ assertion: 'A13-img-alt-present', route: '/a/', lang: 'en', message: 'img without alt: x' }];
  const [a, b] = await pair(report(f), report(f));
  const res = run(a, b);
  assert.equal(res.status, 0, res.stdout + res.stderr);
});

test('order and run metadata do not count as a difference', async () => {
  const one = { assertion: 'A13-img-alt-present', route: '/a/', lang: 'en', message: 'm' };
  const two = { assertion: 'A15-control-name', route: '/b/', lang: 'ar', message: 'm' };
  const [a, b] = await pair({ routes: 3, ran_at: '2026-01-01T00:00:00Z', findings: [one, two] }, { routes: 3, ran_at: '2026-02-02T00:00:00Z', findings: [two, one] });
  assert.equal(run(a, b).status, 0);
});

test('a finding that appears only in one run is a difference', async () => {
  const one = { assertion: 'A13-img-alt-present', route: '/a/', lang: 'en', message: 'm' };
  const extra = { assertion: 'A17-no-horizontal-overflow', route: '/a/', lang: 'en', width: 390, message: 'wide' };
  const [a, b] = await pair(report([one]), report([one, extra]));
  const res = run(a, b);
  assert.equal(res.status, 1);
  assert.match(res.stdout, /has a finding run 1 did not/);
});

test('a walk that covered a different number of routes is a difference', async () => {
  const [a, b] = await pair(report([], 190), report([], 189));
  const res = run(a, b);
  assert.equal(res.status, 1);
  assert.match(res.stdout, /different numbers of routes/);
});
