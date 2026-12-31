'use strict';

/* ---- geometry core --------------------------------------------------------
   Pure functions over (vertices, triangles), outside the page's IIFE so the
   tests can import them and drive exactly the code the served inspector runs.

   Two of them were wrong in a way that returned a confident number:
   - volume summed the signed volumes of every facet and took the absolute
     value once, so two separate solids wound opposite ways cancelled to 0;
   - section area added the absolute area of every loop, so a cavity inside a
     section added to the section instead of subtracting from it.
   Both are fixed here, and where the shape cannot be resolved the caller is
   told rather than given a number. */

function gSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function gCross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function gDot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function gLen(a) { return Math.sqrt(gDot(a, a)); }

/* Which facets belong to the same solid: two facets are connected when they share a vertex. */
function triComponents(tr) {
  var parent = {};
  function find(x) { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; }
  function union(a, b) { var ra = find(a), rb = find(b); if (ra !== rb) parent[rb] = ra; }
  tr.forEach(function (t) {
    t.forEach(function (v) { if (!(v in parent)) parent[v] = v; });
    union(t[0], t[1]); union(t[1], t[2]);
  });
  var groups = {};
  tr.forEach(function (t, i) { var r = find(t[0]); (groups[r] || (groups[r] = [])).push(i); });
  return Object.keys(groups).map(function (k) { return groups[k]; });
}

function signedVolumeOf(v, tr, idx) {
  if (!idx.length) return 0;
  // Translate to a point on the shell before forming triple products.
  var vol = 0, origin = v[tr[idx[0]][0]];
  idx.forEach(function (i) {
    var t = tr[i], A = v[t[0]], B = v[t[1]], C = v[t[2]];
    vol += gDot(gSub(A, origin), gCross(gSub(B, origin), gSub(C, origin))) / 6;
  });
  return vol;
}

/* Is the point inside this set of facets? One ray, counted by crossings.
   The direction is deliberately not an axis: an axis-aligned ray leaves a box's centre straight
   at the diagonal shared by two facets, counts that edge twice, and calls the centre outside. */
var INSIDE_RAY = [1, 0.4142135623730951, 0.7320508075688772];
function pointInsideFacets(v, tr, idx, p) {
  var hits = 0;
  idx.forEach(function (i) {
    var t = tr[i], A = v[t[0]], B = v[t[1]], C = v[t[2]];
    var e1 = gSub(B, A), e2 = gSub(C, A);
    var h = gCross(INSIDE_RAY, e2), a = gDot(e1, h);
    if (Math.abs(a) < 1e-12) return;
    var f = 1 / a, s = gSub(p, A);
    var u = f * gDot(s, h); if (u < 0 || u > 1) return;
    var q = gCross(s, e1), w = f * gDot(INSIDE_RAY, q); if (w < 0 || u + w > 1) return;
    var dist = f * gDot(e2, q); if (dist > 1e-9) hits++;
  });
  return (hits % 2) === 1;
}

function measureMesh(v, tr) {
  var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, minZ = 1e9, maxZ = -1e9;
  v.forEach(function (p) {
    minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]);
    minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]);
    minZ = Math.min(minZ, p[2]); maxZ = Math.max(maxZ, p[2]);
  });
  var area = 0;
  tr.forEach(function (t) {
    var A = v[t[0]], B = v[t[1]], C = v[t[2]];
    area += 0.5 * gLen(gCross(gSub(B, A), gSub(C, A)));
  });
  var comps = triComponents(tr);
  var vols = comps.map(function (idx) { return signedVolumeOf(v, tr, idx); });
  /* A point in each solid, to decide which solids sit inside which others. */
  var reps = comps.map(function (idx) {
    var seen = {}, sum = [0, 0, 0], n = 0;
    idx.forEach(function (i) {
      tr[i].forEach(function (vi) {
        if (seen[vi]) return; seen[vi] = 1; sum[0] += v[vi][0]; sum[1] += v[vi][1]; sum[2] += v[vi][2]; n++;
      });
    });
    return [sum[0] / n, sum[1] / n, sum[2] / n];
  });
  /* Nesting parity: a solid inside an odd number of others is a cavity and subtracts. This is
     what keeps a hollow phantom at 7000 while two separate cubes stay at 16000 whatever way
     either one is wound. */
  var vol = 0;
  comps.forEach(function (idx, i) {
    /* Only a larger solid can contain this one. Without that rule two solids each report the
       other as containing it - a cavity's centre is inside its shell, and the shell's centre is
       inside the cavity - and both flip sign together. */
    var inside = 0;
    comps.forEach(function (other, j) {
      if (i === j) return;
      if (Math.abs(vols[j]) <= Math.abs(vols[i]) + 1e-9) return;
      if (pointInsideFacets(v, tr, other, reps[i])) inside++;
    });
    vol += (inside % 2 === 0 ? 1 : -1) * Math.abs(vols[i]);
  });
  return {
    minX: minX, maxX: maxX, minY: minY, maxY: maxY, minZ: minZ, maxZ: maxZ,
    area: area, vol: Math.abs(vol), components: comps.length,
    volPerComponent: vols.map(Math.abs),
  };
}

/* Area of a closed planar loop, unsigned. */
function loopArea(lp) {
  var a2 = 0;
  for (var k = 0; k < lp.length; k++) {
    var p = lp[k], q = lp[(k + 1) % lp.length];
    a2 += (p[0]-lp[0][0]) * (q[2]-lp[0][2]) - (q[0]-lp[0][0]) * (p[2]-lp[0][2]);
  }
  return Math.abs(a2) / 2;
}

/* Point in a loop, in the x/z plane. */
function pointInLoop(p, lp) {
  var inside = false;
  for (var i = 0, j = lp.length - 1; i < lp.length; j = i++) {
    var a = lp[i], b = lp[j];
    if ((a[2] > p[2]) !== (b[2] > p[2]) && p[0] < (b[0] - a[0]) * (p[2] - a[2]) / (b[2] - a[2]) + a[0]) inside = !inside;
  }
  return inside;
}

/* The cut of a mesh by a horizontal plane: the loops it makes, and their area with holes
   subtracted. A loop inside an odd number of other loops is a hole. */
function contourSection(v, tr, planeY) {
  var segs = [], EPS = 1e-9;
  function cut(A, B) {
    var da = A[1] - planeY, db = B[1] - planeY;
    if (Math.abs(da) < EPS || Math.abs(db) < EPS) return null;
    if ((da > 0) === (db > 0)) return null;
    var s = da / (da - db);
    return [A[0] + (B[0] - A[0]) * s, planeY, A[2] + (B[2] - A[2]) * s];
  }
  tr.forEach(function (t) {
    var A = v[t[0]], B = v[t[1]], C = v[t[2]];
    var pts = [];
    [cut(A, B), cut(B, C), cut(C, A)].forEach(function (p) { if (p) pts.push(p); });
    if (pts.length === 2) segs.push(pts);
  });
  if (!segs.length) return { loops: [], area: 0, perimeter: 0, count: 0, width: 0, depth: 0, unresolved: false };
  var used = new Array(segs.length).fill(false), loops = [], tol = 1e-6, unclosed = false;
  function near(p, q) { return Math.abs(p[0] - q[0]) < tol && Math.abs(p[2] - q[2]) < tol; }
  for (var s0 = 0; s0 < segs.length; s0++) {
    if (used[s0]) continue;
    used[s0] = true;
    var loop = [segs[s0][0], segs[s0][1]];
    var guard = 0;
    while (guard++ < segs.length + 2) {
      var end = loop[loop.length - 1];
      if (near(end, loop[0]) && loop.length > 2) break;
      var found = -1;
      for (var s1 = 0; s1 < segs.length; s1++) {
        if (used[s1]) continue;
        if (near(segs[s1][0], end)) { found = s1; loop.push(segs[s1][1]); break; }
        if (near(segs[s1][1], end)) { found = s1; loop.push(segs[s1][0]); break; }
      }
      if (found < 0) break;
      used[found] = true;
    }
    if (loop.length > 2) {
      /* A loop that never came back to its first point is not a closed contour: the area under it
         would be a smaller number than the truth, so it is reported unresolved below. */
      if (!near(loop[loop.length - 1], loop[0])) unclosed = true;
      loops.push(loop);
    }
  }
  var minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9, perimeter = 0;
  loops.forEach(function (lp) {
    lp.forEach(function (pt) {
      minX = Math.min(minX, pt[0]); maxX = Math.max(maxX, pt[0]);
      minZ = Math.min(minZ, pt[2]); maxZ = Math.max(maxZ, pt[2]);
    });
    for (var k = 0; k < lp.length; k++) {
      var p = lp[k], q = lp[(k + 1) % lp.length];
      perimeter += Math.sqrt(Math.pow(q[0] - p[0], 2) + Math.pow(q[2] - p[2], 2));
    }
  });
  /* A segment that could not be joined into a loop means the cut did not close: the area of the
     part that did close would be a smaller number than the truth, so it is reported unresolved
     rather than returned. */
  var usedCount = used.filter(Boolean).length;
  var unresolved = usedCount !== segs.length || unclosed;
  var areas = loops.map(loopArea);
  var depth = loops.map(function (lp, i) {
    var probe = lp[0], inside = 0;
    loops.forEach(function (other, j) { if (i !== j && pointInLoop(probe, other)) inside++; });
    return inside;
  });
  var area = 0;
  loops.forEach(function (lp, i) { area += (depth[i] % 2 === 0 ? 1 : -1) * areas[i]; });
  return {
    loops: loops, area: Math.abs(area), perimeter: perimeter, count: loops.length,
    width: loops.length ? maxX - minX : 0, depth: loops.length ? maxZ - minZ : 0,
    unresolved: unresolved,
  };
}

function integrityOf(tr) {
  var CHECK_LIMIT = 2000000;
  if (tr.length > CHECK_LIMIT) {
    return { open: 0, edges: 0, nonManifold: 0, inconsistent: 0, duplicate: 0, valid: false, checked: false };
  }
  var edges = {}, faces = {}, open = 0, nonManifold = 0, inconsistent = 0, duplicate = 0;
  tr.forEach(function (t2) {
    var fk = [t2[0], t2[1], t2[2]].slice().sort(function (a, b) { return a - b; }).join(':');
    if (faces[fk]) duplicate++; else faces[fk] = 1;
    [[t2[0], t2[1]], [t2[1], t2[2]], [t2[2], t2[0]]].forEach(function (e) {
      var lo = Math.min(e[0], e[1]), hi = Math.max(e[0], e[1]);
      var k = lo + ':' + hi;
      var rec = edges[k] || (edges[k] = { n: 0, fwd: 0 });
      rec.n++;
      if (e[0] === lo) rec.fwd++;
    });
  });
  Object.keys(edges).forEach(function (k) {
    var r = edges[k];
    if (r.n === 1) open++;
    else if (r.n > 2) nonManifold++;
    else if (r.fwd !== 1) inconsistent++;
  });
  return {
    open: open, edges: Object.keys(edges).length, nonManifold: nonManifold,
    inconsistent: inconsistent, duplicate: duplicate, checked: true,
    valid: open === 0 && nonManifold === 0 && inconsistent === 0 && duplicate === 0,
  };
}
/* ProCAD: a crown mesh you can rotate, measure, slice and take measurements
   out of. Everything is computed in the page from the triangles themselves;
   STL has no unit metadata; this inspector treats file units as millimetres. */
import {readOBJ} from './mesh-obj.js';
import {LIMITS as MESH_LIMITS} from './mesh-obj.js';

