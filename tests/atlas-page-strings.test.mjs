// A key can sit in a copy table, be asked for by the page script, and still never reach the page,
// because each page passes a named list of strings rather than the whole table. When that happens
// the page falls back to the English literal in the script and the reader gets English on a page
// that was written for them. Three shipped that way: the doctor's licence label, the licence-form
// refusal, and the recovery sentence. This test is what stops the next one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url).pathname;
const build = readFileSync(ROOT + 'scripts/build-atlas-pages.py', 'utf8');
const account = readFileSync(ROOT + 'scripts/account_pages.py', 'utf8');

const script = (name) => readFileSync(ROOT + 'atlas-pages/' + name, 'utf8');
const asked = (name) => [...new Set([...script(name).matchAll(/S\.([a-z0-9_]+)/g)].map((m) => m[1]))];
const quoted = (text) => [...text.matchAll(/'([a-z0-9_]+)'/g)].map((m) => m[1]);

/* The account page builds its string list in Python. err_password is passed on its own, formatted
 * with the minimum password length, so it is not in the list. */
const accountPassed = () => {
  const list = account.match(/'strings': dict\(\{k: c\[k\] for k in \(([^)]*)\)\}/s);
  assert.ok(list, 'the account page passes a named list of strings');
  return new Set([...quoted(list[1]), 'err_password']);
};

/* The two customs pages pass a JSON blob with an id the script reads. */
const blobPassed = (id) => {
  const blob = build.match(new RegExp('id="' + id + '">\\{json\\.dumps\\(\\{k: c\\[k\\] for k in \\(([^)]*)\\)\\}'));
  assert.ok(blob, 'the ' + id + ' page passes a named list of strings');
  return new Set(quoted(blob[1]));
};

const SURFACES = [
  {name: 'the account page', script: 'account.js', passed: accountPassed},
  {name: "the inspector's check", script: 'customs-check.js', passed: () => blobPassed('ck-i18n')},
  {name: "the exporter's origin page", script: 'customs-origin.js', passed: () => blobPassed('og-i18n')},
];

for (const surface of SURFACES) {
  test('every string ' + surface.name + ' asks for is passed to it', () => {
    const passed = surface.passed();
    const missing = asked(surface.script).filter((key) => !passed.has(key));
    assert.deepEqual(missing, [], surface.name + ' asks for strings that never reach it, so they render as the English literal: ' + missing.join(', '));
    assert.ok(passed.size >= 8, 'the passed list was actually read (' + passed.size + ' keys)');
  });
}
