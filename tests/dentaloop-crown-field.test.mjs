/* The crown built as a signed distance field and cut out of it at the margin ring.
   This test holds the three numbers that make the file mean something - enclosed volume against
   the material the field holds, facet density against the surface it measured, and every edge
   walked once each way - plus the topology and the thin-facet budget. It runs the builder on the
   real prepared-tooth scan from the study the page cites, not on a synthetic sphere.
   The input is specimen G1-R-1-A-36: He et al. 2026, figshare 34067511, CC BY 4.0. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as THREE from '../atlas-pages/three.module.js';

const MODULE = new URL('../atlas-dentaloop/assets/crown-studio.js', import.meta.url);
const SCAN = new URL('../atlas-dentaloop/assets/prepared-36-G1-R-1-A-36.stl', import.meta.url);
const GAP = 0.04, WALL = 1.2, H = 0.2;

/* These hold the numbers measured on 22 December 2026. If a change moves the volume off the
   material the field holds, breaks the directed-edge walk, or puts the thin-facet count back over
   the budget, the file is not the same file and the page must not say it is. */
const FIELD_MATERIAL_MM3 = 403;   // material the field holds at this grid, mm3
const VOLUME_TOLERANCE = 0.03;    // the surface may differ from the voxels by 3%
const THIN_FACET_BUDGET = 2500;   // facets under 1e-4 mm2, the cleanup gets to 2,175
const MARGIN_MM = 37.34;          // ring perimeter measured on the scan
const DENSITY_MIN = 0.003, DENSITY_MAX = 0.008; // mm2 per triangle at a 0.2 mm grid

function loadStudio() {
  if (!fs.existsSync(MODULE)) return null;
  globalThis.window = globalThis;
  globalThis.document = { querySelector: () => null, createElement: () => ({ getContext: () => null, style: {} }), addEventListener: () => {}, readyState: 'complete' };
  globalThis.requestAnimationFrame = () => 0;
  globalThis.devicePixelRatio = 1;
  globalThis.location = { pathname: '/', search: '', href: 'http://x/' };
  Object.defineProperty(globalThis, 'navigator', { value: { language: 'en', userAgent: 'node' }, configurable: true });
  globalThis.localStorage = { getItem: () => null, setItem: () => {} };
  globalThis.HTMLCanvasElement = class {};
  globalThis.THREE = THREE;
  vm.runInThisContext(fs.readFileSync(MODULE, 'utf8'), { filename: 'crown-studio.js' });
  return globalThis.AtlasCrownStudio;
}

/* An independent reader of the exported bytes: nothing here comes from the builder. */
function readStl(buffer) {
  const b = Buffer.from(buffer);
  assert.equal(b.readUInt32LE(80), (b.length - 84) / 50, 'triangle count in the header matches the file length');
  const n = b.readUInt32LE(80);
  const verts = new Map(), P = [], idx = new Uint32Array(n * 3);
  let off = 84;
  const key = (x, y, z) => `${Math.round(x * 1e5)},${Math.round(y * 1e5)},${Math.round(z * 1e5)}`;
  for (let i = 0; i < n; i++) {
    off += 12;
    for (let k = 0; k < 3; k++) {
      const x = b.readFloatLE(off), y = b.readFloatLE(off + 4), z = b.readFloatLE(off + 8);
      off += 12;
      const kk = key(x, y, z);
      let v = verts.get(kk);
      if (v === undefined) { v = P.length / 3; verts.set(kk, v); P.push(x, y, z); }
      idx[i * 3 + k] = v;
    }
    off += 2;
  }
  let volume = 0, area = 0, thin = 0;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  const undirected = new Map(), directed = new Map();
  for (let i = 0; i < n; i++) {
    const a = idx[i * 3] * 3, b2 = idx[i * 3 + 1] * 3, c = idx[i * 3 + 2] * 3;
    const ux = P[b2] - P[a], uy = P[b2 + 1] - P[a + 1], uz = P[b2 + 2] - P[a + 2];
    const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const A = 0.5 * Math.hypot(nx, ny, nz);
    area += A;
    if (A < 1e-4) thin++;
    volume += (P[a] * (P[b2 + 1] * P[c + 2] - P[b2 + 2] * P[c + 1])
      - P[a + 1] * (P[b2] * P[c + 2] - P[b2 + 2] * P[c])
      + P[a + 2] * (P[b2] * P[c + 1] - P[b2 + 1] * P[c])) / 6;
    for (const v of [a, b2, c]) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], P[v + k]); max[k] = Math.max(max[k], P[v + k]); }
    for (let k = 0; k < 3; k++) {
      const u = idx[i * 3 + k], w = idx[i * 3 + (k + 1) % 3];
      const kk = u < w ? u + ',' + w : w + ',' + u;
      undirected.set(kk, (undirected.get(kk) || 0) + 1);
      directed.set(u + '>' + w, (directed.get(u + '>' + w) || 0) + 1);
    }
  }
  let boundary = 0, overShared = 0;
  for (const c of undirected.values()) { if (c === 1) boundary++; else if (c > 2) overShared++; }
  let oneWay = 0;
  for (const k of directed.keys()) { const [a, b2] = k.split('>'); if (!directed.has(b2 + '>' + a)) oneWay++; }
  return { triangles: n, vertices: verts.size, volume: Math.abs(volume), area, thin, boundary, overShared, oneWay, size: max.map((v, i) => v - min[i]) };
}

