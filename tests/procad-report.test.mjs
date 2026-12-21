// The report is only worth having if its numbers are the mesh's numbers and its
// words are true of the mesh it describes. These tests pin both: exact values on
// a shape whose answer is known by hand, and the honesty rules that make the file
// safe to hand to a clinician.
import test from 'node:test';
import assert from 'node:assert/strict';
import { measureSurface, buildReport, reportHtml, reportJson, STRINGS } from '../atlas-homz/procad/report.mjs';

/* A box on the model's own lattice, as the surface builder would emit it: faces
   made of triangles, vertices shared by position but not by index. */
function box([x0, x1], [y0, y1], [z0, z1]) {
  const corner = [
    [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
    [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1],
  ];
  const quads = [
    [0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4],
    [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7],
  ];
  const points = [];
  const indices = [];
  for (const [a, b, c, d] of quads) {
    for (const i of [a, b, c, a, c, d]) {
      points.push(...corner[i]);
      indices.push(points.length / 3 - 1);
    }
  }
  return { points: Float32Array.from(points), indices: Uint32Array.from(indices), occupied: 0 };
}

test('a box measures as a box', () => {
  const g = measureSurface(box([-0.5, 0.5], [-0.25, 0.25], [-0.125, 0.125]));
  assert.equal(g.triangles, 12);
  assert.deepEqual(g.extents.map((v) => +v.toFixed(6)), [1, 0.5, 0.25]);
  assert.equal(+g.area.toFixed(6), 2 * (1 * 0.5 + 0.5 * 0.25 + 1 * 0.25));
  assert.equal(+g.volume.toFixed(6), 1 * 0.5 * 0.25);
  assert.equal(g.closed, true);
  assert.equal(g.non_manifold_edges, 0);
  assert.equal(g.longest_axis, 'X');
  assert.equal(g.shortest_axis, 'Z');
  assert.equal(g.voxels_across_longest, 32);
});

test('a surface on the edge of the model box is reported as clipped', () => {
  const inside = measureSurface(box([-0.25, 0.25], [-0.125, 0.125], [-0.0625, 0.0625]));
  assert.equal(inside.touches_volume_boundary, false);
  const clipped = measureSurface(box([-0.5, 0.25], [-0.125, 0.125], [-0.0625, 0.0625]));
  assert.equal(clipped.touches_volume_boundary, true);
});

test('a surface with no triangles is refused rather than described', () => {
  assert.throws(() => measureSurface({ points: new Float32Array(0), indices: new Uint32Array(0), occupied: 0 }), /no triangles/i);
  assert.throws(() => measureSurface(null), /no surface/i);
});

test('an open surface is reported open, not silently measured', () => {
  const open = box([-0.25, 0.25], [-0.125, 0.125], [-0.0625, 0.0625]);
  open.indices = open.indices.slice(0, 18);
  const g = measureSurface(open);
  assert.equal(g.closed, false);
  assert.ok(g.non_manifold_edges > 0);
});

test('the report says what the geometry is and what it is not', () => {
  const g = measureSurface(box([-0.25, 0.25], [-0.125, 0.125], [-0.0625, 0.0625]));
  const r = buildReport({
    geometry: g,
    views: [
      { slot: 'A', name: 'a.png', width: 581, height: 800, angle_deg: -10, sha256: 'a'.repeat(64) },
      { slot: 'C', name: 'c.png', width: 581, height: 800, angle_deg: 10, sha256: 'c'.repeat(64) },
    ],
    input_source: 'bundled_acta_direct',
    weights_sha256: 'w'.repeat(64),
    metadata_sha256: 'm'.repeat(64),
    run_id: 1,
    at: '2026-12-22T01:00:00.000Z',
  });
  assert.equal(r.geometry.extents.length, 3);
  assert.equal(r.geometry.units, 'grid units; 1 voxel = 1/32 grid unit');
  assert.equal(r.subject.identified_by_page, false);
  assert.equal(r.subject.tooth_recorded, null);
  assert.equal(r.subject.tooth_source, 'not recorded');
  assert.equal(r.limits.length, 6);
  assert.equal(r.next_steps.length, 5);
  const text = JSON.stringify(r).toLowerCase();
  assert.ok(text.includes('no physical scale'));
  assert.ok(text.includes('nothing about this patient'));
  assert.ok(text.includes('cc by-nc-sa 4.0'));
  assert.equal(r.generated_at, '2026-12-22T01:00:00.000Z');
  assert.equal(r.page, 'https://atlasworkbench.pages.dev/procad/scan/');
  const localized = buildReport({ geometry: g, views: [], at: '2026-12-22T01:00:00.000Z', page: 'https://atlasworkbench.pages.dev/ar/procad/scan/' });
  assert.equal(localized.page, 'https://atlasworkbench.pages.dev/ar/procad/scan/');
});

test('the downloadable report is self-contained and escapes what it prints', () => {
  const g = measureSurface(box([-0.25, 0.25], [-0.125, 0.125], [-0.0625, 0.0625]));
  const r = buildReport({ geometry: g, views: [], tooth: '<img src=x onerror=alert(1)>', at: '2026-12-22T01:00:00.000Z' });
  const html = reportHtml(r, { lang: 'en' });
  assert.ok(html.startsWith('<!doctype html>'));
  assert.ok(html.includes('Not a measurement. Not a scan. Not for clinical use.'));
  assert.ok(!html.includes('<img src=x'));
  assert.ok(html.includes('&lt;img src=x'));
  assert.ok(!/<script/i.test(html));
  assert.ok(!/(src|href)="https?:/.test(html), 'no external asset is required to read it');
  assert.ok(reportHtml(r, { lang: 'ar' }).includes('dir="rtl"'));
  assert.ok(STRINGS.ar.banner.includes('سريريًا'));
});

test('the report data is valid JSON that round-trips', () => {
  const g = measureSurface(box([-0.25, 0.25], [-0.125, 0.125], [-0.0625, 0.0625]));
  const r = buildReport({ geometry: g, views: [], at: '2026-12-22T01:00:00.000Z' });
  const back = JSON.parse(reportJson(r));
  assert.equal(back.report_version, r.report_version);
  assert.equal(back.geometry.triangles, r.geometry.triangles);
});

test('the resolution claim is arithmetic, not a slogan', () => {
  const g = measureSurface(box([-0.25, 0.25], [-0.125, 0.125], [-0.0625, 0.0625]));
  const r = buildReport({ geometry: g, views: [], at: '2026-12-22T01:00:00.000Z' });
  assert.equal(Math.round(r.geometry.voxels_across_longest), 16);
  assert.equal(+r.geometry.voxel_mm_at_10mm.toFixed(4), +(10 / 16).toFixed(4));
  assert.ok(r.next_steps[3].text.includes('1/16'));
});
