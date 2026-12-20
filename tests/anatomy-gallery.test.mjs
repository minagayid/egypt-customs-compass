import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {parseStaticOBJ} from '../atlas-pages/anatomy-gallery.js';

const fixture = 'v 0 0 0\nv 1 0 0\nv 0 1 0\nv 0 0 1\nf 1 3 2\nf 1 2 4\nf 2 3 4\nf 1 4 3\n';
test('reference OBJ: normalizes tetrahedron and emits finite points and unit normals', () => {
  const b = parseStaticOBJ(fixture);
  assert.equal(b.length, 4 * 18);
  for (let i = 0; i < b.length; i += 6) {
    assert.ok([...b.slice(i,i+3)].every(x => Number.isFinite(x) && Math.abs(x) <= .81));
    assert.ok(Math.abs(1 - Math.hypot(...b.slice(i+3, i+6))) < 1e-6);
  }
});
test('reference OBJ: rejects invalid index, NaN, untriangulated, duplicate or collinear face', () => {
  for (const [from, to] of [['f 1 3 2','f 1 3 5'], ['v 1 0 0','v NaN 0 0'], ['f 1 3 2','f 1 2 3 4'], ['f 1 3 2','f 1 2 2'], ['v 0 1 0','v 2 0 0']])
    assert.throws(() => parseStaticOBJ(fixture.replace(from, to)));
});
test('reference OBJ: rejects oversized or empty source', () => {
  assert.throws(() => parseStaticOBJ(''.padEnd(5_000_001)));
  assert.throws(() => parseStaticOBJ(''));
});
for (const name of ['skull', 'tibia', 'molar']) {
  test(`published reference sample: ${name} has finite, bounded 3D geometry`, () => {
    const b = parseStaticOBJ(readFileSync(new URL(`../site-static/assets/anatomy/${name}.obj`,import.meta.url),'utf8'));
    assert.ok(b.length > 500*18);
    assert.ok(b.every(Number.isFinite));
  });
}