(function () {
  /* In node there is no page: the geometry above is the part the tests drive. */
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  var t = window.atlasI18n() || {};
  function L(k, d) { return (t[k] == null || t[k] === '') ? d : t[k]; }
  /* Spanish writes 62,8 and 2.944; English writes 62.8 and 2,944. */
  var LOC = { es: 'es-ES', de: 'de-DE', fr: 'fr-FR', ru: 'ru-RU', hi: 'hi-IN', 'zh-hans': 'zh-Hans-CN' }[document.documentElement.lang] || 'en-US';
  function n1(v) { return Number(v).toLocaleString(LOC, { minimumFractionDigits: 1, maximumFractionDigits: 1 }); }
  function n0(v) { return Math.round(Number(v)).toLocaleString(LOC); }
  /* A whole number is right for a mesh measured in millimetres and wrong for one measured in
     normalized coordinates: rounding 0.1 to 0 prints "Mesh volume 0" beside a download that says
     0.1, which is the page calling its own arithmetic a lie. So the panel shows a decimal while
     the number is small enough for one to matter, and a whole number once it is not - the same
     rule for every number on the card, whichever scale the file arrived at. */
  function nSmart(v) { return Math.abs(Number(v)) >= 10 ? n0(v) : n1(v); }
  /* A small file is still a measurement. A closed cube with 0.3-unit extents has a volume of
     0.027, and one decimal turns that into "0.0" - the tool answering a real file with zero,
     which reads as "your file is empty" and is worse than printing no number at all. Below one
     unit a measurement keeps three significant figures instead of one decimal, so 0.027 prints
     as 0.027 and 0.54 as 0.54. A true zero still prints as zero. */
  function nMeasure(v) {
    var n = Number(v);
    if (!isFinite(n)) return '\u2013';
    if (n === 0) return n0(0);
    if (Math.abs(n) >= 1) return nSmart(n);
    // Six fixed decimal places can turn a positive submicro value into zero.
    // Scientific notation keeps the actual sign and three significant figures.
    return n.toLocaleString(LOC, { maximumSignificantDigits: 3, notation: Math.abs(n)<1e-6 ? 'scientific' : 'standard' });
  }
  function nLength(v) {
    var n=Number(v);
    // Preserve one decimal for ordinary lengths, but never round a small nonzero length to zero.
    return !isFinite(n) || (n!==0 && Math.abs(n)<1) ? nMeasure(n) : n1(n);
  }
  /* ---- what the three numbers are called, and which way a section is cut ----
     With no finish line in the file there is no anatomical axis to find, so the
     labels are the file's own extents and the section is cut along a named file
     axis. With a finish line, the crown axis is the normal of its best-fit
     plane and the section is cut perpendicular to that. */
  var LANG = (document.documentElement.lang || 'en').toLowerCase();
  var WORDS = {
    'en':      { ext: ['X extent', 'Y extent', 'Z extent'], noMargin: 'cut ⟂ file Y · not clinical', margin: 'cut ⟂ finish line' },
    'ar':      { ext: ['امتداد X', 'امتداد Y', 'امتداد Z'], noMargin: 'قطع ⟂ محور Y · ليس سريريًا', margin: 'قطع ⟂ خط الإنهاء' },
    'fr':      { ext: ['étendue X', 'étendue Y', 'étendue Z'], noMargin: 'coupe ⟂ axe Y · non clinique', margin: 'coupe ⟂ ligne de finition' },
    'es':      { ext: ['extensión X', 'extensión Y', 'extensión Z'], noMargin: 'corte ⟂ eje Y · no clínico', margin: 'corte ⟂ línea de terminación' },
    'de':      { ext: ['Ausdehnung X', 'Ausdehnung Y', 'Ausdehnung Z'], noMargin: 'Schnitt ⟂ Datei-Y · nicht klinisch', margin: 'Schnitt ⟂ Präparationsgrenze' },
    'ru':      { ext: ['протяжённость X', 'протяжённость Y', 'протяжённость Z'], noMargin: 'срез ⟂ ось Y · не клинический', margin: 'срез ⟂ граница препарирования' },
    'hi':      { ext: ['X विस्तार', 'Y विस्तार', 'Z विस्तार'], noMargin: 'कट ⟂ फ़ाइल Y · नैदानिक नहीं', margin: 'कट ⟂ फ़िनिश लाइन' },
    'zh-hans': { ext: ['X 范围', 'Y 范围', 'Z 范围'], noMargin: '截面 ⟂ 文件 Y 轴 · 非临床', margin: '截面 ⟂ 预备体边缘' }
  };
  var AXW = WORDS[LANG] || WORDS['en'];
  function setLabel(i, text) {
    var id = ['pc-w', 'pc-h', 'pc-d'][i];
    var el = document.getElementById(id);
    if (!el || !el.parentNode) return;
    var lab = el.parentNode.nextElementSibling;
    if (lab) lab.textContent = text;
  }
  function unit(a) { var l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  /* Area-weighted normal of a closed loop of points: the finish line's plane. */
  function loopNormal(pts) {
    var c = [0, 0, 0], i;
    for (i = 0; i < pts.length; i++) { c[0] += pts[i][0]; c[1] += pts[i][1]; c[2] += pts[i][2]; }
    c = [c[0] / pts.length, c[1] / pts.length, c[2] / pts.length];
    var n = [0, 0, 0];
    for (i = 0; i < pts.length; i++) {
      var p = sub(pts[i], c), q = sub(pts[(i + 1) % pts.length], c);
      var x = cross(p, q);
      n[0] += x[0]; n[1] += x[1]; n[2] += x[2];
    }
    if (len(n) < 1e-12) return null;
    return unit(n);
  }
  function frameFrom(n) {
    var ref = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    var u = unit(cross(ref, n));
    return { n: n, u: u, w: unit(cross(n, u)) };
  }

  var cv = document.getElementById('pc-canvas');
  if (!cv || !cv.getContext) return;
  var ctx = cv.getContext('2d');
  var W = cv.width, H = cv.height;

  /* ---- parametric crown mesh (millimetres) ---- */
  var NU = 64, NV = 22, RAD = 4.6, HEIGHT = 8.6;
  var verts = [], tris = [];
  function prof(h) { return RAD * (0.74 + 0.26 * Math.sin(Math.PI * Math.min(h * 1.02, 1))) * (1 - 0.22 * h * h * h); }
  for (var i = 0; i <= NV; i++) {
    var h = i / NV, y = h * HEIGHT;
    for (var j = 0; j < NU; j++) {
      var a = (j / NU) * Math.PI * 2;
      var m = 1 + 0.17 * Math.cos(4 * a) * h * h;
      var r = prof(h) * m;
      verts.push([r * Math.cos(a), y - HEIGHT * 0.5, r * Math.sin(a)]);
    }
  }
  var top = verts.length; verts.push([0, HEIGHT * 0.5, 0]);
  var bot = verts.length; verts.push([0, -HEIGHT * 0.5, 0]);
  for (var i2 = 0; i2 < NV; i2++) {
    for (var j2 = 0; j2 < NU; j2++) {
      var a0 = i2 * NU + j2, a1 = i2 * NU + (j2 + 1) % NU;
      var b0 = (i2 + 1) * NU + j2, b1 = (i2 + 1) * NU + (j2 + 1) % NU;
      tris.push([a0, b0, b1], [a0, b1, a1]);
    }
  }
  for (var j3 = 0; j3 < NU; j3++) {
    tris.push([top, (NV) * NU + (j3 + 1) % NU, (NV) * NU + j3]);
    tris.push([bot, j3, (j3 + 1) % NU]);
  }

  var verts0 = verts.slice(), tris0 = tris.slice();
  /* The example crown's own cervical edge: the ring at h = 0. Passing it as a
     finish line makes the demo exercise the margin path. */
  var exampleRim = verts.slice(0, NU).map(function (p) { return p.slice(); });
  var state = { verts: verts, tris: tris, draw: verts, scale: 1, name: 'example', minY: 0, maxY: 0, height: 0 };

  /* ---- measurements from the mesh itself ---- */
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function len(a) { return Math.sqrt(dot(a, a)); }
  function measure(v, tr) { return measureMesh(v, tr); }
  function put(id, val) { var el = document.getElementById(id); if (el) el.textContent = val; }

  /* ---- is the mesh closed? an open mesh has an approximate volume ---- */
  /* Is this a single closed surface? Four things can make it not one, and each of them changes
     what a volume means, so each is counted separately and named on the page:

       open          an edge belongs to one facet, so there is a hole
       nonManifold   an edge belongs to three or more facets, so the surface branches
       inconsistent  an edge belongs to two facets that run the same way, so the normals disagree
       duplicate     the same three vertices bound more than one facet, which counts a region twice
                     and doubles the volume while every edge still looks closed

     The check is linear in the triangle count. Past the cap the page says it did not check rather
     than implying it did. */
  function integrity(tr) { return integrityOf(tr); }

  /* The badge says which defect it found, so a reader does not have to guess why a volume is
     missing. */
  function meshStateWords(integ) {
    /* One of a thing reads badly in English, and the counts here are often 1. */
    var count = function (n, oneKey, manyKey, oneWord, manyWord) {
      return n.toLocaleString('en-US') + ' ' + (n === 1 ? L(oneKey, oneWord) : L(manyKey, manyWord));
    };
    if (!integ.checked) return L('mesh_unchecked', 'too many facets to check · volume and area withheld');
    if (integ.duplicate) return count(integ.duplicate, 'mesh_duplicate_one', 'mesh_duplicate', 'repeated facet · volume and area withheld', 'repeated facets · volume and area withheld');
    if (integ.nonManifold) return count(integ.nonManifold, 'mesh_nonmanifold_one', 'mesh_nonmanifold', 'edge shared by more than two facets · volume and area withheld', 'edges shared by more than two facets · volume and area withheld');
    if (integ.inconsistent) return count(integ.inconsistent, 'mesh_winding_one', 'mesh_winding', 'edge wound the same way twice · volume and area withheld', 'edges wound the same way twice · volume and area withheld');
    if (integ.open) return count(integ.open, 'mesh_open_one', 'mesh_open', 'open edge · volume and area withheld', 'open edges · volume and area withheld');
    return L('closed_yes', 'closed mesh');
  }

  /* ---- slice the mesh with a horizontal plane and measure the cut ---- */
  function sliceAt(planeY) {
    var res = sliceOnce(planeY);
    /* A plane that lands exactly on a ring of vertices cuts nothing; step off it. */
    if (!res.loops.length) res = sliceOnce(planeY + 1e-4);
    if (!res.loops.length) res = sliceOnce(planeY - 1e-4);
    return res;
  }
  function sliceOnce(planeY) { return contourSection(state.frameVerts || state.verts, state.tris, planeY); }

  /* The rule for every length on this page: it never asserts millimetres unless the file
     declares them. STL and OBJ carry no unit, so a number here is in model units and the page
     says so - "we assumed your file was in millimetres" is the assumption a technician must not
     inherit silently. A file that does declare millimetres behaves as it did before. */
  var unitKnown = false;
  function hideStaticUnits() {
    /* Every unit on this card, the slice rows included: a file that declares nothing prints no
       mm anywhere, because the panel says in words that these are model units, and a millimetre
       sign four lines above that sentence is the page contradicting itself. */
    for (var id of ['pc-mm-w', 'pc-mm-h', 'pc-mm-d', 'pc-vol-unit', 'pc-area-unit',
                    'pc-slice-area-unit', 'pc-slice-perim-unit', 'pc-slice-wd-unit']) {
      var el = document.getElementById(id);
      if (el) el.hidden = !unitKnown || (el.getAttribute('data-withheld') === '1');
    }
    /* The other half of the same rule: with no millimetres to print, the card says what the
       number IS, not only what it is not. Hiding " mm" alone left "9.3" over "Crown width",
       which reads as millimetres to anyone who has seen a file that declares them. */
    for (var mu of ['pc-mu-w', 'pc-mu-h', 'pc-mu-d']) {
      var m = document.getElementById(mu);
      if (m) m.hidden = unitKnown;
    }
  }

  var mm = function (v) { return nLength(v) + (unitKnown ? ' mm' : ''); };
  var sliceFrac = 0.5, sliceOn = true, lastSlice = null, exportEpoch = 0;
  /* A length in model units is not a ratio. In the generated example only, show
     each length divided by the actual measured crown height as an additional,
     explicitly unitless value. Viewer angles are camera state, never anatomy. */
  var EXAMPLE_SCALE_WORDS = {"en":["ratio to example height (unitless):","Example view rotation only — horizontal {0}°, vertical {1}°; screen zoom {2}%. No physical scale.","Example height ratios (unitless): width {0}, height {1}, depth {2}.","Section ratios to example height (unitless): level {0}, perimeter {1}, width {2}, depth {3}. Camera rotation does not alter the section."],"ar":["النسبة إلى ارتفاع المثال (بلا وحدة):","دوران عرض المثال فقط — أفقي {0}°، رأسي {1}°؛ تكبير الشاشة {2}٪. لا مقياس مادي.","نسب إلى ارتفاع المثال (بلا وحدة): العرض {0}، الارتفاع {1}، العمق {2}.","نسب المقطع إلى ارتفاع المثال (بلا وحدة): المستوى {0}، المحيط {1}، العرض {2}، العمق {3}. دوران العرض لا يغيّر المقطع."],"de":["Verhältnis zur Beispielhöhe (einheitenlos):","Nur Drehung der Beispielansicht — horizontal {0}°, vertikal {1}°; Bildschirmzoom {2} %. Kein physischer Maßstab.","Verhältnisse zur Beispielhöhe (einheitenlos): Breite {0}, Höhe {1}, Tiefe {2}.","Schnittverhältnisse zur Beispielhöhe (einheitenlos): Höhe {0}, Umfang {1}, Breite {2}, Tiefe {3}. Die Ansichtsdrehung ändert den Schnitt nicht."],"es":["relación con la altura del ejemplo (sin unidad):","Solo rotación de vista del ejemplo — horizontal {0}°, vertical {1}°; zoom de pantalla {2} %. Sin escala física.","Relaciones con la altura del ejemplo (sin unidad): ancho {0}, alto {1}, profundidad {2}.","Relaciones de sección con la altura del ejemplo (sin unidad): nivel {0}, perímetro {1}, ancho {2}, profundidad {3}. La rotación de la vista no altera la sección."],"fr":["rapport à la hauteur de l’exemple (sans unité) :","Rotation de la vue de l’exemple uniquement — horizontale {0}°, verticale {1}° ; zoom écran {2} %. Pas d’échelle physique.","Rapports à la hauteur de l’exemple (sans unité) : largeur {0}, hauteur {1}, profondeur {2}.","Rapports de section à la hauteur de l’exemple (sans unité) : niveau {0}, périmètre {1}, largeur {2}, profondeur {3}. La rotation de la vue ne change pas la section."],"hi":["उदाहरण की ऊँचाई के अनुपात में (बिना इकाई):","केवल उदाहरण का दृश्य घुमाव — क्षैतिज {0}°, ऊर्ध्वाधर {1}°; स्क्रीन ज़ूम {2}%. कोई भौतिक स्केल नहीं।","उदाहरण की ऊँचाई से अनुपात (बिना इकाई): चौड़ाई {0}, ऊँचाई {1}, गहराई {2}।","उदाहरण की ऊँचाई से कटाव के अनुपात (बिना इकाई): स्तर {0}, परिमाप {1}, चौड़ाई {2}, गहराई {3}। दृश्य घुमाव कटाव को नहीं बदलता।"],"ru":["отношение к высоте примера (без единиц):","Только поворот вида примера — горизонтальный {0}°, вертикальный {1}°; масштаб экрана {2}%. Физического масштаба нет.","Отношения к высоте примера (без единиц): ширина {0}, высота {1}, глубина {2}.","Отношения сечения к высоте примера (без единиц): уровень {0}, периметр {1}, ширина {2}, глубина {3}. Поворот вида не меняет сечение."],"zh-hans":["与示例高度之比（无量纲）：","仅为示例视图旋转——水平 {0}°，垂直 {1}°；屏幕缩放 {2}%。无物理比例尺。","相对于示例高度的比值（无量纲）：宽 {0}，高 {1}，深 {2}。","截面与示例高度之比（无量纲）：高度 {0}，周长 {1}，宽 {2}，深 {3}。视图旋转不会改变截面。"]};
  function sampleLengthRatio(value, height) {
    if (!Number.isFinite(value) || value < 0 || !Number.isFinite(height) || height <= 0) return null;
    var ratio=value/height;
    return Number.isFinite(ratio) ? ratio : null;
  }
  function sampleShapeRatios(shape) {
    if (!shape || ![shape.w,shape.h,shape.d].every(function(v){ return Number.isFinite(v) && v > 0; })) return null;
    var vals=[shape.w,shape.h,shape.d].map(function(v){return sampleLengthRatio(v,shape.h);});
    return vals.some(function(v){return v===null;}) ? null : vals;
  }
  function sampleSliceRatios(shape, section) {
    if (!sampleShapeRatios(shape) || !section || section.refused || !section.loops) return null;
    if (!Number.isFinite(section.h) || section.h < 0 || section.h > shape.h) return null;
    var vals=[section.h,section.perimeter,section.width,section.depth].map(function(v){return sampleLengthRatio(v,shape.h);});
    return vals.some(function(v){return v===null;}) ? null : vals;
  }
  function sampleViewAngles(yaw, pitch, zoom) {
    if (![yaw,pitch,zoom].every(Number.isFinite) || zoom <= 0) return null;
    var yawDeg=yaw*180/Math.PI, pitchDeg=pitch*180/Math.PI, percent=zoom*100;
    if (![yawDeg,pitchDeg,percent].every(Number.isFinite)) return null;
    return [((yawDeg+180)%360+360)%360-180,pitchDeg,percent];
  }
  function sampleWords() { return EXAMPLE_SCALE_WORDS[LANG] || EXAMPLE_SCALE_WORDS.en; }
  function scaleText(template, values, digits) {
    return template.replace(/\{(\d)\}/g,function(_,i){return '\u2066'+values[Number(i)].toLocaleString(LOC,{minimumFractionDigits:digits,maximumFractionDigits:digits})+'\u2069';});
  }
  function sampleActive() {
    return state.name === 'example' && state.integrity && state.integrity.valid && sampleShapeRatios(state.sampleShape) && !unitKnown;
  }
  function setSampleText(id, text) {
    var el=document.getElementById(id);
    if(!el)return;
    text=text || '';
    if(el.textContent!==text)el.textContent=text;
    el.hidden=!text;
  }
  function ratioText(values) {
    return sampleWords()[0]+' '+values.map(function(v){return '\u2066'+v.toLocaleString(LOC,{minimumFractionDigits:3,maximumFractionDigits:3})+'\u2069';}).join(' × ');
  }
  function paintExampleScale() {
    var shape=sampleActive() ? sampleShapeRatios(state.sampleShape) : null;
    ['pc-example-w-ratio','pc-example-h-ratio','pc-example-d-ratio'].forEach(function(id,i){
      setSampleText(id,shape ? ratioText([shape[i]]) : '');
    });
    var slice=shape ? sampleSliceRatios(state.sampleShape,lastSlice) : null;
    setSampleText('pc-example-slice-ratio',slice ? ratioText([slice[0]]) : '');
    setSampleText('pc-example-section-ratio',slice ? ratioText([slice[0]]) : '');
    setSampleText('pc-example-perim-ratio',slice ? ratioText([slice[1]]) : '');
    setSampleText('pc-example-wd-ratio',slice ? ratioText([slice[2],slice[3]]) : '');
    var angles=shape ? sampleViewAngles(yaw,pitch,zoom) : null;
    setSampleText('pc-example-view',angles ? scaleText(sampleWords()[1],angles,1) : '');
  }
  function exampleSectionDescription(res, height) {
    // The exported outline is from above, not the rotated viewport.
    var shape=sampleActive() ? sampleShapeRatios(state.sampleShape) : null;
    var slice=shape ? sampleSliceRatios(state.sampleShape,{
      h:height,perimeter:res.perimeter,width:res.width,depth:res.depth,loops:res.loops.length,refused:res.unresolved
    }) : null;
    return slice ? ' '+scaleText(sampleWords()[2],shape,3)+' '+scaleText(sampleWords()[3],slice,3)+' '+L('ang_reason','Clinical angulation is withheld because the orientation is not calibrated.') : '';
  }

  function paintSlice() {
    exportEpoch++; lastSlice = null;
    if (!state.height) { put('pc-slice-area', '–'); put('pc-slice-perim', '–'); put('pc-slice-h', '–'); return; }
    var hmm = state.height * sliceFrac;
    var res = sliceAt(state.minY + hmm);
    /* A section of a surface that does not close is not a measurement: the contour stops at the
       hole and the area comes out smaller than the truth. It is withheld with its reason, in the
       same words the volume uses, rather than printed as a number. */
    var refused = res.unresolved || (state.integrity && !state.integrity.valid);
    lastSlice = { h: hmm, area: refused ? null : res.area, perimeter: refused ? null : res.perimeter,
                  loops: res.loops.length, width: res.width, depth: res.depth, refused: !!refused };
    put('pc-slice-h', mm(hmm));
    put('pc-slice-area', refused ? L('vol_withheld', 'withheld') : nLength(res.area));
    put('pc-slice-perim', refused ? L('vol_withheld', 'withheld') : nLength(res.perimeter));
    put('pc-slice-wd', refused ? L('vol_withheld', 'withheld') : (res.loops.length ? nLength(res.width) + ' × ' + nLength(res.depth) : '–'));
    var badge = document.getElementById('pc-section-badge');
    if (badge) {
      /* "4.3 mm" flipped to "mm 4.3" in Arabic: the number and the unit are two
         bidi runs, and an RTL paragraph puts the unit first. One <bdi> keeps them
         in reading order without touching the Arabic around them. */
      badge.textContent = L('section_at', 'section at') + ' ';
      var bdi = document.createElement('bdi');
      bdi.textContent = mm(hmm);
      badge.appendChild(bdi);
      if (state.sliceNote) badge.appendChild(document.createTextNode(' \u00b7 ' + state.sliceNote));
    }
    drawSection();
    var exact = document.getElementById('pc-slice-mm');
    if (exact) {
      exact.min=String(state.height*0.001);exact.max=String(state.height*0.999);
      if (document.activeElement !== exact) exact.value=String(Number(hmm.toPrecision(8)));
    }
  }

  function apply(v, tr, name, margin) {
    var m = measure(v, tr);
    var axis = (margin && margin.length >= 3) ? loopNormal(margin) : null;
    if (axis) {
      var c0 = [(m.minX + m.maxX) / 2, (m.minY + m.maxY) / 2, (m.minZ + m.maxZ) / 2];
      if (dot(axis, sub(c0, margin[0])) < 0) axis = [-axis[0], -axis[1], -axis[2]];
      var fr = frameFrom(axis);
      state.frameVerts = v.map(function (p) { return [dot(p, fr.u), dot(p, fr.n), dot(p, fr.w)]; });
      state.sliceNote = AXW.margin;
      state.labelWords = [L('m1', 'Crown width'), L('m2', 'Crown height'), L('m3', 'Depth')];
      setLabel(0, state.labelWords[0]); setLabel(1, state.labelWords[1]); setLabel(2, state.labelWords[2]);
    } else {
      state.frameVerts = v;
      state.sliceNote = AXW.noMargin;
      state.labelWords = AXW.ext.slice();
      setLabel(0, AXW.ext[0]); setLabel(1, AXW.ext[1]); setLabel(2, AXW.ext[2]);
    }
    var f = measure(state.frameVerts, tr);
    state.sampleShape = name === 'example' && axis ? {w:f.maxX-f.minX,h:f.maxY-f.minY,d:f.maxZ-f.minZ} : null;
    state.hasMargin = !!axis;
    state.marginCount = axis ? margin.length : 0;
    var cx = (m.minX + m.maxX) / 2, cy = (m.minY + m.maxY) / 2, cz = (m.minZ + m.maxZ) / 2;
    state.draw = v.map(function (p) { return [p[0] - cx, p[1] - cy, p[2] - cz]; });
    state.verts = v; state.tris = tr; state.name = name;
    state.minY = f.minY; state.maxY = f.maxY; state.height = f.maxY - f.minY;
    state.center = [cx, cy, cz];
    var extent = Math.max(m.maxX - m.minX, m.maxY - m.minY, m.maxZ - m.minZ) || 1;
    state.scale = 1 / extent;
    put('pc-w', nLength(f.maxX - f.minX));
    put('pc-h', nLength(f.maxY - f.minY));
    put('pc-d', nLength(f.maxZ - f.minZ));
    put('pc-tris', tr.length.toLocaleString(LOC));
    var integ = integrity(tr);
    state.integrity = integ;
    /* Volume and surface area are both sums over every facet in the file, so a defect that makes
       one of them meaningless makes the other meaningless too: a duplicated facet doubles both.
       They are withheld together. The slice values are a different computation over one
       cross-section, and they stand. */
    put('pc-vol', integ.valid ? nMeasure(m.vol) : L('vol_withheld', 'withheld'));
    put('pc-area', integ.valid ? nMeasure(m.area) : L('vol_withheld', 'withheld'));
    var volUnit = document.getElementById('pc-vol-unit');
    if (volUnit) volUnit.hidden = !integ.valid || !unitKnown;   /* "withheld mm³" is not a measurement */
    var areaUnit = document.getElementById('pc-area-unit');
    if (areaUnit) areaUnit.hidden = !integ.valid || !unitKnown;
    var closedEl = document.getElementById('pc-closed');
    if (closedEl) {
      closedEl.textContent = meshStateWords(integ);
      closedEl.setAttribute('data-state', integ.valid ? 'ok' : 'warn');
    }
    /* The canvas is the main object on the page and role=img gives a screen reader
       one short label. This writes a real sentence about the shape, using the same
       localised labels the measurements use, so it needs no new translations. */
    var desc = document.getElementById('pc-desc');
    if (desc) {
      var lab = state.labelWords || [L('m1', 'Crown width'), L('m2', 'Crown height'), L('m3', 'Depth')];
      var badgeEl = document.getElementById('pc-badge');
      var what = (name && name !== 'example') ? name : (badgeEl ? badgeEl.textContent.trim() : 'example mesh');
      var hintEl = document.getElementById('pc-hint') || document.querySelector('.tool p.status:last-of-type');
      var h1 = document.querySelector('h1');
      desc.textContent = (h1 ? h1.textContent.trim() : 'ProCAD') + ': ' + what + '. ' +
        lab[0] + ' ' + nLength(f.maxX - f.minX) + ', ' + lab[1] + ' ' + nLength(f.maxY - f.minY) + ', ' +
        lab[2] + ' ' + nLength(f.maxZ - f.minZ) + '. ' +
        (unitKnown ? '' : L('unit_note', 'Model units, not millimetres; this model carries no absolute size.') + ' ') +
        L('m4', 'Triangles') + ' ' + tr.length.toLocaleString(LOC) + ', ' +
        meshStateWords(integ) + '. ' +
        (sampleActive() ? scaleText(sampleWords()[2],sampleShapeRatios(state.sampleShape),3)+' ' : '') +
        (hintEl ? hintEl.textContent.trim() : '');
    }
    var badge = document.getElementById('pc-badge');
    if (badge) badge.textContent = (name && name !== 'example') ? name : (badge.getAttribute('data-example') || '');
    hideStaticUnits();
    paintSlice();
  }
  apply(verts, tris, 'example', exampleRim);

  /* ---- render ---- */
  var yaw = -0.55, pitch = 0.38, zoom = 1, spin = false, raf = null;
  function project(p) {
    var cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    var scale = (Math.min(W, H) * 0.66 * state.scale) * zoom;
    var x = p[0] * cy - p[2] * sy;
    var z = p[0] * sy + p[2] * cy;
    var y = p[1] * cp - z * sp;
    var zz = p[1] * sp + z * cp;
    return [W / 2 + x * scale, H / 2 - y * scale, zz];
  }
  function draw() {
    paintExampleScale();
    ctx.clearRect(0, 0, W, H);
    var light = [-0.45, 0.78, 0.44];
    var pts = state.draw.map(project);
    var faces = state.tris.map(function (tr) {
      var A = state.draw[tr[0]], B = state.draw[tr[1]], C = state.draw[tr[2]];
      var n = cross(sub(B, A), sub(C, A)); var nl = len(n) || 1;
      n = [n[0] / nl, n[1] / nl, n[2] / nl];
      var shade = Math.max(0.12, dot(n, light) * 0.5 + 0.5);
      return { p: [pts[tr[0]], pts[tr[1]], pts[tr[2]]], z: (pts[tr[0]][2] + pts[tr[1]][2] + pts[tr[2]][2]) / 3, s: shade };
    }).sort(function (a, b) { return a.z - b.z; });
    var accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#0f6b52';
    var rgb = hex(accent);
    faces.forEach(function (f) {
      ctx.beginPath();
      ctx.moveTo(f.p[0][0], f.p[0][1]); ctx.lineTo(f.p[1][0], f.p[1][1]); ctx.lineTo(f.p[2][0], f.p[2][1]);
      ctx.closePath();
      ctx.fillStyle = 'rgb(' + Math.round(rgb[0] * (0.42 + f.s * 0.62)) + ',' + Math.round(rgb[1] * (0.42 + f.s * 0.62)) + ',' + Math.round(rgb[2] * (0.42 + f.s * 0.62)) + ')';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.045)';
      ctx.lineWidth = 0.5; ctx.stroke();
    });
    if (sliceOn && lastSlice && lastSlice.loops) {
      var res = sliceAt(state.minY + lastSlice.h);
      var c = state.center || [0, 0, 0];
      ctx.strokeStyle = 'rgba(255,255,255,.92)';
      ctx.lineWidth = 2;
      res.loops.forEach(function (lp) {
        ctx.beginPath();
        lp.forEach(function (p, idx) {
          var q = project([p[0] - c[0], p[1] - c[1], p[2] - c[2]]);
          if (idx === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]);
        });
        ctx.closePath(); ctx.stroke();
      });
    }
  }
  /* The cut seen from above, to scale, so a cross-section can be read on its own. */
  function drawSection() {
    var cv2 = document.getElementById('pc-section');
    if (!cv2 || !cv2.getContext) return;
    var ctx2 = cv2.getContext('2d'), W2 = cv2.width, H2 = cv2.height;
    if ('direction' in ctx2) ctx2.direction = 'ltr';
    ctx2.clearRect(0, 0, W2, H2);
    if (!state.height) return;
    var res = sliceAt(state.minY + state.height * sliceFrac);
    if (!res.loops.length) return;
    var minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    res.loops.forEach(function (lp) {
      lp.forEach(function (p) {
        minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]);
        minZ = Math.min(minZ, p[2]); maxZ = Math.max(maxZ, p[2]);
      });
    });
    var w = Math.max(1e-6, maxX - minX), d = Math.max(1e-6, maxZ - minZ);
    var pad = 44;
    var sc = Math.min((W2 - 2 * pad) / w, (H2 - 2 * pad) / d);
    var cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
    var accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#0f6b52';
    var rgb = hex(accent);
    res.loops.forEach(function (lp) {
      ctx2.beginPath();
      lp.forEach(function (p, i) {
        var x = W2 / 2 + (p[0] - cx) * sc, y = H2 / 2 - 6 + (p[2] - cz) * sc;
        if (i === 0) ctx2.moveTo(x, y); else ctx2.lineTo(x, y);
      });
      ctx2.closePath();
      ctx2.fillStyle = 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0.16)';
      ctx2.fill();
      ctx2.strokeStyle = accent; ctx2.lineWidth = 2; ctx2.stroke();
    });
    var bar = 10 * sc;
    /* A bar drawn to a length nobody can verify is worse than no bar: without a declared unit
       the section is relative and the scale bar is not drawn at all. */
    if (unitKnown && bar < W2 - 2 * pad) {
      var bx = pad, by = H2 - 40;
      ctx2.strokeStyle = accent; ctx2.lineWidth = 3;
      ctx2.beginPath(); ctx2.moveTo(bx, by); ctx2.lineTo(bx + bar, by); ctx2.stroke();
      ctx2.beginPath(); ctx2.moveTo(bx, by - 7); ctx2.lineTo(bx, by + 7);
      ctx2.moveTo(bx + bar, by - 7); ctx2.lineTo(bx + bar, by + 7); ctx2.stroke();
      ctx2.fillStyle = accent;
      ctx2.font = '600 24px system-ui, sans-serif';
      ctx2.fillText('10 mm', bx + bar + 14, by + 8);
    }
  }
  function hex(h) {
    h = h.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  var drag = null;
  cv.addEventListener('pointerdown', function (e) {
    drag = { x: e.clientX, y: e.clientY, yaw: yaw, pitch: pitch };
    if (cv.setPointerCapture) cv.setPointerCapture(e.pointerId);
  });
  cv.addEventListener('pointermove', function (e) {
    if (!drag) return;
    yaw = drag.yaw + (e.clientX - drag.x) * 0.011;
    pitch = Math.max(-1.25, Math.min(1.25, drag.pitch + (e.clientY - drag.y) * 0.009));
    draw();
  });
  cv.addEventListener('pointerup', function () { drag = null; });
  cv.addEventListener('pointercancel', function () { drag = null; });
  cv.addEventListener('keydown', function (e) {
    var k = e.key;
    if (k === 'ArrowLeft') yaw -= 0.14; else if (k === 'ArrowRight') yaw += 0.14;
    else if (k === 'ArrowUp') pitch = Math.max(-1.25, pitch - 0.1); else if (k === 'ArrowDown') pitch = Math.min(1.25, pitch + 0.1);
    else return;
    e.preventDefault(); draw();
  });
  cv.tabIndex = 0;
  var z = document.getElementById('pc-zoom');
  if (z) z.addEventListener('input', function () { zoom = Number(z.value) / 100; draw(); });
  var exactMm = document.getElementById('pc-slice-mm');
  if (exactMm) {
    var heightLabel={en:'Height in model units',ar:'الارتفاع بوحدات النموذج',es:'Altura en unidades del modelo',de:'Höhe in Modelleinheiten',fr:'Hauteur en unités du modèle',ru:'Высота в единицах модели',hi:'मॉडल इकाइयों में ऊँचाई','zh-hans':'以模型单位表示的高度'};
    if(!unitKnown){
      var label=document.querySelector('label[for="pc-slice-mm"]');
      if(label)label.textContent=heightLabel[LANG]||heightLabel.en;
      exactMm.setAttribute('aria-label',heightLabel[LANG]||heightLabel.en);
      exactMm.setAttribute('step','any');
    }
    exactMm.addEventListener('blur', function(){if(state.height)exactMm.value=String(Number((state.height*sliceFrac).toPrecision(8)));});
    exactMm.addEventListener('input', function () {
      if (!exactMm.value.trim()) return;
      var mm = Number(exactMm.value);
      if (!isFinite(mm) || !state.height) return;
      mm = Math.min(state.height*0.999, Math.max(state.height*0.001, mm));
      sliceFrac = Math.min(0.999, Math.max(0.001, mm / state.height));
      sliceOn = true;
      var sl = document.getElementById('pc-slice');
      if (sl) sl.value = String(Math.round(sliceFrac * 100));
      paintSlice(); draw();
    });
  }
  var slice = document.getElementById('pc-slice');
  if (slice) slice.addEventListener('input', function () {
    sliceFrac = Math.min(0.999, Math.max(0.001, Number(slice.value) / 100));
    sliceOn = true; paintSlice(); draw();
  });
  var rs = document.getElementById('pc-reset');
  if (rs) rs.addEventListener('click', function () {
    /* Reset the view and the slice: resetting only the camera left the cut where it was,
       which is not what a button labelled Reset does. A reset also cancels a mesh that is
       still being read: a result that arrives after the person asked to start over must
       never be written into the panel, because the panel would then offer a download for
       a computation they had already cancelled. */
    if (window.atlasProCAD && window.atlasProCAD.cancelPending) window.atlasProCAD.cancelPending();
    yaw = -0.55; pitch = 0.38; zoom = 1; if (z) z.value = 100;
    sliceFrac = 0.5; if (slice) slice.value = 50;
    paintSlice(); draw();
  });
  var sp = document.getElementById('pc-spin');
  if (sp) sp.addEventListener('click', function () {
    spin = !spin; sp.setAttribute('aria-pressed', String(spin));
    if (spin) {
      var step = function () { yaw += 0.012; draw(); raf = requestAnimationFrame(step); };
      raf = requestAnimationFrame(step);
    } else if (raf) { cancelAnimationFrame(raf); raf = null; }
  });
  if (matchMedia('(prefers-reduced-motion: reduce)').matches && sp) sp.hidden = true;

  /* ---- the outline leaves as SVG in model units unless a physical scale is known ---- */
  function sectionSvg(res) {
    if (!res || !res.loops.length || res.unresolved || !state.integrity || !state.integrity.valid) return '';
    function xml(value) { return String(value).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/[&<>"']/g, function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;',"\"":'&quot;',"'":'&apos;'}[c];}); }
    var minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    res.loops.forEach(function (lp) {
      lp.forEach(function (p) {
        minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]);
        minZ = Math.min(minZ, p[2]); maxZ = Math.max(maxZ, p[2]);
      });
    });
    var pad = 1, w = (maxX - minX) + pad * 2, h = (maxZ - minZ) + pad * 2;
    var d = res.loops.map(function (lp) {
      return 'M ' + lp.map(function (p) { return String(p[0]) + ' ' + String(-p[2]); }).join(' L ') + ' Z';
    }).join(' ');
    var vb = [minX - pad, -maxZ - pad, w, h].join(' ');
    var sampleDesc=state.name==='example' ? exampleSectionDescription(res,state.height*sliceFrac) : '';
    return '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<svg xmlns="http://www.w3.org/2000/svg" width="' + w.toFixed(3) + (unitKnown ? 'mm' : '') + '" height="' + h.toFixed(3) + (unitKnown ? 'mm' : '') + '" viewBox="' + vb + '">\n' +
      '<title>' + xml(L('svg_title', 'ProCAD section') + ' ' + (state.name === 'example' ? L('example_name', 'example crown mesh') : state.name)) + '</title>\n' +
      '<desc>' + xml(unitKnown ? L('svg_desc', 'Outline of the cut, 1 mm = 1 unit, seen from above.') : L('unit_note','Model units, not millimetres; this model carries no absolute size.')) + xml(sampleDesc) + '</desc>\n' +
      '<path d="' + d + '" fill="none" stroke="#0f6b52" stroke-width="0.1"/>\n' +
      '</svg>\n';
  }
  /* The note helper the file loader uses is declared inside its own closure, so the
     section download called a name that did not exist here: the SVG was written and
     then the click threw ReferenceError, so a reader got a file and no word about it.
     This one writes to the same #pc-note the rest of the page uses. */
  function say(msg, bad) {
    var el = document.getElementById('pc-note');
    if (!el) {
      el = document.createElement('p');
      el.id = 'pc-note'; el.className = 'status';
      var host = svgBtn.closest('.field') || svgBtn.parentNode;
      host.appendChild(el);
    }
    el.textContent = msg;
    el.setAttribute('data-state', bad ? 'error' : 'ok');
  }
  var svgBtn = document.getElementById('pc-svg');
  if (svgBtn) svgBtn.addEventListener('click', function () {
    var res = sliceAt(state.minY + state.height * sliceFrac);
    var svg = sectionSvg(res);
    if (!svg) { say(L('svgnone', 'Choose a height inside the mesh first.'), 'error'); return; }
    var blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = L('svgname', 'atlas-section.svg');
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    say(L('svgdone', 'Section downloaded as SVG.'), 'ok');
  });

  /* ---- check the maths against shapes whose answer is known exactly ---- */
  function cubeMesh(side) {
    var h = side / 2, v = [], tr = [];
    [[-h, -h, -h], [h, -h, -h], [h, h, -h], [-h, h, -h], [-h, -h, h], [h, -h, h], [h, h, h], [-h, h, h]]
      .forEach(function (p) { v.push(p); });
    [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4],
     [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]]
      .forEach(function (f) { tr.push(f); });
    return { v: v, tr: tr };
  }
  function sphereMesh(r, segs, stacks) {
    var v = [], tr = [], i, j, theta, phi;
    v.push([0, r, 0]);
    for (j = 1; j < stacks; j++) {
      theta = Math.PI * j / stacks;
      for (i = 0; i < segs; i++) {
        phi = 2 * Math.PI * i / segs;
        v.push([r * Math.sin(theta) * Math.cos(phi), r * Math.cos(theta), r * Math.sin(theta) * Math.sin(phi)]);
      }
    }
    v.push([0, -r, 0]);
    var last = v.length - 1;
    function idx(jj, ii) { return 1 + (jj - 1) * segs + (ii % segs); }
    for (i = 0; i < segs; i++) tr.push([0, idx(1, i + 1), idx(1, i)]);
    for (j = 1; j < stacks - 1; j++) {
      for (i = 0; i < segs; i++) {
        tr.push([idx(j, i), idx(j + 1, i), idx(j + 1, i + 1)]);
        tr.push([idx(j, i), idx(j + 1, i + 1), idx(j, i + 1)]);
      }
    }
    for (i = 0; i < segs; i++) tr.push([last, idx(stacks - 1, i), idx(stacks - 1, i + 1)]);
    return { v: v, tr: tr };
  }
  var vb = document.getElementById('pc-verify');
  if (vb) vb.addEventListener('click', function () {
    var S = 20, R = 10;
    var cube = cubeMesh(S), sph = sphereMesh(R, 64, 32);
    var rows = [
      { name: L('verify_cube', 'Cube, 20 mm side'), m: cube, ev: S * S * S, ea: 6 * S * S },
      { name: L('verify_sphere', 'Sphere, 10 mm radius'), m: sph, ev: 4 / 3 * Math.PI * R * R * R, ea: 4 * Math.PI * R * R }
    ];
    var list = document.getElementById('pc-verify-list');
    var tplV = L('verify_vol', 'Volume {vol} measured, {exact} exact, {pct} off');
    var tplA = L('verify_area', 'Surface {area} measured, {areaexact} exact');
    function qty(n, unit) {
      return '\u2066' + Math.round(n).toLocaleString('en-US') + '\u00a0' + unit + '\u2069';
    }
    function fill(tpl, map) {
      Object.keys(map).forEach(function (k) { tpl = tpl.replace('{' + k + '}', map[k]); });
      return tpl;
    }
    list.innerHTML = '';
    rows.forEach(function (row) {
      var mm = measure(row.m.v, row.m.tr);
      var pct = (row.ev - mm.vol) / row.ev * 100;
      var li = document.createElement('li');
      var name = document.createElement('strong');
      name.textContent = row.name;
      var vol = document.createElement('div');
      vol.className = 'mono';
      vol.textContent = fill(tplV, {
        vol: qty(mm.vol, 'mm\u00b3'),
        exact: qty(row.ev, 'mm\u00b3'),
        pct: '\u2066' + (Math.abs(pct) < 0.05 ? '0.0' : pct.toFixed(1)) + '%\u2069'
      });
      var area = document.createElement('div');
      area.className = 'mono';
      area.textContent = fill(tplA, {
        area: qty(mm.area, 'mm\u00b2'),
        areaexact: qty(row.ea, 'mm\u00b2')
      });
      li.appendChild(name); li.appendChild(vol); li.appendChild(area);
      list.appendChild(li);
    });
    document.getElementById('pc-verify-out').hidden = false;
  });

  /* ---- take the numbers out of the page ---- */
  /* A measurement that leaves the page as the page displays it is not a
     measurement a spreadsheet can read: the digits are the reader's own (٩٫٣ in
     Arabic), the decimal separator follows their language, and volume is rounded
     to a whole number for the label. The file carries the numbers the page
     computed, one row per measurement, and a note row for each caveat the panel
     states. The unit column stays empty when the panel withholds the unit. */
  var ex = document.getElementById('pc-export');
  if (ex) ex.addEventListener('click', function () {
    if(state.name==='example') return; // The example is not a user's measurement file.
    var m = measure(state.frameVerts, state.tris);
    var integ = state.integrity;
    var note = function (text, ok) {
      var st = document.getElementById('pc-note');
      if (!st) {
        st = document.createElement('p');
        st.id = 'pc-note'; st.className = 'status';
        var host = document.querySelector('#pc-file') ? document.querySelector('#pc-file').closest('.field') : null;
        (host || document.querySelector('#pc-canvas').parentNode).appendChild(st);
      }
      st.textContent = text;
      st.setAttribute('data-state', ok ? 'ok' : 'error');
    };
    var words = {
      triangles: L('m4', 'Triangles'), volume: L('m5', 'Mesh volume'), area: L('m6', 'Surface area'),
      slice: L('slice_label', 'Slice'), sliceArea: L('slice_area', 'Area at the slice'),
      slicePerim: L('slice_perim', 'Perimeter at the slice'), sliceWD: L('slice_wd', 'Width × depth at the slice')
    };
    var epoch = exportEpoch;
    var filename = (state.name === 'example' ? 'atlas-procad-example' : state.name.replace(/\.[^.]+$/, '')) + '-measurements.csv';
    var snapshot = {
        mesh: state.name === 'example' ? L('example_name', 'example crown mesh') : state.name,
        when: new Date().toISOString().slice(0, 10),
        unitKnown: unitKnown,
        unitNote: L('export_unit_note', 'unit not stated: the file carries no units'),
        labels: (state.labelWords || [L('m1', 'Crown width'), L('m2', 'Crown height'), L('m3', 'Depth')]).slice(),
        dims: { w: m.maxX - m.minX, h: m.maxY - m.minY, d: m.maxZ - m.minZ },
        tris: state.tris.length,
        integrity: { valid: !!(integ && integ.valid), words: integ ? meshStateWords(integ) : L('mesh_unchecked', 'not checked') },
        withheld: L('vol_withheld', 'withheld'),
        volume: m.vol, area: m.area,
        /* A section that did not close is withheld on the page, so it is withheld here too:
           the contour stops at the hole and the area comes out smaller than the truth. */
        slice: lastSlice && !lastSlice.refused ? { h: lastSlice.h, area: lastSlice.area, perimeter: lastSlice.perimeter, width: lastSlice.width, depth: lastSlice.depth } : null,
        words: words,
        notes: [
          unitKnown ? L('export_units', 'Units: millimetres.') : L('unit_note','Model units, not millimetres; this model carries no absolute size.'),
          L('export_bench', 'Arithmetic benchmark: checked separately on a 20 mm cube and a 10 mm sphere, where the answer is exact. That checks the page, not this file.'),
          L('export_note', 'Measured from the triangles in this file, in this browser. Not a clinical measurement: a dentist’s own software and judgement decide fit.')
        ].concat(lastSlice && lastSlice.refused ? [L('export_slice_withheld', 'The section at the slice was withheld: the contour did not close, so its area and perimeter are not measurements of this mesh.')] : [])
    };
    import('/lib/procad/measure-export.mjs').then(function (mod) {
      if (epoch !== exportEpoch) return;
      var csv = mod.toCsv(mod.buildRows(snapshot));
      var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
      note(L('exported', 'Measurements downloaded.'), true);
    }).catch(function () {
      if (epoch !== exportEpoch) return;
      note(L('export_failed', 'The measurements could not be written to a file in this browser.'), false);
    });
  });

  window.atlasProCAD = {
    invalidateExports: function(){exportEpoch++;},
    apply: apply,
    loopNormal: loopNormal,
    draw: draw,
    slice: function (frac) { sliceFrac = frac; paintSlice(); draw(); return lastSlice; },
    integrity: function () { return state.integrity; },
    /* The example is on the page before anyone loads anything. Its numbers are
       real numbers about the example, and they are not a measurement of a file the
       person chose, so the load side needs to know which one is on screen. */
    meshName: function () { return state.name; },
    example: function () { apply(verts0.slice(), tris0.slice(), 'example', exampleRim); draw(); }
  };
  draw();
})();

