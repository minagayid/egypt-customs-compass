// The deploy once went down because the UK and Canadian stores travel as one archive each and the
// CI runner never unpacked them: every customs test failed on a missing chapter file. The unpack
// step now reads the archives in the tree instead of two names typed into the workflow, and this
// test is what keeps it that way.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const workflow = readFileSync(join(root, '.github/workflows/demo-checks.yml'), 'utf8');
const script = readFileSync(join(root, 'scripts/tariff-store-archive.py'), 'utf8');

test('CI unpacks every archived store, not a list of names', () => {
  assert.match(workflow, /tariff-store-archive\.py --unpack-all/);
  assert.doesNotMatch(workflow, /tariff-store-archive\.py --unpack (gb|ca)/);
});

test('the archive script discovers stores from the archives in the tree', () => {
  assert.match(script, /def archived_stores\(\)/);
  const archives = readdirSync(join(root, 'data/tariffs'))
    .filter((name) => name.endsWith('.tar.xz'))
    .map((name) => name.slice(0, -'.tar.xz'.length));
  assert.ok(archives.length >= 2, 'expected the UK and Canadian stores to travel as archives');
  const listed = execFileSync('python3', [join(root, 'scripts/tariff-store-archive.py'), '--list'], { encoding: 'utf8' });
  for (const name of archives) {
    assert.match(listed, new RegExp('^' + name + ': archive$', 'm'), `${name} is packed but --list does not name it`);
  }
});

test('an archive whose store was not unpacked stops the step with the fix', () => {
  assert.match(script, /unpacked; run python3 scripts\/tariff-store-archive\.py --unpack-all/);
});
