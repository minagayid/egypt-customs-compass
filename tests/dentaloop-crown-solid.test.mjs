/* The crown studio hands a lab a file. This test opens that file the way a lab tool does, from
   the bytes the download button writes, and holds the claims the page makes: a closed solid,
   every edge used twice and in opposite directions, measured in millimetres, and the volume on
   screen equal to the volume in the file. It also holds the refusal: a scan that does not
   design into a closed solid must not produce a file at all. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as THREE from '../atlas-pages/three.module.js';

let cached = null;
function loadStudio() {
  if (cached) return cached;
  globalThis.THREE = THREE;
  globalThis.window = globalThis;
  globalThis.document = { querySelector: () => null, createElement: () => ({ getContext: () => null, style: {} }), addEventListener: () => {}, readyState: 'complete' };
  globalThis.requestAnimationFrame = () => 0;
  globalThis.devicePixelRatio = 1;
  globalThis.location = { pathname: '/', search: '', href: 'http://x/' };
  Object.defineProperty(globalThis, 'navigator', { value: { language: 'en', userAgent: 'node' }, configurable: true });
  globalThis.localStorage = { getItem: () => null, setItem: () => {} };
  globalThis.HTMLCanvasElement = class {};
  let src = fs.readFileSync(new URL('../atlas-dentaloop/assets/anatomy-v1.js', import.meta.url), 'utf8');
  src = src.replace("THREE = await import('/site/three.module.js');", 'THREE = globalThis.THREE;');
  src = src.replace('  else boot();', '');
  src += '\nglobalThis.__studio = { exampleScan, designFromScan, prepareScan, buildCrown, toSTL, solidTopology };\n';
  vm.runInThisContext(src, { filename: 'anatomy-v1.js' });
  cached = globalThis.__studio;
  return cached;
}

/* An independent reader of the exported bytes: nothing here comes from the studio. */
function readStl(buffer) {
  const b = Buffer.from(buffer);
  assert.equal(b.readUInt32LE(80), (b.length - 84) / 50, 'triangle count in the header matches the file length');
  const n = b.readUInt32LE(80), tris = [];
  let off = 84;
  for (let i = 0; i < n; i++) {
    off += 12;
    const v = [];
    for (let k = 0; k < 3; k++) { v.push([b.readFloatLE(off), b.readFloatLE(off + 4), b.readFloatLE(off + 8)]); off += 12; }
    off += 2;
    tris.push(v);
  }
  const key = (p) => p.map((x) => x.toFixed(6)).join(',');
  const at = new Map();
  for (const t of tris) for (const v of t) { const k = key(v); if (!at.has(k)) at.set(k, at.size); }
  const idx = [];
  for (const t of tris) idx.push(...t.map((v) => at.get(key(v))));
  const undirected = new Map(), directed = new Map();
  let degenerate = 0;
  for (let i = 0; i < idx.length; i += 3) {
    const t = [idx[i], idx[i + 1], idx[i + 2]];
    if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) degenerate++;
    for (let k = 0; k < 3; k++) {
      const a = t[k], c = t[(k + 1) % 3];
      const u = a < c ? a + ',' + c : c + ',' + a;
      undirected.set(u, (undirected.get(u) || 0) + 1);
      directed.set(a + '>' + c, (directed.get(a + '>' + c) || 0) + 1);
    }
  }
  let boundary = 0, overShared = 0;
  for (const c of undirected.values()) { if (c === 1) boundary++; else if (c > 2) overShared++; }
  let oneWay = 0;
  for (const k of directed.keys()) { const [a, c] = k.split('>'); if (!directed.has(c + '>' + a)) oneWay++; }
  let volume = 0, min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const [a, b2, c] of tris) {
    volume += (a[0] * (b2[1] * c[2] - b2[2] * c[1]) - a[1] * (b2[0] * c[2] - b2[2] * c[0]) + a[2] * (b2[0] * c[1] - b2[1] * c[0])) / 6;
    for (const v of [a, b2, c]) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], v[k]); max[k] = Math.max(max[k], v[k]); }
  }
  /* Three defects an edge-pairing check cannot see: a reversed duplicate (a fold: same three
     vertices, opposite winding), a vertex where two separate fans meet (two shells joined at a
     point), and a fan that does not close or holds more triangles than a crown's fan ever does. */
  const triples = new Map();
  let reversed = 0;
  for (let i = 0; i < idx.length; i += 3) {
    const t = [idx[i], idx[i + 1], idx[i + 2]];
    const key = [...t].sort((a, b) => a - b).join(':');
    if (triples.has(key) && triples.get(key) !== t.join(':')) reversed++;
    else triples.set(key, t.join(':'));
  }
  const around = new Map();
  for (let i = 0; i < idx.length; i += 3) {
    const t = [idx[i], idx[i + 1], idx[i + 2]];
    for (const v of t) { if (!around.has(v)) around.set(v, []); around.get(v).push(i / 3); }
  }
  let splitVertices = 0, openFans = 0, bigFans = 0, largestFan = 0;
  for (const [v, list] of around) {
    largestFan = Math.max(largestFan, list.length);
    const tri = (n) => [idx[n * 3], idx[n * 3 + 1], idx[n * 3 + 2]];
    const others = (n) => {
      const out = [];
      const t = tri(n);
      for (let k = 0; k < 3; k++) {
        const a = t[k], b = t[(k + 1) % 3];
        if (a === v && b !== v) out.push(b);
        else if (b === v && a !== v) out.push(a);
      }
      return out;
    };
    const edgeTo = new Map();
    for (const n of list) for (const o of others(n)) { const key = v + ':' + o; if (!edgeTo.has(key)) edgeTo.set(key, []); edgeTo.get(key).push(n); }
    const parent = new Map(list.map((n) => [n, n]));
    const find = (n) => { while (parent.get(n) !== n) { parent.set(n, parent.get(parent.get(n))); n = parent.get(n); } return n; };
    for (const l of edgeTo.values()) if (l.length === 2) parent.set(find(l[0]), find(l[1]));
    if (new Set(list.map(find)).size > 1) { splitVertices++; continue; }
    if (list.length > 64) bigFans++;
    for (const n of list) {
      const set = new Set();
      for (const o of others(n)) for (const m of edgeTo.get(v + ':' + o)) if (m !== n) set.add(m);
      if (set.size !== 2) { openFans++; break; }
    }
  }
  return { triangles: n, vertices: at.size, boundary, overShared, oneWay, degenerate,
    reversed, splitVertices, openFans, bigFans, largestFan,
    volume: Math.abs(volume), size: max.map((v, i) => v - min[i]) };
}