/* ---- open your own mesh: STL or OBJ, read in the page ---- */
(function () {
  /* In node there is no page: the geometry above is the part the tests drive. */
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  var t = window.atlasI18n() || {};
  var input = document.getElementById('pc-file');
  if (!input || !window.atlasProCAD) return;

  /* This closure holds the page dictionary as `t` and not L() from the measurement module, so
     the copy is read here the same way L() reads it - key, then the English default. */
  function word(key, fallback) { return (t[key] == null || t[key] === '') ? fallback : t[key]; }


  function say(msg, bad) {
    var el = document.getElementById('pc-note');
    if (!el) {
      el = document.createElement('p');
      el.id = 'pc-note'; el.className = 'status';
      var host = input.closest('.field') || input.parentNode;
      host.appendChild(el);
    }
    el.textContent = msg;
    el.setAttribute('data-state', bad ? 'error' : 'ok');
  }

  /* This runs in the file-loading closure, which holds the page dictionary as `t` and not
   the L() helper from the measurement module: calling L() here threw, and the throw was
   caught by the loader's try/catch, which reported a good file as unreadable. */
  function scaleWarning() {
    var el=document.getElementById('pc-scale-warn');
    // No physical scale accompanies STL/OBJ; don't infer it from displayed numbers.
    if(el){el.textContent='';el.hidden=true;}
  }
  function dedupe(triples) {
    var map = {}, outV = [], outT = [];
    triples.forEach(function (tri) {
      var idx = tri.map(function (p) {
        var key = p.map(function (n) {
        /* Exact coordinates, not rounded to four decimals: rounding collapsed every vertex of a
           metre-scale mesh into one point, so a valid file in the wrong unit was reported as
           unreadable instead of as the wrong scale. */
        return String(n);
      }).join(',');
        if (map[key] === undefined) { map[key] = outV.length; outV.push(p); }
        return map[key];
      });
      outT.push(idx);
    });
    return { verts: outV, tris: outT };
  }
  function parseSTL(buffer) {
    if (!(buffer instanceof ArrayBuffer) || !buffer.byteLength || buffer.byteLength > MESH_LIMITS.source) throw new Error('Invalid STL size');
    var dv = new DataView(buffer), triples = [];
    function number(raw) {
      if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(raw)) throw new Error('Invalid STL number');
      var n = Number(raw);
      if (!Number.isFinite(n) || Math.abs(n) > 1e6) throw new Error('Invalid STL coordinate');
      return n;
    }
    function facet(vertices) {
      if (triples.length >= MESH_LIMITS.faces) throw new Error('STL triangle limit');
      if (!vertices.flat().every(n => Number.isFinite(n) && Math.abs(n) <= 1e6)) throw new Error('Invalid STL coordinate');
      if (new Set(vertices.map(v => v.join(','))).size !== 3) throw new Error('Degenerate STL facet');
      var a=vertices[0], b=vertices[1], c=vertices[2];
      var u=b.map((n,i)=>n-a[i]), v=c.map((n,i)=>n-a[i]);
      var area2=(u[1]*v[2]-u[2]*v[1])**2+(u[2]*v[0]-u[0]*v[2])**2+(u[0]*v[1]-u[1]*v[0])**2;
      if (!(area2>0) || !Number.isFinite(area2)) throw new Error('Degenerate STL facet');
      triples.push(vertices);
    }
    var n = buffer.byteLength >= 84 ? dv.getUint32(80, true) : 0;
    // Binary STL can legally have a header beginning with 'solid'.
    if (buffer.byteLength >= 84 && 84 + n * 50 === buffer.byteLength) {
      if (!n || n > MESH_LIMITS.faces) throw new Error('STL triangle limit');
      for (var k = 0; k < n; k++) {
        var base = 84 + k * 50, off = base + 12;
        if (![0,1,2].every(i => Number.isFinite(dv.getFloat32(base+i*4,true)) && Math.abs(dv.getFloat32(base+i*4,true))<=1e6)) throw new Error('Invalid STL normal');
        facet([0,1,2].map(i => [0,1,2].map(j => dv.getFloat32(off + i*12 + j*4, true))));
      }
    } else {
      // Refuse incomplete binary payloads; ASCII must obey the full facet grammar.
      // Read one facet at a time. A solid name consumes the rest of its own line.
      // Accept multiple named solids and arbitrary whitespace within a complete facet.
      const text = new TextDecoder('utf-8', {fatal:true}).decode(buffer);
      let inside = false, count = 0, tokens = [];
      for (const match of text.matchAll(/[^\r\n]+/g)) {
        const line = match[0].trim();
        if (!line) continue;
        if (/^solid(?:\s|$)/i.test(line)) {
          if (inside) throw Error('Nested solid');
          inside = true; count = 0;
          continue;
        }
        if (/^end\s*solid(?:\s|$)/i.test(line)) {
          if (!inside || !count || tokens.length) throw Error('Incomplete solid');
          inside = false;
          continue;
        }
        if (!inside) throw Error('Expected solid');
        for (const word of line.matchAll(/\S+/g)) {
          tokens.push(word[0].toLowerCase());
          if (tokens.length < 21) continue;
          if (tokens[0] !== 'facet' || tokens[1] !== 'normal' || tokens[5] !== 'outer' ||
              tokens[6] !== 'loop' || tokens[7] !== 'vertex' || tokens[11] !== 'vertex' ||
              tokens[15] !== 'vertex' || tokens[19] !== 'endloop' || tokens[20] !== 'endfacet')
            throw Error('Invalid facet');
          tokens.slice(2,5).forEach(number);
          const vertices = [8,12,16].map(i => tokens.slice(i,i+3).map(number));
          facet(vertices);
          count++;
          tokens = [];
        }
      }
      if (inside || !count) throw Error('Incomplete STL');
    }
    if (!triples.length) throw new Error('Empty STL');
    var mesh=dedupe(triples);
    if (mesh.verts.length > MESH_LIMITS.vertices) throw new Error('STL vertex limit');
    return mesh;
  }
  function parseOBJ(text) {
    /* Permit valid polygon and relative-index exports, but never measure a partial
     * import as if it were the original file. */
    var mesh = readOBJ(text, {strict: false});
    if (mesh.discarded) throw new Error('incomplete mesh');
    for (const face of mesh.faces) {
      const [a,b,c] = face.map(i => mesh.points[i]);
      const u = b.map((n,i) => n-a[i]), v = c.map((n,i) => n-a[i]);
      if (!(Math.hypot(u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]) > 0))
        throw new Error('Degenerate OBJ face');
    }
    return { verts: mesh.points, tris: mesh.faces };
  }

  /* One mesh at a time, and the newest request wins. Every read carries the generation it
     started in; a read whose generation is no longer current is dropped without touching the
     page, and the read itself is aborted when a reset or another file takes over. Without
     this, pressing Reset while a large STL was still being read let that file land after the
     reset and write its measurements into the panel, downloadable, for a computation the
     person had already cancelled. */
  var meshGen = 0, pending = null, failed = false;
  /* Measurements can only be exported for a mesh the person loaded. The example is
     always on the page, so before this the button was live on a fresh page and gave
     a file of example numbers with nothing on screen saying so. A read in flight
     closes both downloads, because the inputs are changing. */
  function syncDownloads(busy) {
    var real = window.atlasProCAD.meshName && window.atlasProCAD.meshName() !== 'example';
    var exp = document.getElementById('pc-export');
    var svg = document.getElementById('pc-svg');
    if (exp) { if (busy || failed || !real) exp.setAttribute('disabled', ''); else exp.removeAttribute('disabled'); }
    var why = document.getElementById('pc-export-why');
    if (why) why.hidden = Boolean(real && !failed);
    if (svg) { if (busy || failed) svg.setAttribute('disabled', ''); else svg.removeAttribute('disabled'); }
  }
  function downloads(on) { syncDownloads(!on); }
  // Cancel old readers outside the load result handler.
  function abortReader() {
    if (pending) { try { pending.abort(); } catch (e) {} pending = null; }
  }
  function cancelPending() {
    meshGen++;
    window.atlasProCAD.invalidateExports();
    var wasPending = !!pending;
    abortReader();
    if (wasPending) { failed=true; window.atlasProCAD.example(); input.value=''; }
    downloads(true);
  }
  window.atlasProCAD.cancelPending = cancelPending;

  /* A refusal is a sentence the person has to be able to act on. "That file could not be read"
     says nothing about why, what this page accepts, or what to do next, so the parser's own
     reason is carried out here and the accepted formats and the next step sit beside it.

     On a refusal the page does not fall back to the example. Whatever is on screen stays exactly
     as it was - the last file that loaded, with its own name and its own numbers - because a
     summary that keeps one file's name over another file's measurements is the defect this
     replaces. The sentence says which file the numbers on the page belong to, so the two halves
     can never come from different files. */
  function failLoad(reason, name) {
    failed=true; window.atlasProCAD.invalidateExports(); input.value='';
    var sw=document.getElementById('pc-scale-warn'); if(sw){sw.textContent='';sw.hidden=true;}
    downloads(true);
    var shown = (window.atlasProCAD.meshName && window.atlasProCAD.meshName()) || 'example';
    say(failWords(name, reason, shown), true);
  }
  /* Every word here comes from the copy table, in all eight languages, like the rest of the page:
     a person who has just been told their file did not load should not be handed a paragraph in a
     language they were not reading. The code branches on nothing but which pieces it has - the
     name, the size limit, and what is on screen now. */
  function fillCopy(s, map) {
    return String(s == null ? '' : s).replace(/\{(\w+)\}/g, function (m, k) { return map[k] == null ? '' : String(map[k]); });
  }
  function failWords(name, reason, shown) {
    var mb = Math.round(MESH_LIMITS.source / (1024 * 1024));
    var example = !shown || shown === 'example';
    var shownWords = example ? word('example_name', 'example crown mesh') : shown;
    var out = fillCopy(word('badfile', '{name} could not be read. This page reads OBJ and STL files up to {mb} MB. Export the file from your design software as OBJ or binary STL and try again. The measurements on the page are still {shown}.'), { name: name || '', mb: mb, shown: shownWords });
    if (reason) out += ' ' + fillCopy(word('badfile_reason', 'The reader gave this reason: {why}.'), { why: reason });
    return out;
  }

  function load(file) {
    var gen = ++meshGen;
    failed=false; window.atlasProCAD.invalidateExports();
    /* A read in flight means the inputs are changing, so neither download is offered until
       the page knows which mesh the numbers belong to. */
    downloads(false);
    abortReader();
    if (!/\.(obj|stl)$/i.test(file.name)) { failLoad(word('badfile_ext', 'It is not an OBJ or STL file.'), file.name); return; }
    if (!file.size) { failLoad(word('badfile_empty', 'The file is empty.'), file.name); return; }
    if (file.size > MESH_LIMITS.source) { failLoad(fillCopy(word('badfile_big', 'The file is larger than {mb} MB.'), { mb: Math.round(MESH_LIMITS.source / (1024 * 1024)) }), file.name); return; }
    var reader = new FileReader();
    pending = reader;
    reader.onload = function () {
      if (gen !== meshGen) return;   /* cancelled by a reset or by a newer file */
      pending = null;
      try {
        var mesh = /\.obj$/i.test(file.name) ? parseOBJ(String(reader.result)) : parseSTL(reader.result);
        if (!mesh.tris.length || !mesh.verts.length) throw new Error('empty');
        /* a successful load must clear an earlier failure, or a rendered mesh sits under a
           red error left by the file before it */
        say('');
        window.atlasProCAD.apply(mesh.verts, mesh.tris, file.name);
        window.atlasProCAD.draw();
        scaleWarning();
        say(String(t.loaded || '{name}: {n} triangles').replace('{name}', file.name)
          .replace('{n}', mesh.tris.length.toLocaleString('en-US'))
          .replace('{v}', mesh.verts.length.toLocaleString('en-US')));
        downloads(true);
        /* The person uploaded a mesh to see the numbers, so the panel holding them opens on a
           successful load. Collapsing it by hand afterwards still works, and the summary line
           stays, so the structure is legible either way. */
        var adv = document.querySelector('details.adv');
        if (adv) adv.open = true;
      } catch (e) {
        failLoad(e && e.message ? e.message : '', file && file.name);
      }
    };
    reader.onerror = function () {
      if (gen !== meshGen) return;
      pending = null;
      failLoad();
    };
    if (/\.obj$/i.test(file.name)) reader.readAsText(file); else reader.readAsArrayBuffer(file);
  }

  input.addEventListener('change', function () {
    if (input.files && input.files[0]) load(input.files[0]);
  });
  syncDownloads(false);
  var ex = document.getElementById('pc-example');
  if (ex) ex.addEventListener('click', function () {
    /* back to the example means the file that was being read is no longer wanted */
    if (window.atlasProCAD.cancelPending) window.atlasProCAD.cancelPending();
    window.atlasProCAD.example();
    failed=false;
    syncDownloads(false);
    say(t.example || 'Example mesh restored.');
    input.value = '';
  });
})();