const studio = loadStudio();
const ready = studio && fs.existsSync(SCAN) ? null : 'crown-studio.js or the prepared-tooth scan is not in the tree yet';

test('the distance-field crown is a closed solid whose volume matches the material the field holds', { skip: ready || false }, () => {
  // Ten tiny faces collapse if rounded to float32 before checking the ASCII scan.
  // Keep the same input, field builder, grid and geometry acceptance criteria.
  const scan = studio.parseSTL(fs.readFileSync(SCAN), true);
  assert.equal(scan.pos.BYTES_PER_ELEMENT, 8);
  assert.equal(scan.idx.length / 3, 15058);
  const design = studio.designFromField(scan, { gap: GAP, wall: WALL, h: H });
  const crown = design.crown;
  assert.equal(crown.manifold, true, 'the builder says the exported index is closed');
  const mesh = readStl(studio.toSTL(crown.pos, crown.idx));

  // 1. the volume the file encloses against the material the field holds
  assert.ok(Math.abs(mesh.volume - crown.fieldMaterial) / crown.fieldMaterial < VOLUME_TOLERANCE,
    `enclosed volume ${mesh.volume.toFixed(1)} mm3 against ${crown.fieldMaterial.toFixed(1)} mm3 of material in the field`);
  assert.ok(Math.abs(mesh.volume - FIELD_MATERIAL_MM3) / FIELD_MATERIAL_MM3 < 0.05,
    `the field's material has moved off ${FIELD_MATERIAL_MM3} mm3: ${mesh.volume.toFixed(1)} mm3 enclosed`);

  // 2. facet density against the surface the file actually has
  const density = mesh.area / mesh.triangles;
  assert.ok(density > DENSITY_MIN && density < DENSITY_MAX,
    `${density.toFixed(4)} mm2 per triangle at a ${H} mm grid, outside ${DENSITY_MIN} to ${DENSITY_MAX}`);

  // 3. every edge walked once each way
  assert.equal(mesh.oneWay, 0, 'winding is consistent: every edge is walked once each way');
  assert.equal(mesh.boundary, 0, 'no open edge: every edge is shared by two triangles');
  assert.equal(mesh.overShared, 0, 'no edge shared by more than two triangles');

  // the thin-facet budget: a shape the page can carry, not a repaired file
  assert.ok(mesh.thin <= THIN_FACET_BUDGET, `${mesh.thin} facets thinner than 1e-4 mm2, budget ${THIN_FACET_BUDGET}`);

  // the margin is the scan's own ring, measured, not assumed
  assert.ok(Math.abs(crown.margin - MARGIN_MM) < 0.5, `margin perimeter ${crown.margin.toFixed(2)} mm against ${MARGIN_MM} mm`);
  assert.equal(crown.loops, 1, 'one margin ring');

  // a tooth-sized solid, in millimetres
  for (const [i, label] of [[0, 'mesio-distal'], [1, 'height'], [2, 'bucco-lingual']])
    assert.ok(mesh.size[i] > 4 && mesh.size[i] < 20, `${label} ${mesh.size[i].toFixed(2)} mm is a crown-sized extent`);
});

test('the field crown refuses a scan it cannot close, rather than handing over a sliver', { skip: ready || false }, () => {
  // the whole three-tooth strip is a closed solid with no margin ring: it must not design
  const strip = fs.readFileSync(new URL('../atlas-dentaloop/assets/prepared-36-G1-R-1-A.stl', import.meta.url));
  const design = studio.designFromField(studio.parseSTL(strip), { gap: GAP, wall: WALL, h: H });
  assert.equal(design.refused, true, 'a scan with no margin ring is refused, not designed on');
  assert.ok(design.reason, 'the refusal says why');
});