test('the crown the download button writes is a closed solid in millimetres', () => {
  const studio = loadStudio();
  const design = studio.designFromScan(studio.exampleScan(), 0.03, 1.2, 'auto');
  const crown = design.crown;
  assert.equal(crown.manifold, true, 'the builder says the exported index is closed');
  assert.equal(crown.boundaryEdges, 0);
  assert.equal(crown.overSharedEdges, 0);
  const mesh = readStl(studio.toSTL(crown.pos, crown.idx));
  assert.ok(mesh.triangles > 1000, `a crown of ${mesh.triangles} triangles is a surface, not a file`);
  // the page tells the reader the mesh is coarse for milling and prints this number, so it moves here
  assert.equal(mesh.triangles, 2304, 'the triangle count the crown note quotes');
  assert.equal(mesh.boundary, 0, 'no open edge: every edge is shared by two triangles');
  assert.equal(mesh.overShared, 0, 'no edge shared by more than two triangles');
  assert.equal(mesh.oneWay, 0, 'winding is consistent: every edge is walked once each way');
  assert.equal(mesh.degenerate, 0, 'no zero-area triangles');
  assert.equal(mesh.reversed, 0, 'no reversed duplicate faces: a fold passes edge pairing and a mill reads it as no thickness');
  assert.equal(mesh.splitVertices, 0, 'no vertex where two shells meet: a solid joined at a point cannot be made');
  assert.equal(mesh.openFans, 0, 'every fan around a vertex closes back on itself');
  assert.equal(mesh.bigFans, 0, `no fan over 64 triangles (largest here is ${mesh.largestFan})`);
  assert.equal(crown.reversedFaces, mesh.reversed, 'the studio counts the same folds the reader finds');
  assert.equal(crown.splitVertices, mesh.splitVertices);
  assert.equal(crown.openFans, mesh.openFans);
  assert.equal(crown.loops.length, 1, 'one margin ring, so one prepared tooth');
  for (const [i, label] of [[0, 'mesio-distal'], [1, 'height'], [2, 'bucco-lingual']])
    assert.ok(mesh.size[i] > 3 && mesh.size[i] < 20, `${label} ${mesh.size[i].toFixed(2)} mm is a tooth-sized extent, not a strip`);
  assert.ok(Math.abs(mesh.volume - crown.crownVolume) < 0.5,
    `the volume on screen (${crown.crownVolume.toFixed(1)}) equals the volume in the file (${mesh.volume.toFixed(1)})`);
});