// Registered parallel projections only. The source of truth is the user's
// corresponding landmarks, never a predicted surface or a learned prior.
function triangulateLandmark(views, points) {
  if (![2,3].includes(views.length) || points.length !== views.length) throw Error('views');
  let cc=0, ss=0, cs=0, cu=0, su=0, y=0;
  const rows=views.map(({width,height,angle,scale},i)=>{
    const [x,v]=points[i];
    if (![width,height,angle,scale,x,v].every(Number.isFinite) ||
        width<1 || height<1 || x<0 || x>=width || v<0 || v>=height ||
        angle < -180 || angle > 180 || scale<=0 || scale>100) throw Error('calibration');
    const a=angle*Math.PI/180, c=Math.cos(a), s=Math.sin(a);
    const u=(x-width/2)*scale, h=(height/2-v)*scale;
    cc+=c*c; ss+=s*s; cs+=c*s; cu+=c*u; su+=s*u; y+=h;
    return {c,s,u,h,scale};
  });
  // Small eigenvalue ratio flags coincident, opposite and near-parallel rays.
  const det=cc*ss-cs*cs;
  if (det/(rows.length**2)<0.0075) throw Error('geometry');
  const x=(ss*cu-cs*su)/det, z=(cc*su-cs*cu)/det;
  y/=rows.length;
  const errorPx=Math.max(...rows.map(r=>Math.hypot(x*r.c+z*r.s-r.u,y-r.h)/r.scale));
  if (![x,y,z,errorPx].every(Number.isFinite) || errorPx>3) throw Error('alignment');
  return {xyz:[x,y,z],errorPx};
}

