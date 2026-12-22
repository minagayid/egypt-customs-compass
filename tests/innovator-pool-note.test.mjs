import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
test('a rate-limited source is never given a time it cannot honour', () => {
  const js = read('atlas-pages/innovator.js');
  assert.ok(!js.includes('resetClock'), 'the reset clock is gone from the page');
  assert.ok(!js.includes('until {t}'), 'no sentence prints a reset time');
  assert.ok(!js.includes('resetInSeconds'), 'the page ignores the reset seconds the API still returns');
  assert.match(js, /rate-limited on the shared keyless pool/);
  assert.match(js, /comes from the sources that answered/);
  for (const f of ['scripts/build-atlas-pages.py','scripts/atlas_de.py','scripts/atlas_es.py','scripts/atlas_fr.py','scripts/atlas_ru.py','scripts/atlas_zh.py','scripts/atlas_hi.py']) {
    const py = read(f);
    assert.ok(py.includes('iv_pool_note='), f + ' has no pool note');
    assert.ok(!py.includes('reason_rate_limited_until'), f + ' still carries a countdown string');
  }
});
