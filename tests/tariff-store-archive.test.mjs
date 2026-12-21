// Two stores travel as one compressed archive each. These tests are about the promises that
// makes: the archive round-trips, the build refuses a store it cannot verify, and the manifest
// tells the page where the preferences are.

import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const script = path.join(root, 'scripts', 'tariff-store-archive.py');

test('both large stores are committed as one archive each, and both unpack verifiably', () => {
  for (const name of ['gb', 'ca']) {
    const archive = path.join(root, 'data', 'tariffs', `${name}.tar.gz`);
    assert.ok(fs.existsSync(archive), `${name}.tar.gz is not in the tree`);
    assert.ok(fs.statSync(archive).size < 12 * 1024 * 1024, `${name}.tar.gz is too large to travel`);
  }
  const out = execFileSync('python3', [script, '--check'], { cwd: root, encoding: 'utf8' });
  assert.match(out, /gb: verified \d+ rows/);
  assert.match(out, /ca: verified \d+ rows/);
});

test('a corrupted chapter stops the unpack instead of shipping a half store', () => {
  // Hermetic: the archive script is imported and pointed at a temporary store root, so the
  // real stores are never packed, unpacked or touched by this test.
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'store-'));
  const py = `
import hashlib, importlib.util, json, pathlib, sys
spec = importlib.util.spec_from_file_location('tsa', ${JSON.stringify(script)})
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
m.STORES = pathlib.Path(${JSON.stringify(work)})
store = m.STORES / 'ca'
(store / 'chapters').mkdir(parents=True, exist_ok=True)
body = json.dumps([{'national_code': '0101210000', 'regime': 'mfn'}])
(store / 'chapters' / 'ch-01.json').write_text(body)
sha = hashlib.sha256(body.encode()).hexdigest()
(store / 'index.json').write_text(json.dumps({'counts': {'lines': 1}, 'chapters': {'01': {'lines': 1, 'sha256': sha}}}))
m.pack('ca')
# Rewrite the chapter inside the archive itself, leaving index.json untouched, so the only
# thing that can catch it is the checksum. Then remove the unpacked store: the archive is the
# only source left, exactly as it is on a fresh clone.
import io, shutil, tarfile
src = m.archive_path('ca')
with tarfile.open(src, 'r:gz') as tar:
    items = [(i.name, tar.extractfile(i).read()) for i in tar.getmembers() if i.isfile()]
with tarfile.open(src, 'w:gz') as tar:
    for name, data in items:
        if name == 'chapters/ch-01.json':
            data = data.replace(b'0101', b'0102')
        info = tarfile.TarInfo(name)
        info.size = len(data)
        tar.addfile(info, io.BytesIO(data))
shutil.rmtree(store)
m.unpack('ca')
`;
  const result = spawnSync('python3', ['-c', py], { encoding: 'utf8' });
  assert.notEqual(result.returncode, 0, 'unpacking a store whose chapter does not match must fail');
  const said = `${result.stdout || ''}${result.stderr || ''}`;
  assert.match(said, /does not match the checksum|holds \d+ rows|missing after unpacking/);
});

test('an archive that is not in the repository stops the unpack by name', () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'store-'));
  const py = `
import importlib.util, pathlib
spec = importlib.util.spec_from_file_location('tsa', ${JSON.stringify(script)})
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
m.STORES = pathlib.Path(${JSON.stringify(work)})
m.unpack('gb')
`;
  const result = spawnSync('python3', ['-c', py], { encoding: 'utf8' });
  assert.notEqual(result.returncode, 0);
  assert.match(`${result.stdout || ''}${result.stderr || ''}`, /gb\.tar\.gz is missing/);
});

test('the manifest names the preferential file per chapter, and only where there is one', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'data', 'tariffs', 'index.json'), 'utf8'));
  const byId = Object.fromEntries(manifest.stores.map((s) => [s.jurisdiction, s]));
  for (const id of ['GB', 'CA']) {
    const pref = byId[id].preferential || {};
    assert.ok(Object.keys(pref).length > 50, `${id} should carry preferential files per chapter`);
    for (const [chapter, file] of Object.entries(pref)) {
      assert.equal(file, `ch-${chapter}.pref.json`);
      assert.ok(fs.existsSync(path.join(root, 'data', 'tariffs', byId[id].path, 'chapters', file)),
        `${id} ${file} is named in the manifest but not on disk`);
    }
  }
  for (const id of ['EG', 'AU', 'US', 'EU']) {
    assert.deepEqual(byId[id].preferential || {}, {}, `${id} keeps its single-file store`);
  }
});

test('the page carries the control that fetches preferences, and the copy in every language', () => {
  const zip = path.join(os.tmpdir(), 'atlas-archive-test.zip');
  execFileSync('python3', [path.join(root, 'scripts', 'build-atlas.py'), zip], { cwd: root, encoding: 'utf8' });
  const html = execFileSync('python3', ['-c',
    `import zipfile,sys; print(zipfile.ZipFile(${JSON.stringify(zip)}).read('customs/index.html').decode())`,
  ], { encoding: 'utf8' });
  assert.match(html, /id="cc-pref-load"/);
  const pages = { 'customs/index.html': 'Rates by origin',
                  'ar/customs/index.html': 'الأسعار حسب المنشأ',
                  'es/customs/index.html': 'Tipos por origen',
                  'zh-hans/customs/index.html': '按原产地查看税率' };
  for (const [entry, needle] of Object.entries(pages)) {
    const page = execFileSync('python3', ['-c',
      `import zipfile; print(zipfile.ZipFile(${JSON.stringify(zip)}).read(${JSON.stringify(entry)}).decode())`,
    ], { encoding: 'utf8' });
    assert.ok(page.includes(needle), `${entry} is missing the preferences copy`);
  }
});