function measureRegions(views, regions) {
  if (!regions.length) throw Error('empty');
  return regions.map(({type,id,a,b})=>{
    const start=triangulateLandmark(views,a), end=triangulateLandmark(views,b);
    const delta=end.xyz.map((v,k)=>v-start.xyz[k]);
    const length=Math.hypot(...delta);
    if (!(length>0)) throw Error('zero');
    return {type,id,start,end,delta,length};
  });
}

function mountProjectionLab(host) {
  const ar=document.documentElement.lang==='ar';
  const t=(en,arabic)=>ar?arabic:en;
  function add(parent,tag,label='',cls=''){
    const e=document.createElement(tag);
    e.textContent=label;
    if(cls)e.className=cls;
    parent.append(e);
    return e;
  }
  function button(parent,label,fn){
    const b=add(parent,'button',label,'btn small ghost');
    b.type='button'; b.onclick=fn; return b;
  }
  function field(parent,label,type,value){
    const wrapper=add(parent,'label',label+' ');
    const e=add(wrapper,'input'); e.type=type;
    if(type==='number'){e.step='any';e.value=value;e.style.width='7em';}
    else e.style.maxWidth='100%';
    return e;
  }
  const box=document.createElement('details');
  host.before(box);
  box.className='tool';
  add(box,'summary',t('Multi-region 3D landmarks · 2 or 3 views','قياسات ثلاثية الأبعاد لعدة أسنان أو عظام · صورتين أو تلاتة'));
  add(box,'p',t('Research only. Use anonymous, registered parallel projections with a shared centre, vertical axis and known rotation about Y. Ordinary perspective X-rays, unregistered images and inferred angles are unsuitable. This plots marked segments only. It cannot recover surfaces or verify calibration.','للبحث فقط. استخدم صور إسقاط متوازٍ من غير بيانات شخصية، بنفس المركز والمحور الرأسي وزوايا دوران معلومة حول Y. الأشعة العادية ذات المنظور والصور غير المحاذية والزوايا التقديرية غير مناسبة. العرض للخطوط اللي بتحددها فقط، ومش بيستنتج السطح أو يتأكد من المعايرة.'),'hint');
  add(box,'p',t('Local PNG/JPEG only. Enter each angle and model units per pixel. Mark A then B on each view for the same region, in the same order. Repeat for more regions. Changing any image or calibration clears all marks.','ملفات PNG أو JPEG محلية. اكتب الزاوية ووحدات النموذج لكل بكسل. علّم A ثم B لنفس المنطقة بنفس الترتيب في كل صورة. كرر لأي عدد من المناطق. تغيير الصورة أو المعايرة يمسح كل العلامات.'),'fine');
  const actions=add(box,'div','','actions');
  button(actions,t('Try 3-view example','جرّب مثال بثلاث صور'),demo);
  const third=button(actions,t('Add third view','ضيف صورة تالتة'),()=>reset(3));
  button(actions,t('Clear & start over','امسح وابدأ من جديد'),()=>reset(2));
  const panels=add(box,'div');
  panels.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:12px';
  const controls=add(box,'div','','actions');
  const kind=add(controls,'select');
  kind.setAttribute('aria-label',t('Region type','نوع المنطقة'));
  add(kind,'option',t('Tooth','سن')).value='tooth';
  add(kind,'option',t('Bone','عظمة')).value='bone';
  const number=field(controls,t('Region number','رقم المنطقة'),'number',1);
  number.min='1';number.step='1';
  button(controls,t('Add segment','أضف القياس'),save);
  button(controls,t('Undo last segment','الغِ آخر قياس'),()=>{regions.pop();clearDraft();render();});
  const status=add(box,'p','','status');
  status.setAttribute('role','status');
  const out=add(box,'div');
  let views=[],regions=[],epoch=0;
  function clearDraft(){for(const v of views)v.points=[];status.textContent='';}
  function invalidate(){
    regions=[]; clearDraft(); render();
  }
  function reset(n){
    for(const v of views)v.img?.close?.();epoch++;views=[];regions=[];panels.replaceChildren();
    third.hidden=n===3;status.textContent='';number.value=1;kind.value='tooth';
    for(let i=0;i<n;i++){
      const wrap=add(panels,'div');
      wrap.style.minWidth='0';
      const file=field(wrap,t('View ','صورة ')+(i+1),'file');
      file.accept='image/png,image/jpeg';
      const config=add(wrap,'div','','actions');
      const angle=field(config,t('Angle °','زاوية °'),'number','');
      const scale=field(config,t('Units/px','وحدة/بكسل'),'number','');
      const canvas=add(wrap,'canvas');canvas.hidden=true;
      canvas.style.cssText='width:100%;height:auto;cursor:crosshair';
      canvas.setAttribute('aria-label',t('Mark A and B on view ','حدد A و B في الصورة ')+(i+1));
      const undo=button(wrap,t('Clear marks','امسح النقط'),()=>{v.points=[];render();});
      const v={canvas,angle,scale,file,undo,points:[],seq:0};
      views.push(v);
      angle.oninput=scale.oninput=invalidate;
      file.onchange=async()=>{
        const key=++v.seq, gen=epoch, f=file.files[0];
        // Never carry example frames or their calibration into a user session.
        if (views.some(item=>item.synthetic)) {
          for (const item of views) {
            item.synthetic=false;item.img=null;item.canvas.hidden=true;
            item.canvas.width=1;item.angle.value='';item.scale.value='';
          }
        }
        v.angle.value='';v.scale.value='';
        v.img?.close?.();v.img=null;canvas.hidden=true;canvas.width=1;invalidate();
        if(!f)return;
        try{
          if(!['image/jpeg','image/png'].includes(f.type)||f.size>20*1024*1024)throw Error();
          const img=await createImageBitmap(f);
          if(key!==v.seq||gen!==epoch){img.close();return;}
          if(img.width*img.height>6000000||Math.min(img.width,img.height)<64){img.close();throw Error();}
          attach(v,img);render();
        }catch{
          if(key===v.seq&&gen===epoch)status.textContent=t('Check PNG/JPEG, 64 px minimum each side, 6 MP and 20 MiB maximum.','راجع الملف. الحد الأدنى 64 بكسل للجانب والأقصى 6 ميجابكسل و20 ميبيبايت.');
        }
      };
      canvas.onclick=e=>{
        if(!v.img||v.points.length===2)return;
        const r=canvas.getBoundingClientRect();
        v.points.push([(e.clientX-r.left)*canvas.width/r.width,(e.clientY-r.top)*canvas.height/r.height]);
        status.textContent='';render();
      };
    }
    render();
  }
  function attach(v,img){
    v.img=img;v.canvas.width=img.width;v.canvas.height=img.height;v.canvas.hidden=false;
  }
  const calibration=()=>views.map(v=>({width:v.canvas.width,height:v.canvas.height,angle:v.angle.valueAsNumber,scale:v.scale.valueAsNumber}));
  function save(){
    if(views.some(v=>!v.img||v.points.length!==2)||!Number.isSafeInteger(number.valueAsNumber)||number.valueAsNumber<1){
      status.textContent=t('Choose a positive region number and mark A and B in every view.','اختار رقم موجب للمنطقة وحدد النقطتين في كل صورة.');return;
    }
    const region={type:kind.value,id:number.valueAsNumber,a:views.map(v=>v.points[0]),b:views.map(v=>v.points[1])};
    try{measureRegions(calibration(),[region]);}
    catch{
      status.textContent=t('Check positive scales, separated angles, distinct points and registration. Maximum reprojection discrepancy is 3 px.','راجع المقياس الموجب وتباعد الزوايا واختلاف النقطتين ومحاذاة الصور. أقصى فرق لإعادة الإسقاط 3 بكسل.');return;
    }
    regions.push(region);clearDraft();number.stepUp();render();
  }
  function render(){
    out.replaceChildren();
    for(const [i,v] of views.entries()){
      v.undo.disabled=!v.points.length;
      if(!v.img)continue;
      const ctx=v.canvas.getContext('2d'),k=v.canvas.width/300;
      ctx.drawImage(v.img,0,0);ctx.font='bold '+14*k+'px sans-serif';
      ctx.direction='ltr';ctx.lineWidth=2*k;
      function mark(points,label,color){
        ctx.strokeStyle=ctx.fillStyle=color;
        ctx.beginPath();
        for(const [j,[x,y]] of points.entries()){
          if(j)ctx.lineTo(x,y);else ctx.moveTo(x,y);
          ctx.fillRect(x-3*k,y-3*k,6*k,6*k);
          ctx.fillText(label+(j?'B':'A'),x+5*k,y-4*k);
        }
        ctx.stroke();
      }
      for(const r of regions)mark([r.a[i],r.b[i]],String(r.id),'#00efcd');
      mark(v.points,'','#ffae25');
    }
    if(!regions.length)return;
    const setup=calibration(),measurements=measureRegions(setup,regions);
    const spin=field(out,t('Rotate 3D','تدوير المجسم'),'range');spin.min=-180;spin.max=180;spin.value=25;
    const chart=add(out,'canvas');chart.width=640;chart.height=340;
    chart.style.cssText='display:block;max-width:100%;height:auto';
    chart.setAttribute('aria-label',t('3D segments in model units','القياسات ثلاثية الأبعاد بوحدات النموذج'));
    const radius=Math.max(...measurements.flatMap(m=>[Math.hypot(...m.start.xyz),Math.hypot(...m.end.xyz)]));
    spin.oninput=()=>{
      const ctx=chart.getContext('2d'),theta=spin.value*Math.PI/180;
      ctx.fillStyle='#112936';ctx.fillRect(0,0,640,340);
      ctx.direction='ltr';ctx.font='18px sans-serif';ctx.lineWidth=4;
      for(const m of measurements){
        ctx.fillStyle=ctx.strokeStyle=m.type==='bone'?'#ffae25':'#00efcd';
        ctx.beginPath();
        for(const [j,{xyz:[x,y,z]}] of [m.start,m.end].entries()){
          const u=320+145*(x*Math.cos(theta)+z*Math.sin(theta))/radius,v=170-145*y/radius;
          if(j)ctx.lineTo(u,v);else {ctx.moveTo(u,v);ctx.fillText(String(m.id),u+6,v);}
          ctx.fillRect(u-4,v-4,8,8);
        }
        ctx.stroke();
      }
    };
    spin.oninput();
    add(out,'p',t('Model units · maximum reprojection discrepancy is a consistency check, not an accuracy estimate.','وحدات النموذج · فرق إعادة الإسقاط بيفحص الاتساق فقط ومش مقياس للدقة.'),'fine');
    const list=add(out,'ol');
    for(const m of measurements){
      const label=m.type==='bone'?t('Bone','عظمة'):t('Tooth','سن');
      add(list,'li',label+' '+m.id+' · '+t('Length ','الطول ')+m.length.toPrecision(5)+' · ΔXYZ ('+m.delta.map(x=>x.toPrecision(4)).join(', ')+') · '+Math.max(m.start.errorPx,m.end.errorPx).toFixed(2)+' px');
    }
    button(out,t('Export coordinates (JSON)','نزّل الإحداثيات (JSON)'),()=>{
      const payload={method:'registered-parallel-y-v1',use:'research only',units:'model',views:setup,regions,measurements};
      const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));
      const a=document.createElement('a');a.href=url;a.download='procad-landmarks.json';a.click();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
    });
  }
  function demo(){
    reset(3);
    const fixtures=[['tooth',11,[-36,22,-12],[-30,-14,-8]],['tooth',12,[-12,20,-6],[-10,-18,-2]],['bone',1,[10,24,18],[53,-24,4]]];
    for(const [i,v] of views.entries()){
      v.angle.value=[-35,0,45][i];v.scale.value=0.5;
      const img=document.createElement('canvas');img.width=360;img.height=240;
      const ctx=img.getContext('2d');ctx.fillStyle='#243846';ctx.fillRect(0,0,360,240);
      ctx.strokeStyle='#8a9da8';ctx.lineWidth=23;ctx.lineCap='round';
      const theta=v.angle.value*Math.PI/180;
      const project=([x,y,z])=>[180+2*(x*Math.cos(theta)+z*Math.sin(theta)),120-2*y];
      for(const [j,[type,id,a,b]] of fixtures.entries()){
        if(!i)regions.push({type,id,a:[],b:[]});
        const p=project(a),q=project(b);regions[j].a.push(p);regions[j].b.push(q);
        ctx.beginPath();ctx.moveTo(...p);ctx.lineTo(...q);ctx.stroke();
      }
      v.synthetic=true;attach(v,img);
    }
    render();status.textContent=t('Synthetic example · 2 teeth and 1 bone','مثال افتراضي · سنتين وعظمة');
  }
  reset(2);
}
if(typeof document!=='undefined' && ['ar','en'].includes(document.documentElement?.lang)){
  const host=document.getElementById('pc-inspector');
  if(host?.before)mountProjectionLab(host);
}

