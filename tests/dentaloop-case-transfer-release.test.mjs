import { readFileSync, existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';

for (const root of ['../atlas-dentaloop/lab/', '../atlas-dentaloop/ar/lab/']) {
  const url = (file) => new URL(root + file, import.meta.url);
  test(root + ' keeps case JSON transfer out of the public practice tool', () => {
    const html = readFileSync(url('index.html'), 'utf8');
    assert.doesNotMatch(html, /denta-case-file|dl-case-(?:export|input)/);
    assert.equal(existsSync(url('denta-case-file.js')), false);
    assert.match(html, /src="stl-check\.js"/);
    assert.match(html, /src="denta\.js"/);
    const js = readFileSync(url('denta.js'), 'utf8');
    assert.match(js, /dentaloop-stl-file-receipt\.json/);
    assert.match(js, /id="stl-file-report"/);
  });
}
