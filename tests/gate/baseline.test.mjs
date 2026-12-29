import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fingerprint } from './fingerprint.mjs';

const TOOL = 'tests/gate/baseline.mjs';
const finding = (assertion, route, extra = {}) => ({ assertion, route, lang: 'en', message: 'x', ...extra });

async function workdir(baseline, reports) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'gate-baseline-'));
  const file = path.join(dir, 'baseline.json');
  await fs.writeFile(file, JSON.stringify(baseline, null, 1) + '\n');
  const paths = [];
  for (const [i, report] of reports.entries()) {
    const p = path.join(dir, `report-${i}.json`);
    await fs.writeFile(p, JSON.stringify(report, null, 1) + '\n');
    paths.push(p);
  }
  return { dir, file, paths };
}

const run = (file, paths, ...flags) => spawnSync(process.execPath, [TOOL, '--file', file, '--reports', ...paths, ...flags], { encoding: 'utf8' });
const read = async (file) => JSON.parse(await fs.readFile(file, 'utf8'));

test('the gate and the baseline tool share one fingerprint definition', () => {
  const f = finding('A17-no-horizontal-overflow', '/ar/customs/', { width: 360, message: 'page scrolls sideways at 360px: 908px wide' });
  assert.equal(fingerprint(f), 'A17-no-horizontal-overflow|/ar/customs/||360|page scrolls sideways at #px: #px wide');
});

test('a full walk prunes entries that no longer reproduce', async () => {
  const keep = fingerprint(finding('A13-img-alt-present', '/a/'));
  const gone = fingerprint(finding('A13-img-alt-present', '/b/'));
  const { file, paths } = await workdir({ entries: [keep, gone], notes: [] }, [{ partial: false, findings: [finding('A13-img-alt-present', '/a/')] }]);
  const res = run(file, paths, '--prune-only', '--write');
  assert.equal(res.status, 0, res.stderr);
  assert.deepEqual((await read(file)).entries, [keep]);
});

test('a partial walk refuses to prune, and leaves the file alone', async () => {
  const keep = fingerprint(finding('A13-img-alt-present', '/a/'));
  const outside = fingerprint(finding('A13-img-alt-present', '/zz/'));
  const { file, paths } = await workdir({ entries: [keep, outside], notes: [] }, [{ partial: true, findings: [finding('A13-img-alt-present', '/a/')] }]);
  const before = await fs.readFile(file, 'utf8');
  const res = run(file, paths, '--prune-only', '--write');
  assert.equal(res.status, 1);
  assert.match(res.stderr, /refusing to prune from a partial walk/);
  assert.equal(await fs.readFile(file, 'utf8'), before);
});

test('--allow-partial prunes from a partial walk when that is the decision', async () => {
  const keep = fingerprint(finding('A13-img-alt-present', '/a/'));
  const outside = fingerprint(finding('A13-img-alt-present', '/zz/'));
  const { file, paths } = await workdir({ entries: [keep, outside], notes: [] }, [{ partial: true, findings: [finding('A13-img-alt-present', '/a/')] }]);
  const res = run(file, paths, '--prune-only', '--write', '--allow-partial');
  assert.equal(res.status, 0, res.stderr);
  assert.deepEqual((await read(file)).entries, [keep]);
});

test('an addition without a reason is refused', async () => {
  const { file, paths } = await workdir({ entries: [], notes: [] }, [{ partial: false, findings: [finding('A13-img-alt-present', '/new/')] }]);
  const res = run(file, paths, '--write');
  assert.equal(res.status, 1);
  assert.match(res.stderr, /refusing to add entries without --reason/);
});

test('an addition with a reason is written, and the reason is kept with its date', async () => {
  const { file, paths } = await workdir({ entries: [], notes: [] }, [{ partial: false, findings: [finding('A13-img-alt-present', '/new/')] }]);
  const res = run(file, paths, '--write', '--reason', 'a new page landed with a known defect');
  assert.equal(res.status, 0, res.stderr);
  const after = await read(file);
  assert.equal(after.entries.length, 1);
  assert.match(after.notes.at(-1), /a new page landed with a known defect/);
  assert.match(after.notes.at(-1), /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}: /);
});