// Scalar NRRD in acquisition-grid coordinates. Never copy metadata, patient
// coordinates or the source filename to the derived model.
async function readGridVolume(buffer) {
  const bytes=new Uint8Array(buffer);
  if(bytes.length>134283264)throw Error('size');
  const header=new TextDecoder('latin1').decode(bytes.subarray(0,65536));
  const end=/\r?\n\r?\n/.exec(header);
  if(!end)throw Error('header');
  const lines=header.slice(0,end.index).split(/\r?\n/);
  if(!/^NRRD000[1-5]$/.test(lines.shift()))throw Error('format');
  const f=Object.create(null);
  for(const line of lines){
    if(line.startsWith('#')||line.includes(':='))continue;
    const sep=line.indexOf(':');
    const key=line.slice(0,sep).trim().toLowerCase().replace(/\s+/g,'');
    if(sep<1||key in f)throw Error('header');
    f[key]=line.slice(sep+1).trim().toLowerCase();
  }
  if(f.dimension!=='3'||'datafile' in f||Number(f.byteskip||0)!==0||Number(f.lineskip||0)!==0||
     (f.kinds&&!/^(?:domain|space)(?:\s+(?:domain|space)){2}$/.test(f.kinds)))throw Error('format');
  const size=(f.sizes||'').split(/\s+/).map(Number);
  const count=size.reduce((a,b)=>a*b,1);
  if(size.length!==3||!size.every(n=>Number.isInteger(n)&&n>=2&&n<=2048)||count>67108864)throw Error('size');
  let step;
  if(f.spacedirections){
    const tuples=f.spacedirections.match(/\([^()]+\)/g)||[];
    if(tuples.length!==3||tuples.join(' ')!==f.spacedirections.replace(/\s+/g,' ')||f.spacings)throw Error('axes');
    const vectors=tuples.map(s=>s.slice(1,-1).split(',').map(x=>x.trim()?Number(x):NaN));
    if(vectors.some(v=>v.length!==3))throw Error('axes');
    step=vectors.map(v=>Math.hypot(...v));
    for(let i=0;i<3;i++)for(let j=0;j<i;j++){
      const dot=vectors[i].reduce((sum,x,k)=>sum+x*vectors[j][k],0);
      if(Math.abs(dot)>step[i]*step[j]*1e-5)throw Error('axes');
    }
  }else step=(f.spacings||'').split(/\s+/).map(Number);
  if(step.length!==3||!step.every(n=>n>=0.00001&&n<=1000))throw Error('axes');
  if(f.spaceunits&&!/^"mm"\s+"mm"\s+"mm"$/.test(f.spaceunits))throw Error('units');
  const type=f.type||'';
  const u8=/^(uchar|unsigned char|uint8|uint8_t)$/.test(type);
  const u16=/^(ushort|unsigned short(?: int)?|uint16|uint16_t)$/.test(type);
  if(!u8&&!u16&&!/^(short(?: int)?|signed short(?: int)?|int16|int16_t)$/.test(type))throw Error('type');
  if(!u8&&!['little','big'].includes(f.endian))throw Error('endian');
  const expected=count*(u8?1:2);
  let body=bytes.subarray(end.index+end[0].length);
  if(['gzip','gz'].includes(f.encoding)){
    if(typeof DecompressionStream==='undefined')throw Error('gzip');
    const reader=new Blob([body]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
    const raw=new Uint8Array(expected);
    let offset=0;
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      if(offset+value.length>expected){await reader.cancel();throw Error('length');}
      raw.set(value,offset);offset+=value.length;
    }
    if(offset!==expected)throw Error('length');
    body=raw;
  }else if(f.encoding!=='raw')throw Error('encoding');
  if(body.length!==expected)throw Error('length');
  const samples=u8?body:u16?new Uint16Array(count):new Int16Array(count);
  const data=new DataView(body.buffer,body.byteOffset,body.length);
  let min=Infinity,max=-Infinity;
  for(let i=0;i<count;i++){
    if(!u8)samples[i]=u16?data.getUint16(i*2,f.endian==='little'):data.getInt16(i*2,f.endian==='little');
    if(samples[i]<min)min=samples[i];
    if(samples[i]>max)max=samples[i];
  }
  if(min===max)throw Error('constant');
  return {size,step,samples,min,max,mm:f.spaceunits!==undefined};
}

