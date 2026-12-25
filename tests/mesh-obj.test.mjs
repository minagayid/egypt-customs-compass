import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {readOBJ, LIMITS} from '../atlas-pages/mesh-obj.js';
import {parseStaticOBJ} from '../atlas-pages/anatomy-gallery.js';

const tetra = 'v 0 0 0\nv 1 0 0\nv 0 1 0\nv 0 0 1\nf 1 3 2\nf 1 2 4\nf 2 3 4\nf 1 4 3\n';

/* ---------------------------------------------------------------- the strict policy
 * The gallery refuses a file that is not a clean triangulated surface, by name, and the
 * message is what the page shows, so each refusal is pinned here rather than only "throws". */
test('strict: a clean tetrahedron reads as four points and four triangles', () => {
  const m = readOBJ(tetra, {strict: true});
  assert.equal(m.points.length, 4);
  assert.equal(m.faces.length, 4);
  assert.deepEqual(m.lo, [0, 0, 0]);
  assert.deepEqual(m.hi, [1, 1, 1]);
});

test('strict: every refusal keeps the message the gallery has always shown', () => {
  const cases = [
    ['f 1 3 2', 'f 1 3 5', /Invalid mesh face/],
    ['v 1 0 0', 'v NaN 0 0', /Invalid mesh vertex/],
    ['f 1 3 2', 'f 1 2 3 4', /Expected triangulated mesh/],
    ['f 1 3 2', 'f 1 2 2', /Invalid mesh face/]
  ];
  for (const [from, to, message] of cases) {
    assert.throws(() => readOBJ(tetra.replace(from, to), {strict: true}), message);
  }
});

test('strict: a file with no geometry and a flat file are refused, not drawn', () => {
  assert.throws(() => readOBJ('', {strict: true}), /Missing mesh geometry/);
  const flat = 'v 0 0 0\nv 1 0 0\nv 0 1 0\nv 1 1 0\nf 1 2 3\nf 2 4 3\nf 1 2 4\nf 1 4 3\n';
  assert.throws(() => readOBJ(flat, {strict: true}), /Missing mesh extent/);
});

test('strict: the source and count limits are still enforced', () => {
  assert.throws(() => readOBJ(''.padEnd(LIMITS.source + 1), {strict: true}), /Mesh exceeds viewer limit/);
  const many = Array.from({length: LIMITS.vertices + 1}, (_, i) => `v ${i} 0 0`).join('\n');
  assert.throws(() => readOBJ(many, {strict: true}), /Mesh exceeds viewer limit/);
});

/* --------------------------------------------------------------- the lenient policy
 * ProCAD opens the visitor's own file. A quad, a stray index or a bad vertex line is
 * dropped, not taken as a reason to lose the whole mesh. */
test('lenient: a quad is fanned into two triangles and the mesh still reads', () => {
  const m = readOBJ('v 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\nf 1 2 3 4\n', {strict: false});
  assert.equal(m.points.length, 4);
  assert.deepEqual(m.faces, [[0, 1, 2], [0, 2, 3]]);
});

test('lenient: negative indices count back from the end, as the format says', () => {
  const m = readOBJ('v 0 0 0\nv 1 0 0\nv 0 1 0\nf -3 -2 -1\n', {strict: false});
  assert.deepEqual(m.faces, [[0, 1, 2]]);
});

test('lenient: a bad vertex and a face naming an undeclared vertex are dropped, the rest survives', () => {
  /* The third vertex line is dropped, so the file has three points; the face that names a
   * fourth is then out of range and goes, while the face naming the three that remain stays. */
  const m = readOBJ('v 0 0 0\nv 1 0 0\nv NaN 0 0\nv 0 1 0\nf 1 2 3\nf 1 2 9\n', {strict: false});
  assert.equal(m.points.length, 3);
  assert.deepEqual(m.faces, [[0, 1, 2]]);
});

test('lenient: CRLF files and face tokens with texture and normal fields read the same', () => {
  const m = readOBJ('v 0 0 0\r\nv 1 0 0\r\nv 0 1 0\r\nf 1/1/1 2/2/2 3/3/3\r\n', {strict: false});
  assert.equal(m.points.length, 3);
  assert.deepEqual(m.faces, [[0, 1, 2]]);
});

test('lenient: an empty file is an empty mesh, not a throw', () => {
  const m = readOBJ('', {strict: false});
  assert.deepEqual(m, {points: [], faces: []});
});

/* ------------------------------------------------------------------- one body, two pages */
test('both served pages read OBJ through the shared unit, not through a second copy', () => {
  const gallery = readFileSync(new URL('../atlas-pages/anatomy-gallery.js', import.meta.url), 'utf8');
  const procad = readFileSync(new URL('../atlas-pages/procad.js', import.meta.url), 'utf8');
  assert.match(gallery, /import \{readOBJ\} from '\.\/mesh-obj\.js';/);
  assert.match(gallery, /readOBJ\(raw, \{strict: true\}\)/);
  assert.match(procad, /import \{readOBJ\} from '\.\/mesh-obj\.js';/);
  assert.match(procad, /readOBJ\(text, \{strict: false\}\)/);
  for (const source of [gallery, procad]) {
    assert.doesNotMatch(source, /kind === 'v'/, 'a page still carries its own OBJ vertex scan');
    assert.doesNotMatch(source, /s\.slice\(0, 2\) === 'v '/, 'a page still carries its own OBJ vertex scan');
  }
});

test('the gallery still normalises and emits unit normals through its own code', () => {
  const b = parseStaticOBJ(tetra);
  assert.equal(b.length, 4 * 18);
  for (let i = 0; i < b.length; i += 6) {
    assert.ok(Math.abs(1 - Math.hypot(...b.slice(i + 3, i + 6))) < 1e-6);
  }
});
