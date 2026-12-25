// The exporter's page: goods, destination, origin, and a verdict about the preference.
//
// Read on the built page, not promised in a comment: a field for the origin, a place for the
// verdict and its reason, the rates the line prints, the coverage file's words, and the date the
// rate was read. Both languages the screen is written in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

test('the origin page carries the origin, the verdict and the date of the rate', () => {
  const out = execFileSync('python3', ['-c', `
import importlib, pathlib, json, sys
sys.path.insert(0, 'scripts')
m = importlib.import_module('build-atlas-pages')
pages = m.make_pages(pathlib.Path('.'))
found = {}
for page in ('customs/origin/index.html', 'ar/customs/origin/index.html'):
    h = pages[page]
    found[page] = {
        'goods field': 'id="og-goods"' in h,
        'origin field': 'id="og-origin"' in h,
        'destination': 'id="og-market"' in h,
        'verdict': 'id="og-verdict"' in h,
        'reason': 'id="og-message"' in h,
        'rates': 'id="og-rates"' in h,
        'coverage words': 'id="og-agreements"' in h,
        'rate date': 'id="og-read-on"' in h,
        'script': '/site/customs-origin.js' in h,
        'noindex': 'noindex' in h,
    }
print(json.dumps(found))
`], { cwd: new URL('..', import.meta.url).pathname, encoding: 'utf8' });
  const found = JSON.parse(out);
  for (const [page, marks] of Object.entries(found)) {
    for (const [what, ok] of Object.entries(marks)) assert.ok(ok, `${page}: ${what} is missing`);
  }
});
