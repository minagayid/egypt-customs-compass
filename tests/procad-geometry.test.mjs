// The audit's own fixtures, run through the same functions the served inspector runs.
// P-10: a cavity section measured 500 where 300 is right, and two disjoint cubes measured 0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/* procad.js is a module now - it imports the OBJ reader - and this harness evaluates it as a
   plain script so its functions can be called without a browser. Only the import lines are
   removed for that: every function this test calls is unchanged by it. */
/* The page exports nothing, and it should not: atlas-pages is linted as a browser page, where
   `module` does not exist, and adding an export to the page to satisfy a test harness is the
   harness deciding the shape of the thing it tests. The harness appends the export it needs to
   the text it evaluates, so the shipped file stays a page. It also drops the module import for
   the same reason - the functions under test do not touch the OBJ reader. */
const SHIM = '\nif (typeof module === "object" && module.exports) { module.exports = {'
  + ' measureMesh: measureMesh, contourSection: contourSection, integrityOf: integrityOf,'
  + ' triComponents: triComponents }; }\n';
const src = readFileSync(new URL('../atlas-pages/procad.js', import.meta.url), 'utf8')
  .replace(/^import .*$/gm, '') + SHIM;
const mod = { exports: {} };
new Function('module', 'exports', src)(mod, mod.exports);
const { measureMesh, contourSection, integrityOf } = mod.exports;
/* Floating point sums do not land on the integer, and the audit's numbers are integers. */
const near = (got, want, what) => assert.ok(Math.abs(got - want) < 1e-6, `${what}: got ${got}, want ${want}`);

/* A closed cube: `size` units on a side, centred at (cx, cy, cz). `flip` reverses the winding,
   which is what made two separate solids cancel. */
function cube(size, cx = 0, cy = 0, cz = 0, flip = false) {
  const h = size / 2;
  const v = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) v.push([cx + sx * h, cy + sy * h, cz + sz * h]);
  // index = (sx<0?0:4) + (sy<0?0:2) + (sz<0?0:1)
  const idx = (sx, sy, sz) => (sx < 0 ? 0 : 4) + (sy < 0 ? 0 : 2) + (sz < 0 ? 0 : 1);
  const quad = (a, b, c, d) => (flip ? [[a, c, b], [a, d, c]] : [[a, b, c], [a, c, d]]);
  const t = [];
  // +x and -x
  t.push(...quad(idx(1, -1, -1), idx(1, -1, 1), idx(1, 1, 1), idx(1, 1, -1)));
  t.push(...quad(idx(-1, -1, -1), idx(-1, 1, -1), idx(-1, 1, 1), idx(-1, -1, 1)));
  // +y and -y
  t.push(...quad(idx(-1, 1, -1), idx(1, 1, -1), idx(1, 1, 1), idx(-1, 1, 1)));
  t.push(...quad(idx(-1, -1, -1), idx(-1, -1, 1), idx(1, -1, 1), idx(1, -1, -1)));
  // +z and -z
  t.push(...quad(idx(-1, -1, 1), idx(-1, 1, 1), idx(1, 1, 1), idx(1, -1, 1)));
  t.push(...quad(idx(-1, -1, -1), idx(1, -1, -1), idx(1, 1, -1), idx(-1, 1, -1)));
  return { v, t };
}

function merge(...parts) {
  const v = [], t = [];
  for (const p of parts) {
    const base = v.length;
    v.push(...p.v);
    for (const tri of p.t) t.push(tri.map((i) => i + base));
  }
  return { v, t };
}

test('a 20-unit cube measures 8000 volume, 2400 surface and a 400 section', () => {
  const { v, t } = cube(20);
  const m = measureMesh(v, t);
  near(m.vol, 8000, 'volume');
  near(m.area, 2400, 'surface area');
  assert.equal(m.components, 1);
  const s = contourSection(v, t, 0);
  assert.equal(s.count, 1);
  near(s.area, 400, 'section area');
  near(s.perimeter, 80, 'section perimeter');
});

test('a cube with a 10-unit centred cavity measures 7000 and a 300 section, not 500', () => {
  const outer = cube(20);
  const cavity = cube(10, 0, 0, 0, true); // the cavity's shell faces inwards
  const { v, t } = merge(outer, cavity);
  const m = measureMesh(v, t);
  assert.equal(m.components, 2);
  near(m.vol, 7000, 'hollow volume');
  const s = contourSection(v, t, 0);
  assert.equal(s.count, 2, 'the section has an outer loop and a hole');
  near(s.area, 300, 'hollow section area');
});

test('two disjoint cubes measure 16000 whatever way either is wound', () => {
  for (const flipA of [false, true]) {
    for (const flipB of [false, true]) {
      const a = cube(20, -20, 0, 0, flipA);
      const b = cube(20, 20, 0, 0, flipB);
      const { v, t } = merge(a, b);
      const m = measureMesh(v, t);
      assert.equal(m.components, 2);
      near(m.vol, 16000, `disjoint volume, winding A=${flipA} B=${flipB}`);
    }
  }
});

test('an open or non-manifold mesh is refused by name, not measured quietly', () => {
  const { v, t } = cube(20);
  const open = t.slice(0, t.length - 2); // drop one face
  const integ = integrityOf(open);
  assert.equal(integ.valid, false);
  assert.ok(integ.open > 0, 'the hole is counted as an open edge');
  const doubled = t.concat([t[0]]);
  const dup = integrityOf(doubled);
  assert.equal(dup.valid, false);
  assert.ok(dup.duplicate > 0, 'the repeated facet is named');
});

test('a section that cannot be closed is reported unresolved rather than given a number', () => {
  const { v, t } = cube(20);
  const open = t.slice(0, t.length - 2);
  const s = contourSection(v, open, 0);
  assert.equal(s.unresolved, true, 'an unclosed cut must not return an area as if it were whole');
});