// Keep statistics at source resolution. Each surface block represents ANY
// selected voxel inside it. Partial edge blocks retain their true extents.
function gridSurface({size,step,samples,min,max},level,stride) {
  if(!Number.isInteger(level)||level<=min||level>max||!Number.isInteger(stride)||stride<1||stride>128)throw Error('range');
  const [w,h,d]=size;
  const dims=size.map(n=>Math.ceil(n/stride)),[nx,ny,nz]=dims;
  const mask=new Uint8Array(nx*ny*nz);
  let occupied=0,edge=false,index=0;
  const lo=[w,h,d],hi=[0,0,0];
  for(let z=0;z<d;z++)for(let y=0;y<h;y++){
    const base=nx*(Math.floor(y/stride)+ny*Math.floor(z/stride));
    for(let x=0;x<w;x++,index++){
      if(samples[index]<level)continue;
      occupied++;mask[base+Math.floor(x/stride)]=1;
      if(!x||!y||!z||x===w-1||y===h-1||z===d-1)edge=true;
      lo[0]=Math.min(lo[0],x);lo[1]=Math.min(lo[1],y);lo[2]=Math.min(lo[2],z);
      hi[0]=Math.max(hi[0],x+1);hi[1]=Math.max(hi[1],y+1);hi[2]=Math.max(hi[2],z+1);
    }
  }
  if(!occupied)throw Error('empty');
  const vertices=[],faces=[],ids=new Map();
  function vertex(p){
    const key=p[0]+(nx+1)*(p[1]+(ny+1)*p[2]);
    if(!ids.has(key)){
      ids.set(key,vertices.length);
      vertices.push(p.map((v,i)=>Math.min(v*stride,size[i])*step[i]));
    }
    return ids.get(key);
  }
  const inc=[1,nx,nx*ny];
  for(let i=0;i<mask.length;i++){
    if(!mask[i])continue;
    const cell=[i%nx,Math.floor(i/nx)%ny,Math.floor(i/(nx*ny))];
    for(let axis=0;axis<3;axis++)for(const sign of [-1,1]){
      if(cell[axis]+sign>=0&&cell[axis]+sign<dims[axis]&&mask[i+sign*inc[axis]])continue;
      if(faces.length>=45000)throw Error('detail');
      const p=cell.slice(),a=(axis+1)%3,b=(axis+2)%3;
      if(sign>0)p[axis]++;
      const quad=[vertex(p)];p[a]++;quad.push(vertex(p));p[b]++;quad.push(vertex(p));p[a]--;quad.push(vertex(p));
      if(sign<0)quad.reverse();
      faces.push(quad);
    }
  }
  return {vertices,faces,edge,occupied,level,stride,volume:occupied*step[0]*step[1]*step[2],extent:hi.map((x,i)=>(x-lo[i])*step[i])};
}

function gridOBJ(mesh,mm){
  const lines=['# Research voxel preview only. Local grid axes. No patient orientation or origin.',
    '# '+(mm?'mm':'grid units')+' threshold '+mesh.level+' max-pool stride '+mesh.stride+' touches-boundary '+mesh.edge];
  for(const v of mesh.vertices)lines.push('v '+v.map(n=>Number(n.toPrecision(12))).join(' '));
  for(const [a,b,c,d] of mesh.faces)lines.push('f '+[a+1,b+1,c+1].join(' '),'f '+[a+1,c+1,d+1].join(' '));
  return lines.join('\n')+'\n';
}

function mountGridLab(host){
  const t=(en,ar)=>document.documentElement.lang==='ar'?ar:en;
  function add(parent,tag,label=''){
    const e=document.createElement(tag);e.textContent=label;parent.append(e);return e;
  }
  function input(parent,label,type){
    const e=add(add(parent,'label',label+' '),'input');e.type=type;e.style.maxWidth='100%';return e;
  }
  function action(parent,label,fn){
    const e=add(parent,'button',label);e.type='button';e.className='btn small ghost';e.onclick=fn;return e;
  }
  const panel=document.createElement('details');panel.className='tool';host.before(panel);
  add(panel,'summary',t('Volume to 3D · inspect a CT / CBCT grid','من حجم الأشعة إلى مجسم ثلاثي الأبعاد · CT / CBCT'));
  add(panel,'p',t('Research only. Use an anonymous single-file NRRD volume, raw or gzip, 8-bit unsigned or 16-bit integer, with orthogonal spacing. Local processing only. Check the scale independently. No tissue identification, diagnosis or milling.','للبحث فقط. استخدم ملف NRRD واحد مجهول الهوية، خام أو gzip، بقيم صحيحة 8 بت غير موقعة أو 16 بت، ومحاور متعامدة بمقياس معلوم. المعالجة محلية. راجع المقياس بشكل مستقل. مش لتحديد الأنسجة أو التشخيص أو التفريز.'));
  const file=input(panel,t('Open volume','افتح ملف حجم الأشعة'),'file');file.accept='.nrrd';
  const message=add(panel,'p');message.setAttribute('role','status');
  const stage=add(panel,'div');
  let epoch=0;
  function clear(){epoch++;stage.replaceChildren();message.textContent='';}
  action(panel,t('Clear volume','امسح الحجم'),()=>{clear();file.value='';});
  action(panel,t('Try synthetic ring and two solids','جرّب حلقة وجسمين افتراضيين'),()=>{
    clear();file.value='';
    const samples=new Uint8Array(64*64*48);
    for(let i=0;i<samples.length;i++){
      const x=i%64-32,y=Math.floor(i/64)%64-32,z=Math.floor(i/4096)-24;
      if(Math.abs(Math.hypot(x,y)-23)<3&&Math.abs(z)<6)samples[i]=120;
      if(Math.hypot(Math.abs(x)-9,y)<5&&Math.abs(z)<15)samples[i]=240;
    }
    message.textContent=t('Synthetic geometry','مجسم افتراضي');
    show({size:[64,64,48],step:[0.5,0.5,0.8],min:0,max:240,samples,mm:false});
  });
  file.onchange=async()=>{
    clear();const id=epoch,f=file.files[0];if(!f)return;
    message.textContent=t('Reading locally…','جاري القراءة محليًا…');
    try{
      if(f.size>134283264)throw Error('size');
      const volume=await readGridVolume(await f.arrayBuffer());
      if(id!==epoch)return;
      message.textContent='';show(volume);
    }catch(err){
      if(id!==epoch)return;
      stage.replaceChildren();
      message.textContent=err.message==='size'?t('Crop to at most 64 Mi voxels, 2048 per axis and 128 MiB of data.','اقتص الحجم لحد 64 مليون فوكسل تقريبًا، 2048 لكل محور و128 ميبيبايت بيانات.'):
        t('Check NRRD encoding, scalar values, orthogonal spacing and units (mm or unspecified).','راجع ترميز NRRD وقيم البكسلات والتباعد المتعامد والوحدات (مم أو غير محددة).');
    }
  };
  function show(volume){inspect(volume,stage);}
  mountHull(host,{add,input,action,t,inspect});
  function inspect(volume,stage){
    const {size,step,min,max,samples,mm}=volume,[w,h,d]=size,units=mm?'mm':t('grid units','وحدات الشبكة');
    add(stage,'p',size.join(' × ')+' · '+t('Spacing ','التباعد ')+step.map(x=>Number(x.toPrecision(6))).join(' × ')+' '+units);
    add(stage,'p',t('Threshold selects all voxels at or above the value. Statistics use original voxels. The preview and OBJ keep each block containing any selected voxel. Larger blocks can merge objects or fill gaps. Local grid axes only.','العتبة بتختار كل فوكسل بقيمة مساوية أو أعلى. الأرقام من الحجم الأصلي. المعاينة وملف OBJ بيحتفظوا بكل كتلة فيها فوكسل مختار، فتكبير الكتلة ممكن يدمج أجسام أو يملأ فراغات. المحاور محلية فقط.'));
    const config=add(stage,'div');config.className='actions';
    const level=input(config,t('Threshold','العتبة'),'number');level.min=min+1;level.max=max;level.value=Math.ceil((max+min)/2);
    if(volume.hull)level.parentElement.hidden=true;
    const stride=input(config,t('Block width in voxels','عرض الكتلة بالفوكسل'),'number');stride.min=1;stride.max=128;stride.value=Math.ceil(Math.max(...size)/64);
    const slice=input(config,t('Slice','الشريحة'),'range');slice.min=0;slice.max=d-1;slice.value=Math.floor(d/2);
    const tools=add(stage,'div');tools.className='actions';
    action(tools,t('Build 3D','كوّن المجسم'),build);
    const result=add(stage,'p');result.setAttribute('role','status');
    const images=add(stage,'div');images.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:8px';
    const source=add(images,'canvas'),view=add(images,'canvas');
    source.width=w;source.height=h;view.width=view.height=480;
    for(const c of [source,view])c.style.cssText='width:100%;height:auto;max-height:480px;object-fit:contain';
    source.setAttribute('aria-label',t('Original slice with mask overlay','الشريحة الأصلية والتحديد'));
    view.setAttribute('aria-label',t('Thresholded surface','سطح الحجم المحدد'));
    const nav=add(stage,'div');nav.className='actions';
    const yaw=input(nav,t('Rotate','لف'),'range'),tilt=input(nav,t('Tilt','ميل'),'range');
    yaw.min=-180;yaw.max=180;yaw.value=32;tilt.min=-90;tilt.max=90;tilt.value=22;
    let mesh=null;
    action(nav,t('Download preview OBJ','نزّل المعاينة OBJ'),()=>{
      if(!mesh)return;
      const note=volume.hull?'# Perspective silhouette approximation only. Not anatomical imaging or fabrication data.\n':'';
      const url=URL.createObjectURL(new Blob([note,gridOBJ(mesh,mm)],{type:'text/plain'}));
      const a=document.createElement('a');a.href=url;a.download='research-grid.obj';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
    });
    function drawSlice(){
      const ctx=source.getContext('2d'),image=ctx.createImageData(w,h),z=Number(slice.value);
      slice.setAttribute('aria-valuetext',(z+1)+' / '+d);
      for(let i=0;i<w*h;i++){
        const v=samples[i+z*w*h],gray=(v-min)*255/(max-min);
        image.data[4*i]=v>=level.valueAsNumber?gray*0.35:gray;
        image.data[4*i+1]=gray;image.data[4*i+2]=gray;image.data[4*i+3]=255;
      }
      ctx.putImageData(image,0,0);
    }
    function rotate(){
      if(!mesh)return;
      const ctx=view.getContext('2d'),half=size.map((n,i)=>n*step[i]/2),s=216/Math.hypot(...half);
      const a=yaw.value*Math.PI/180,b=tilt.value*Math.PI/180;
      const ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);
      const pts=mesh.vertices.map(([x,y,z])=>{
        x-=half[0];y-=half[1];z-=half[2];
        const u=x*ca-y*sa,v=x*sa+y*ca;
        return [240+s*u,240-s*(z*cb-v*sb),v*cb+z*sb];
      });
      ctx.fillStyle='#112936';ctx.fillRect(0,0,480,480);
      const polygons=[];
      for(const face of mesh.faces){
        const [p,q,r,u]=face.map(i=>pts[i]);
        const cross=(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
        if(cross<=0)continue;
        polygons.push({p,q,r,u,depth:(p[2]+r[2])/2,light:Math.min(85,38+Math.sqrt(cross)*3)});
      }
      polygons.sort((p,q)=>p.depth-q.depth);
      for(const {p,q,r,u,light} of polygons){
        ctx.fillStyle=ctx.strokeStyle='hsl(171 56% '+light+'%)';ctx.lineWidth=0.65;
        ctx.beginPath();ctx.moveTo(p[0],p[1]);ctx.lineTo(q[0],q[1]);ctx.lineTo(r[0],r[1]);ctx.lineTo(u[0],u[1]);ctx.closePath();ctx.fill();ctx.stroke();
      }
    }
    function reset(){
      mesh=null;nav.hidden=view.hidden=true;result.textContent='';drawSlice();
    }
    function build(){
      reset();
      try{
        mesh=gridSurface(volume,level.valueAsNumber,stride.valueAsNumber);
        result.textContent=t('Selected voxels ','عدد الفوكسلات المحددة ')+mesh.occupied+' · '+Number(mesh.volume.toPrecision(7))+' '+units+'³ · '+t('Bounds ','الأبعاد ')+mesh.extent.map(n=>Number(n.toPrecision(6))).join(' × ')+' '+units+' · '+mesh.faces.length*2+' △'+(mesh.edge?t(' · Touches scan edge, possibly incomplete.',' · بيلمس حافة الأشعة، ممكن يكون غير مكتمل.'):'');
        nav.hidden=view.hidden=false;rotate();
      }catch(err){
        result.textContent=err.message==='detail'?t('Increase block width for a lighter surface or crop the volume.','كبّر عرض الكتلة أو اقتص الحجم.'):t('Check threshold and integer block width.','راجع العتبة وعرض الكتلة الصحيح.');
      }
    }
    level.oninput=stride.oninput=reset;slice.oninput=drawSlice;yaw.oninput=tilt.oninput=rotate;
    build();
  }
}
if(typeof document!=='undefined'&&['ar','en'].includes(document.documentElement?.lang)){
  const host=document.getElementById('pc-inspector');
  if(host?.before)mountGridLab(host);
}

