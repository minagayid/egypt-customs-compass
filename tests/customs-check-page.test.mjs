// The inspector's page: the declaration, the comparison, and the date of the rate.
//
// The page is the inspector's system, so what makes a verdict readable is read on the built page
// rather than promised in a comment. It is a separate file from the check's own tests so that this
// page and the route behind it can land in either order.
import test from 'node:test';
import assert from 'node:assert/strict';

test('the check page carries the declaration, the comparison and the date of the rate', async () => {
  /* The page is the inspector's system, so what makes a verdict readable is tested on the built
   * page rather than promised in a comment: a field for the declared duty, a place for the verdict
   * and its reason, the comparison the verdict rests on, and the line where the date of the rate is
   * printed. Both languages the screen is written in. */
  const { execFileSync } = await import('node:child_process');
  const out = execFileSync('python3', ['-c', `
import importlib, pathlib, re, json, sys
sys.path.insert(0, 'scripts')
m = importlib.import_module('build-atlas-pages')
pages = m.make_pages(pathlib.Path('.'))
found = {}
for lang in ('customs/check/index.html', 'ar/customs/check/index.html'):
    h = pages[lang]
    found[lang] = {
        'duty field': 'id="ck-duty"' in h,
        'verdict': 'id="ck-verdict"' in h,
        'reason': 'id="ck-message"' in h,
        'comparison': 'id="ck-expected"' in h and 'id="ck-declared"' in h and 'id="ck-tolerance"' in h,
        'rate date': 'id="ck-read-on"' in h,
        'script': '/site/customs-check.js' in h,
        'noindex': 'noindex' in h,
    }
print(json.dumps(found))
`], { cwd: new URL('..', import.meta.url).pathname, encoding: 'utf8' });
  const found = JSON.parse(out);
  for (const [page, marks] of Object.entries(found)) {
    for (const [what, ok] of Object.entries(marks)) assert.ok(ok, `${page}: ${what} is missing`);
  }
});