test('a scan that does not design into a closed solid is refused, not exported', () => {
  const studio = loadStudio();
  // the whole worked-example strip, as if it had been uploaded uncropped: one piece, but not a
  // single prepared tooth, and the offset surfaces fold onto the arch's axis
  const strip = studio.prepareScan(studio.exampleScan());
  const crown = studio.buildCrown({ pos: strip.pos, idx: strip.idx }, 0.03, 1.2, 'molar', null, strip.pos);
  assert.equal(crown.manifold, false, 'the builder reports the fold rather than calling it closed');
  assert.ok(crown.boundaryEdges + crown.overSharedEdges > 0);
});

test('thin and thick walls both close', () => {
  const studio = loadStudio();
  for (const [gap, wall] of [[0.005, 0.3], [0.08, 2.5], [0.03, 0.4]]) {
    const crown = studio.designFromScan(studio.exampleScan(), gap, wall, 'auto').crown;
    assert.equal(crown.manifold, true, `gap ${gap} mm, wall ${wall} mm`);
    const mesh = readStl(studio.toSTL(crown.pos, crown.idx));
    assert.equal(mesh.boundary, 0);
    assert.equal(mesh.overShared, 0);
    assert.ok(Math.abs(mesh.volume - crown.crownVolume) < 0.5);
  }
});

test('the Arabic studio prints Latin digits, like every other page on the site', () => {
  const src = fs.readFileSync(new URL('../atlas-dentaloop/assets/anatomy-v1.js', import.meta.url), 'utf8');
  assert.match(src, /const arDigits = \(\) => false;/, 'the crown studio must not switch to Arabic-Indic numerals');
  const lab = fs.readFileSync(new URL('../atlas-dentaloop/lab/numbering.js', import.meta.url), 'utf8');
  assert.match(lab, /const arDigits = \(\) => false;/, 'the Denta Lab tool prints Latin digits too');
});

test('each of the three new checks fires on the defect it is for', () => {
  const studio = loadStudio();
  const topo = studio.solidTopology;
  /* A reversed duplicate: the fold a mill reads as a wall of no thickness. Every edge still has
     two uses, so the edge checks stay quiet; the fold check must not. */
  const tri = (p) => [p[0], p[1], p[2]];
  const square = {
    pos: new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]),
    idx: new Uint32Array([...tri([0, 1, 2]), ...tri([0, 2, 3])])
  };
  const folded = { pos: square.pos, idx: new Uint32Array([...square.idx, 0, 2, 1]) };
  assert.ok(topo(folded.pos, folded.idx).reversed >= 1, 'a reversed duplicate is counted');
  assert.equal(topo(square.pos, square.idx).reversed, 0, 'an honest pair of triangles is not');

  /* Two tetrahedra meeting at one vertex: edge pairing is perfect, the solid is joined at a point. */
  const v = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0, 0], [0, -1, 0], [0, 0, -1]];
  const pos = new Float32Array(v.flat());
  const a = [0, 1, 2, 3], b = [0, 4, 5, 6];
  const faces = (t) => [[t[0], t[2], t[1]], [t[0], t[1], t[3]], [t[0], t[3], t[2]], [t[1], t[2], t[3]]];
  const idx = new Uint32Array([...faces(a).flat(), ...faces(b).flat()]);
  const shells = topo(pos, idx);
  assert.equal(shells.boundary, 0, 'both tetrahedra are closed, so no open edge');
  assert.equal(shells.splitVertices, 1, 'the shared vertex joins two fans, and that is counted');

  /* An open fan: two triangles hanging off one vertex with no ring between them. */
  const strip = { pos: new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 2, 1, 0]), idx: new Uint32Array([0, 1, 2, 1, 3, 2]) };
  const open = topo(strip.pos, strip.idx);
  assert.ok(open.openFans >= 1, 'a fan that does not close is counted');
});
