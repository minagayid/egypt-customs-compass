import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const js = read('atlas-pages/innovator.js');
const py = ['scripts/build-atlas-pages.py','scripts/atlas_de.py','scripts/atlas_es.py','scripts/atlas_fr.py','scripts/atlas_ru.py','scripts/atlas_zh.py','scripts/atlas_hi.py'].map(read).join('\n');
test('every record says whether this page can read it, and the list can show only those', () => {
  assert.match(js, /function textState\(p\) \{/, 'one place decides what this page knows about a record text');
  assert.match(js, /function readable\(p\) \{ return textState\(p\) !== 'none'; \}/);
  assert.match(js, /data-read="1"/, 'a readable record is marked');
  assert.match(js, /data-read="0"/, 'a record with no text is marked too');
  assert.match(js, /if \(onlyReadable && !usable\(p\)\) return;/, 'the filter hides what Studio cannot use');
  assert.match(py, /id="iv-readable"/, 'the filter is in the options panel');
  assert.match(py, /id="cc-filter"/, 'the studio can offer the filter');
});
test('the refusal names what could not be read and offers the filter', () => {
  assert.match(js, /cc_no_text_named/, 'the refusal names the records');
  assert.match(js, /ccFilter\.onclick/, 'the filter is one click away from the refusal');
  assert.match(js, /These are metadata only: \{list\}/);
  for (const k of ['only_readable','iv_read_yes','iv_read_no','cc_no_text_named','cc_filter_on']) {
    assert.ok(py.includes(k + '='), 'missing key ' + k);
  }
});
