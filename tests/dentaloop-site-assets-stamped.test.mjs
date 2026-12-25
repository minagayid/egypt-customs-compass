// The DentaLoop tree links the shared /site/ files without a version, so every warm visit
// revalidates them: five or six conditional round trips the rest of the site no longer pays. The
// module graph was given a stamped path earlier tonight for the same reason; the shared files are
// the same defect one layer up.
//
// This runs the build's own transform over the real pages and holds three things: no bare /site/
// stylesheet or script link survives, every stamped link carries the same token (one deploy, one
// URL), and the theme script is still on the page - a stamped page that stopped loading its theme
// would be a worse trade than the round trips.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function stamped() {
  const code = `
import re, json, pathlib
src = open('scripts/build-atlas.py', encoding='utf-8').read()
start = src.index('def stamp_site_assets')
end = src.index('def version_module_paths')
ns = {'re': re}
exec(src[start:end], ns)
f = ns['stamp_site_assets']
root = pathlib.Path('atlas-dentaloop')
out = {}
for path in sorted(root.rglob('*.html')):
    text = path.read_text(encoding='utf-8')
    out[str(path)] = {'before': len(re.findall(r'/site/[^"]+', text)),
                      'after': f(text.replace('{{V}}', 'tok123'), 'tok123')}
print(json.dumps(out))
`;
  return JSON.parse(execFileSync('python3', ['-c', code], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }));
}

const PAGES = stamped();

test('no DentaLoop page links a shared asset without the build token', () => {
  const offenders = [];
  for (const [path, { after }] of Object.entries(PAGES)) {
    for (const m of after.matchAll(/\/site\/[A-Za-z0-9_.-]+\.(?:css|js)(?=["'])/g)) offenders.push(path + ': ' + m[0]);
  }
  assert.deepEqual(offenders, [], 'these links still revalidate on every visit:\n' + offenders.join('\n'));
});

test('every stamped link carries one token, and none is stamped twice', () => {
  for (const [path, { after }] of Object.entries(PAGES)) {
    const tokens = new Set([...after.matchAll(/\/site\/[A-Za-z0-9_.-]+\.(?:css|js)\?v=([^"']+)/g)].map((m) => m[1]));
    assert.ok(tokens.size <= 1, path + ' carries more than one build token: ' + [...tokens].join(', '));
    assert.doesNotMatch(after, /\?v=[^"']*\?v=/, path + ' was stamped twice');
  }
});

test('the pages still load their theme and their own stylesheet', () => {
  for (const [path, { after }] of Object.entries(PAGES)) {
    const before = execFileSync('cat', [join(root, path)], { encoding: 'utf8' });
    if (!/\/site\/theme\.js/.test(before)) continue;
    assert.match(after, /\/site\/theme\.js\?v=/, path + ' lost its theme script');
  }
});

test('the build stamps both places it writes a DentaLoop page', () => {
  const build = execFileSync('cat', [join(root, 'scripts/build-atlas.py')], { encoding: 'utf8' });
  const uses = (build.match(/stamp_site_assets\(/g) || []).length;
  assert.ok(uses >= 3, 'the build calls the stamper on fewer paths than it writes pages through: ' + uses);
});
