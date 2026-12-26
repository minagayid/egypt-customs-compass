// Every module the page imports has to be a file the build publishes.
//
// On cbe22a60 app.js gained `import { namesSymptom } from './symptoms.mjs'` and the build published
// the module at /lib/homz/symptoms.mjs only. The served page asked for /homzdoctor/symptoms.mjs,
// got a 404, and the whole app module failed to load - no banner, no topics, no form behaviour -
// while the tests were green, because a test imports the module by a path that exists in the tree.
// The tests were right about the code and blind to the deployment.
//
// So this reads the page's own imports and checks each one against the directory it is served from.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const pageDir = resolve(here, '../atlas-homz/homzdoctor');

test('every module app.js imports is published beside it', () => {
  const source = readFileSync(join(pageDir, 'app.js'), 'utf8');
  const specifiers = [...source.matchAll(/from\s+'([^']+)'/g)].map((m) => m[1]);
  assert.ok(specifiers.length > 0, 'app.js imports nothing, which cannot be right');
  const missing = [];
  for (const spec of specifiers) {
    if (!spec.startsWith('.')) continue;
    if (!existsSync(resolve(pageDir, spec))) missing.push(spec);
  }
  assert.deepEqual(missing, [], 'the page imports files that are not in its published directory: ' + missing.join(', '));
});

test('every re-export shim in the page directory points at a module that exists', () => {
  const shims = readdirSync(pageDir).filter((name) => name.endsWith('.mjs'));
  const broken = [];
  for (const name of shims) {
    const source = readFileSync(join(pageDir, name), 'utf8');
    for (const m of source.matchAll(/from\s+'(\.[^']+)'/g)) {
      if (!existsSync(resolve(pageDir, m[1]))) broken.push(name + ' -> ' + m[1]);
    }
  }
  assert.deepEqual(broken, [], 'a page module re-exports something that is not there: ' + broken.join(', '));
});
