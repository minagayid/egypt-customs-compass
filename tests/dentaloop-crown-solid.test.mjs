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
  src += '\nglobalThis.__studio = { exampleScan, designFromScan, prepareScan, buildCrown, toSTL };\n';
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
  return { triangles: n, vertices: at.size, boundary, overShared, oneWay, degenerate,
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
