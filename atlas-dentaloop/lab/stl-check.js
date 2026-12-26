/* Structural STL check for Denta Lab.
 *
 * This decides one thing: are these bytes a well-formed STL whose triangles
 * have real, finite, plausible coordinates. It does not decide that a scan is
 * clinically usable, and the page must not say that it does.
 *
 * Units are assumed millimetres, which is the STL convention; the page states
 * that assumption where the file is chosen.
 *
 * Exported as DentaStl for the page and for module.exports for the tests.
 */
(function (root) {
  'use strict';

  /* 50 MB. Intraoral scans a lab actually owns run from about 5 MB to 60 MB, so a
     5 MB cap refused nearly every real scan while the page claimed the file was
     not an STL. The size is checked before a byte is read, so a file over the
     limit is never loaded into memory. */
  var LIMIT = 52428800;     // bytes. Stated on the page, enforced before reading.
  var MAXMM = 500;          // mm. No dental scan is half a metre across.
  var MAX_COORD = 1000000; // Numerical sanity bound, not a size limit.
  var MIN_AREA = 1e-9;      // mm^2. Below this a triangle has no usable area.

  // File structure only. Coincident coordinates are exact; no snapping or
  // judgement about clinical fit or manufacturability is made.
  var EDGE_LIMIT = 100000;
  function makeEdges() {
    var vertices=new Map(), edges=new Map();
    function vertex(p) {
      var key=p.join(','), id=vertices.get(key);
      if (id===undefined) {id=vertices.size; vertices.set(key,id)}
      return id;
    }
    return {
      face: function (tri) {
        var ids=tri.map(vertex);
        for (var i=0;i<3;i++) {
          var a=ids[i],b=ids[(i+1)%3],forward=a<b,key=(forward?a:b)+':'+(forward?b:a);
          var entry=edges.get(key);
          if (!entry) {entry=[0,0]; edges.set(key,entry)}
          entry[0]++;entry[1]+=forward?1:-1;
        }
      },
      report: function () {
        var report={status:'checked_exact_edges',vertex_count:vertices.size,edge_count:edges.size,
          boundary_edges:0,non_manifold_edges:0,same_direction_pairs:0};
        edges.forEach(function (e) {
          if (e[0]===1) report.boundary_edges++;
          else if (e[0]>2) report.non_manifold_edges++;
          else if (e[1]!==0) report.same_direction_pairs++;
        });
        return report;
      }
    };
  }

  function result(ok, code, triangles, box, degenerate, edges) {
    return {ok: ok, code: code, triangles: triangles || 0, box: box || null, degenerate: degenerate || 0,
      topology:ok?(edges?edges.report():{status:'skipped_triangle_budget',max_triangles:EDGE_LIMIT}):null};
  }

  function num(text, bound) {
    if (!/^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?$/.test(text)) return null;
    var v = Number(text);
    if (!isFinite(v)) return null;
    if (v > bound || v < -bound) return null;
    return v;
  }

  function area2(a, b, c) {
    var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    var vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    var cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    return cx * cx + cy * cy + cz * cz;
  }

  function grow(box, a) {
    for (var i = 0; i < 3; i++) {
      if (a[i] < box.min[i]) box.min[i] = a[i];
      if (a[i] > box.max[i]) box.max[i] = a[i];
    }
  }

  function emptyBounds() {
    return {min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity]};
  }

  function dimensions(box) {
    return {
      x: box.max[0] - box.min[0],
      y: box.max[1] - box.min[1],
      z: box.max[2] - box.min[2]
    };
  }

  function boundedResult(code, n, box, bad, edges) {
    var d = dimensions(box);
    if (d.x > MAXMM || d.y > MAXMM || d.z > MAXMM) return result(false, 'dimensions');
    return result(true, code, n, d, bad, edges);
  }

  // Binary STL: 80-byte header, uint32 triangle count, then 50 bytes per triangle.
  function fromBinary(view, bytes) {
    var n = view.getUint32(80, true);
    if (n === 0) return result(false, 'struct');
    if (84 + n * 50 !== bytes) return null;   // not this shape of file; try ASCII
    var box = emptyBounds(), any = false, bad = 0, i, k;
    var edges = n <= EDGE_LIMIT ? makeEdges() : null;
    for (i = 0; i < n; i++) {
      var base = 84 + i * 50 + 12;
      for (var k0 = 0; k0 < 3; k0++) {
        var normal = view.getFloat32(base - 12 + k0 * 4, true);
        if (!isFinite(normal) || Math.abs(normal) > MAX_COORD) return result(false, 'coords');
      }
      var tri = [];
      for (k = 0; k < 3; k++) {
        var o = base + k * 12;
        var a = [view.getFloat32(o, true), view.getFloat32(o + 4, true), view.getFloat32(o + 8, true)];
        for (var m = 0; m < 3; m++) {
          if (!isFinite(a[m]) || a[m] > MAX_COORD || a[m] < -MAX_COORD) return result(false, 'coords');
        }
        tri.push(a);
      }
      if (area2(tri[0], tri[1], tri[2]) > 4 * MIN_AREA * MIN_AREA) {any=true; if(edges)edges.face(tri)} else bad++;
      grow(box, tri[0]); grow(box, tri[1]); grow(box, tri[2]);
    }
    if (!any) return result(false, 'degenerate', 0, null, n);
    return boundedResult('binary', n, box, bad, edges);
  }

  // ASCII STL: solid, then facet blocks of exactly outer loop, three vertices,
  // endloop, endfacet, then endsolid. Anything else is refused.
  function fromAscii(bytes) {
    var s;
    try { s = new TextDecoder('utf-8', {fatal: true}).decode(bytes); } catch (_) { return result(false, 'struct'); }
    if (s.charCodeAt(0) === 0xFEFF) s = s.slice(1);
    var lines = s.split(/\r?\n/), i = 0, n = 0, any = false, bad = 0;
    var box = emptyBounds();
    var edges = makeEdges();
    function next() {
      while (i < lines.length && lines[i].trim() === '') i++;
      return i < lines.length ? lines[i++].trim() : null;
    }
    var line = next();
    if (!line || !/^solid(\s|$)/.test(line)) return result(false, 'struct');
    for (;;) {
      line = next();
      if (line === null) return result(false, 'struct');       // no endsolid
      if (/^endsolid(\s|$)/.test(line)) {
        if (next() !== null) return result(false, 'struct');   // junk after endsolid
        break;
      }
      if (!/^facet\s+normal\s/.test(line)) return result(false, 'struct');
      if(n >= EDGE_LIMIT)edges=null;
      var f = line.replace(/^facet\s+normal\s+/, '').split(/\s+/);
      if (f.length !== 3) return result(false, 'struct');
      for (var q = 0; q < 3; q++) if (num(f[q], MAXMM) === null) return result(false, 'struct');
      if (!/^outer\s+loop$/.test(next() || '')) return result(false, 'struct');
      var tri = [];
      for (var v = 0; v < 3; v++) {
        var vl = next();
        if (!vl || !/^vertex\s/.test(vl)) return result(false, 'struct');
        var parts = vl.replace(/^vertex\s+/, '').split(/\s+/);
        if (parts.length !== 3) return result(false, 'struct');
        var a = [];
        for (var c = 0; c < 3; c++) {
          var val = num(parts[c], MAX_COORD);
          if (val === null) return result(false, 'coords');
          a.push(val);
        }
        tri.push(a);
      }
      if (!/^endloop$/.test(next() || '')) return result(false, 'struct');
      if (!/^endfacet$/.test(next() || '')) return result(false, 'struct');
      if (area2(tri[0], tri[1], tri[2]) > 4 * MIN_AREA * MIN_AREA) {any=true; if(edges)edges.face(tri)} else bad++;
      grow(box, tri[0]); grow(box, tri[1]); grow(box, tri[2]);
      n++;
    }
    if (n === 0) return result(false, 'struct');
    if (!any) return result(false, 'degenerate', 0, null, n);
    return boundedResult('ascii', n, box, bad, edges);
  }

  function validate(buffer, sizeBytes) {
    var bytes = buffer ? buffer.byteLength : 0;
    var size = (sizeBytes == null) ? bytes : sizeBytes;
    if (bytes > LIMIT || size > LIMIT) return result(false, 'size');
    if (!bytes) return result(false, 'struct');
    if (bytes >= 84) {
      var bin = fromBinary(new DataView(buffer), bytes);
      if (bin) return bin;
    }
    return fromAscii(buffer);
  }

  var api = {validate: validate, LIMIT: LIMIT, MAXMM: MAXMM};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.DentaStl = api;
})(typeof window !== 'undefined' ? window : null);