// Intersect perspective silhouette cones separately for each corresponding
// outline before combining the regions. This avoids mixing unrelated teeth
// across views. Common vertical detector axis, centred principal point.
function perspectiveHull(views,side,n=64) {
  if(![2,3].includes(views.length)||!Number.isFinite(side)||side<1||side>1000||
     !Number.isInteger(n)||n<8||n>96)throw Error('geometry');
  const count=views[0].outlines.length;
  if(!count||count>64)throw Error('outlines');
  const cameras=views.map(({angle,sod,sdd,pitch,width,height,outlines})=>{
    if(![angle,sod,sdd,pitch,width,height].every(Number.isFinite)||Math.abs(angle)>180||
        pitch<=0||pitch>10||sod<=side/Math.SQRT2||sdd-sod<=side/Math.SQRT2||
        sdd>10000||width<=0||height<=0||outlines.length!==count)throw Error('geometry');
    for(const points of outlines){
      if(points.length<3||points.length>256||points.some(([x,y])=>![x,y].every(Number.isFinite)||x<0||x>=width||y<0||y>=height))throw Error('outlines');
      let area=0;
      for(let i=0;i<points.length;i++){
        const [x,y]=points[i],[u,v]=points[(i+1)%points.length];
        area+=x*v-y*u;
      }
      if(Math.abs(area)<8)throw Error('outlines');
    }
    const a=angle*Math.PI/180;
    return {c:Math.cos(a),s:Math.sin(a),f:sdd/pitch,sod,cx:width/2,cy:height/2,outlines};
  });
  if(!cameras.some(a=>cameras.some(b=>Math.abs(a.c*b.s-a.s*b.c)>0.17)))throw Error('parallel');
  const samples=new Uint8Array(n**3),step=side/n;
  const hits=new Uint32Array(count);
  // At fixed x,z every projected column has constant u and monotonically
  // decreasing v. Rasterize polygon intervals once per column.
  for(let z=0;z<n;z++)for(let x=0;x<n;x++){
    const X=(x+0.5)*step-side/2,Z=(z+0.5)*step-side/2;
    const columns=cameras.map(cam=>{
      const k=cam.f/(cam.sod-X*cam.s+Z*cam.c);
      return {cam,k,u:cam.cx+k*(X*cam.c+Z*cam.s)};
    });
    for(let r=0;r<count;r++){
      let intervals=[[0,n]];
      for(const {cam,k,u} of columns){
        const poly=cam.outlines[r],cuts=[];
        for(let i=0,j=poly.length-1;i<poly.length;j=i++){
          const [a,b]=poly[j],[c,d]=poly[i];
          if((a>u)!==(c>u)){
            const v=b+(d-b)*(u-a)/(c-a);
            cuts.push(Math.ceil(((cam.cy-v)/k+side/2)/step-0.5));
          }
        }
        cuts.sort((a,b)=>a-b);
        const next=[];
        for(let i=0;i+1<cuts.length;i+=2)for(const [lo,hi] of intervals){
          const start=Math.max(lo,cuts[i]),end=Math.min(hi,cuts[i+1]);
          if(start<end)next.push([start,end]);
        }
        intervals=next;if(!intervals.length)break;
      }
      for(const [lo,hi] of intervals)for(let y=lo;y<hi;y++){
        samples[x+n*(y+n*z)]=1;hits[r]++;
      }
    }
  }
  if(hits.some(x=>!x))throw Error('empty');
  return {samples,step:[step,step,step],size:[n,n,n],min:0,max:1,mm:true,hull:true,hits};
}

function mountHull(host,{add,input,action,t,inspect}){
  const panel=document.createElement('details');panel.className='tool';host.before(panel);
  add(panel,'summary',t('2–3 calibrated X-rays · 3D silhouette model','مجسم من حدود المناطق في صورتين أو تلاتة أشعة بمعايرة'));
  add(panel,'p',t('Research approximation only. Use anonymous, uncropped, distortion-corrected perspective views with a common fixed centre, centred beam, aligned vertical axes and square pixels. Enter measured source-to-centre (SOD), source-to-detector (SDD), detector pixel pitch and rotation about Y. Never guess these values.','تقريب بحثي فقط. استخدم صور أشعة مجهولة الهوية، كاملة ومصححة التشوه، بمركز ثابت وشعاع مركزي ومحاور رأسية متحاذية وبكسلات مربعة. أدخل المسافة المقاسة من المصدر للمركز SOD وللكاشف SDD وحجم بكسل الكاشف وزاوية الدوران حول Y. متخمنش القيم.'));
  add(panel,'p',t('Click around the same tooth or bone in every view, then save the outlines. Repeat per region. The 64³ grid encloses matching silhouettes. Overlaps, cavities and hidden anatomy cannot be resolved. Dimensions describe the model only. No diagnosis, treatment planning or fabrication.','حدد بالنقر حدود نفس السن أو العظمة في كل صورة واحفظ المنطقة. كرر لكل منطقة. شبكة 64³ بتقرب الحجم من تقاطع الحدود. التداخلات والتجاويف والتفاصيل المخفية غير محسومة. الأبعاد للمجسم فقط. غير مناسب للتشخيص أو التخطيط أو التصنيع.'));
  const side=input(panel,t('Grid side (mm)','ضلع الشبكة (مم)'),'number');
  const buttons=add(panel,'div');buttons.className='actions';
  action(buttons,t('Reset to 2 views','ابدأ بصورتين'),()=>reset(2));
  action(buttons,t('Reset to 3 views','ابدأ بتلات صور'),()=>reset(3));
  const group=add(panel,'div');
  group.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,235px),1fr));gap:10px';
  const actions=add(panel,'div');actions.className='actions';
  const status=add(panel,'p');status.setAttribute('role','status');
  const output=add(panel,'div');
  let views=[],epoch=0;
  function invalidate(){output.replaceChildren();status.textContent=t('Saved regions ','المناطق المحفوظة ')+(views[0]?.outlines.length||0);}
  side.oninput=invalidate;
  function repaint(v){
    if(!v.img)return;
    const ctx=v.canvas.getContext('2d');
    ctx.drawImage(v.img,0,0);
    const k=v.canvas.width/300;
    for(const [i,points] of [...v.outlines,v.draft].entries()){
      if(!points.length)continue;
      ctx.fillStyle=ctx.strokeStyle=i===v.outlines.length?'#ffc12f':'#00efcd';
      ctx.beginPath();ctx.lineWidth=2*k;
      for(const [x,y] of points){ctx.lineTo(x,y);ctx.fillRect(x-2*k,y-2*k,4*k,4*k);}
      ctx.closePath();ctx.stroke();ctx.font='bold '+15*k+'px sans-serif';ctx.fillText(String(i+1),...points[0]);
    }
  }
  function reset(n){
    epoch++;
    for(const v of views)v.img?.close?.();
    views=[];group.replaceChildren();side.value='';
    for(let i=0;i<n;i++){
      const box=add(group,'div');box.style.minWidth='0';
      const file=input(box,t('View ','صورة ')+(i+1),'file');file.accept='image/png,image/jpeg';
      const fields=add(box,'div');fields.className='actions';
      const v={outlines:[],draft:[],seq:0};views.push(v);
      for(const [key,title] of [['angle','°'],['sod','SOD mm'],['sdd','SDD mm'],['pitch','mm/px']]){
        const f=input(fields,title,'number');f.step='any';f.style.width='6em';f.oninput=invalidate;v[key]=f;
      }
      const canvas=v.canvas=add(box,'canvas');canvas.hidden=true;canvas.style.cssText='width:100%;height:auto;cursor:crosshair';
      canvas.setAttribute('aria-label',t('Trace outline ','ارسم الحدود ')+(i+1));
      action(box,t('Undo point','تراجع عن نقطة'),()=>{v.draft.pop();invalidate();repaint(v);});
      canvas.onclick=e=>{
        if(!v.img||v.draft.length>=256)return;
        const b=canvas.getBoundingClientRect();
        v.draft.push([(e.clientX-b.left)*canvas.width/b.width,(e.clientY-b.top)*canvas.height/b.height]);
        invalidate();repaint(v);
      };
      file.onchange=async()=>{
        const gen=epoch,seq=++v.seq,f=file.files[0];
        v.img?.close?.();v.img=null;canvas.hidden=true;canvas.width=1;
        for(const key of ['angle','sod','sdd','pitch'])v[key].value='';
        for(const item of views){item.outlines=[];item.draft=[];repaint(item);}
        invalidate();if(!f)return;
        try{
          if(!['image/png','image/jpeg'].includes(f.type)||f.size>20*1024*1024)throw Error();
          const img=await createImageBitmap(f);
          if(gen!==epoch||seq!==v.seq){img.close();return;}
          if(img.width*img.height>6000000||Math.min(img.width,img.height)<64){img.close();throw Error();}
          v.img=img;canvas.width=img.width;canvas.height=img.height;canvas.hidden=false;repaint(v);
        }catch{
          if(gen===epoch&&seq===v.seq)status.textContent=t('Use PNG/JPEG, 64 px minimum, up to 6 MP and 20 MiB.','استخدم PNG أو JPEG، أقل ضلع 64 بكسل، بحد أقصى 6 ميجابكسل و20 ميبيبايت.');
        }
      };
    }
    invalidate();
  }
  action(actions,t('Save region','احفظ المنطقة'),()=>{
    if(views.some(v=>v.draft.length<3||v.outlines.length>=64)){
      status.textContent=t('Mark 3–256 points per view. Up to 64 regions.','حدد من 3 إلى 256 نقطة لكل صورة وبحد أقصى 64 منطقة.');return;
    }
    for(const v of views){v.outlines.push(v.draft);v.draft=[];repaint(v);}invalidate();
  });
  action(actions,t('Undo region','الغِ المنطقة'),()=>{
    for(const v of views){v.outlines.pop();v.draft=[];repaint(v);}invalidate();
  });
  action(actions,t('Intersect silhouettes','احسب تقاطع الحدود'),()=>{
    invalidate();
    try{
      if(views.some(v=>v.draft.length))throw Error('outlines');
      const volume=perspectiveHull(views.map(v=>({
        angle:v.angle.valueAsNumber,sod:v.sod.valueAsNumber,sdd:v.sdd.valueAsNumber,pitch:v.pitch.valueAsNumber,
        width:v.canvas.width,height:v.canvas.height,outlines:v.outlines
      })),side.valueAsNumber);
      inspect(volume,output);
    }catch(err){
      output.replaceChildren();
      status.textContent=err.message==='empty'?t('No common volume in one or more regions. Check alignment and grid size.','منطقة أو أكتر مفيش ليها حجم مشترك. راجع المحاذاة وحجم الشبكة.'):
        t('Check saved outlines, grid size, camera distances and distinct viewing angles.','راجع حفظ الحدود وحجم الشبكة ومسافات التصوير واختلاف الزوايا.');
    }
  });
  reset(2);
}
