// The worksheet saves one key per market, and it can only save under markets it knows.
//
// The list was four markets while six were live, so a Canadian or British line was written
// under no key and read back as nothing: the reader added it, reloaded, and it was gone.
// The list now carries every market the page prices, and the manifest's own list is merged
// in when it loads, so a market added to the data cannot be missing from the sheet.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const page = fs.readFileSync(path.join(root, 'atlas-pages', 'customs.js'), 'utf8');

test('the worksheet knows every market the page prices', () => {
  const m = /var MARKETS = \[([^\]]+)\]/.exec(page);
  assert.ok(m, 'the worksheet market list is gone');
  const list = m[1].split(',').map((s) => s.trim().replace(/^'|'$/g, '')).filter(Boolean);
  for (const market of ['EG', 'US', 'AU', 'EU', 'GB', 'CA', 'unknown']) {
    assert.ok(list.includes(market), `${market} is missing from the worksheet market list`);
  }
});

test('the manifest adds its markets to the list before the sheet is read', () => {
  const i = page.indexOf('manifest = loaded;');
  assert.ok(i > -1, 'the manifest load is gone');
  const region = page.slice(i, i + 600);
  assert.match(region, /MARKETS\.indexOf\(j\) === -1/, 'a manifest market is added to the list');
  assert.match(region, /sheet = readSheet\(\)/, 'the sheet is read again once the markets are known');
});
