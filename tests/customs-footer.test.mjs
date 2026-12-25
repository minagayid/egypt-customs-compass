// The footer is the last thing a visitor reads, and it is the same template on every
// project. The shared sentence carries "no clinical claim", which is right on the medical
// pages and reads as somebody else's sentence on a customs tool. Each project keeps its
// own line where the shared one would be untrue of it - in every language the site serves.

import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const LANGS = ['en', 'ar', 'es', 'de', 'fr', 'ru', 'hi', 'zh-hans'];

function render(key, lang) {
  const py = `
import importlib.util, sys, os
sys.path.insert(0, ${JSON.stringify(path.join(root, 'scripts'))})
spec = importlib.util.spec_from_file_location('bap', ${JSON.stringify(path.join(root, 'scripts', 'build-atlas-pages.py'))})
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m); m.V = 'test-token'
p = [x for x in m.PROJECTS if x['key'] == ${JSON.stringify(key)}][0]
sys.stdout.write(m.project_page(${JSON.stringify(lang)}, p))
`;
  return execFileSync('python3', ['-c', py], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, cwd: root });
}

test('the customs page carries no clinical claim, in any language', () => {
  for (const lang of LANGS) {
    const html = render('customs', lang);
    const footer = html.slice(html.lastIndexOf('<footer'), html.indexOf('</footer>'));
    assert.ok(!/clinical|إكلينيكي|clínic|klinisch|clinique|клинич|चिकित्सकीय|临床/.test(footer),
      `${lang}: the customs footer still makes a clinical claim`);
    assert.ok(footer.includes('Mina Gayid') || footer.includes('مينا') || footer.includes('Гайид') || footer.includes('加伊德'),
      `${lang}: the footer still names who made the tools`);
  }
});

test('the shared sentence the medical pages use is unchanged', () => {
  // The fix is a per-project override, not an edit to the shared line: five other sites
  // are reading it, and none of them is this lane's to change.
  const build = fs.readFileSync(path.join(root, 'scripts', 'build-atlas-pages.py'), 'utf8');
  const shared = build.slice(build.indexOf('FOOTER = {'), build.indexOf('# Buttons that leave the page'));
  assert.match(shared, /No clinical claim, no binding duty estimate, no payment\./);
  const override = build.slice(build.indexOf('PROJECT_FOOTER = {'), build.indexOf('# Buttons that leave the page'));
  for (const lang of LANGS) assert.ok(override.includes(`'${lang}':`), `the override covers ${lang}`);
});
