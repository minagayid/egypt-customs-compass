/* A module under functions/api that nothing imports is a rule that looks landed and is not.
 *
 * One did land that way tonight: a file was swept into an unrelated commit, no route called it, and
 * every test passed because nothing exercised it. The only reason it was harmless is that nothing
 * used it. This test is the check that would have failed.
 *
 * A route is not imported by anything and is not meant to be: Cloudflare Pages calls a file whose
 * exports are onRequestGet / onRequestPost / onRequest and so on. So a file that exports a handler
 * is an entry point; every other module under functions/api must be imported by some file in the
 * repository, or it is dead weight pretending to be part of the system.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const API = join(ROOT, 'functions/api');

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(mjs|js)$/.test(name)) out.push(full);
  }
  return out;
}

const isRoute = (source) => /\bonRequest(Get|Post|Put|Patch|Delete|Head|Options|All)?\b/.test(source);

test('every module under functions/api is either a route or imported by something', () => {
  const files = walk(API);
  // Every file in the repository that could import one of them.
  const importers = [];
  const collect = (dir) => {
    for (const name of readdirSync(dir)) {
      if (name === '.git' || name === 'node_modules' || name === 'downloads') continue;
      const full = join(dir, name);
      if (statSync(full).isDirectory()) collect(full);
      else if (/\.(mjs|js|cjs)$/.test(name)) importers.push(full);
    }
  };
  collect(ROOT);
  const bodies = importers.map((f) => ({ f, text: readFileSync(f, 'utf8') }));

  const orphans = [];
  for (const file of files) {
    if (isRoute(readFileSync(file, 'utf8'))) continue;
    const rel = relative(ROOT, file);
    const base = rel.split('/').pop();
    const stem = base.replace(/\.(mjs|js)$/, '');
    const imported = bodies.some(({ f, text }) => {
      if (f === file) return false;
      // A relative import that resolves to this file, by any of the spellings used here.
      return new RegExp(`from\\s+['"][^'"]*${stem.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&')}\\.(mjs|js)['"]`).test(text)
        || new RegExp(`import\\(\\s*['"][^'"]*${stem.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&')}\\.(mjs|js)['"]`).test(text);
    });
    if (!imported) orphans.push(rel);
  }
  assert.deepEqual(orphans, [], `modules nothing imports: ${orphans.join(', ')}`);
});
