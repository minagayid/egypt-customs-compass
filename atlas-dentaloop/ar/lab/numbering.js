/* Deterministic tooth numbering. Mirrors procad-core/src/dental.rs (tooth_from_fdi, tooth_from_universal). No model, no network. */
(function (root) {
  'use strict';
  function fromFdi(fdi) {
    if (!Number.isInteger(fdi)) return null;
    var q = Math.floor(fdi / 10), p = fdi % 10, primary;
    if (q >= 1 && q <= 4 && p >= 1 && p <= 8) primary = false;
    else if (q >= 5 && q <= 8 && p >= 1 && p <= 5) primary = true;
    else return null;
    var upper = q === 1 || q === 2 || q === 5 || q === 6;
    var kind = p <= 2 ? 'incisor' : p === 3 ? 'canine' : (!primary && p <= 5) ? 'premolar' : 'molar';
    var universal = null, letter = null;
    if (q === 1) universal = 19 - fdi; else if (q === 2) universal = fdi - 12;
    else if (q === 3) universal = 55 - fdi; else if (q === 4) universal = fdi - 16;
    else letter = ({5: 'EDCBA', 6: 'FGHIJ', 7: 'ONMLK', 8: 'PQRST'})[q].charAt(p - 1);
    var side = ({1: 'UR', 2: 'UL', 3: 'LL', 4: 'LR', 5: 'UR', 6: 'UL', 7: 'LL', 8: 'LR'})[q];
    return { fdi: fdi, universal: universal, letter: letter,
             palmer: side + (primary ? 'ABCDE'.charAt(p - 1) : p),
             primary: primary, arch: upper ? 'upper' : 'lower', kind: kind, side: side, position: p };
  }
  function fromUniversal(n) {
    var fdi;
    if (n >= 1 && n <= 8) fdi = 19 - n; else if (n >= 9 && n <= 16) fdi = n + 12;
    else if (n >= 17 && n <= 24) fdi = 55 - n; else if (n >= 25 && n <= 32) fdi = n + 16; else return null;
    return fromFdi(fdi);
  }
  function fromLetter(c) {
    c = String(c).toUpperCase();
    var m = {5: 'EDCBA', 6: 'FGHIJ', 7: 'ONMLK', 8: 'PQRST'};
    for (var q in m) { var i = m[q].indexOf(c); if (i >= 0) return fromFdi(Number(q) * 10 + i + 1); }
    return null;
  }
  /* Digits typed in Arabic-Indic (U+0660-0669) or Extended Arabic-Indic (U+06F0-06F9) mean the
     same numbers as ASCII. An Arabic keyboard produces them by default, so a tooth typed as 55
     is tooth 55 and must not be refused. Only the digits are normalised; letters are untouched. */
  function normalizeDigits(s) {
    return String(s).replace(/[\u0660-\u0669]/g, function (c) { return String(c.charCodeAt(0) - 0x0660); })
                    .replace(/[\u06F0-\u06F9]/g, function (c) { return String(c.charCodeAt(0) - 0x06F0); });
  }
  function fromPalmer(s) {
    /* Palmer letters are the primary dentition, A to E within the quadrant: A is the central
       incisor and E the second primary molar. A letter outside A-E is refused rather than read
       as a Universal letter, because the two systems number the primary teeth in opposite
       directions and guessing one is how a wrong tooth gets treated. */
    var m = /^(UR|UL|LL|LR)\s*([1-8A-E])$/i.exec(normalizeDigits(s).trim());
    if (!m) return null;
    var side = m[1].toUpperCase(), x = m[2].toUpperCase();
    if (/[1-8]/.test(x)) return fromFdi(({UR: 1, UL: 2, LL: 3, LR: 4})[side] * 10 + Number(x));
    return fromFdi(({UR: 5, UL: 6, LL: 7, LR: 8})[side] * 10 + ('ABCDE'.indexOf(x) + 1));
  }
  /* system: 'fdi' | 'universal' | 'palmer'. Universal also accepts a primary letter A-T. */
  function parse(system, text) {
    text = normalizeDigits(text).trim();
    if (!text) return null;
    if (system === 'fdi') return /^\d{2}$/.test(text) ? fromFdi(Number(text)) : null;
    if (system === 'universal') return /^\d{1,2}$/.test(text) ? fromUniversal(Number(text)) : (/^[A-Ta-t]$/.test(text) ? fromLetter(text) : null);
    if (system === 'palmer') return fromPalmer(text);
    return null;
  }
  var ORDER = { upper: [18,17,16,15,14,13,12,11,21,22,23,24,25,26,27,28], lower: [48,47,46,45,44,43,42,41,31,32,33,34,35,36,37,38],
    upperP: [55,54,53,52,51,61,62,63,64,65], lowerP: [85,84,83,82,81,71,72,73,74,75] };
  var api = { fromFdi: fromFdi, fromUniversal: fromUniversal, fromLetter: fromLetter, fromPalmer: fromPalmer, parse: parse, ORDER: ORDER };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.DentaNumbering = api;
})(typeof self !== 'undefined' ? self : this);

/* ---- DentaLoop crown studio, appended: no markup change needed on the lab page ---- */
/* classic script: loaded by a page whose tag is not type="module",
   so three.js is pulled in with a dynamic import instead. */
/* Atlas Workbench — crown studio.
   Drop-in replacement for /site/anatomy-gallery.js (ProCAD) and
   /dentaloop/assets/anatomy-v1.js (DentaLoop). The gallery slot becomes a crown
   workflow: a prepared-tooth scan goes in, a crown shell comes out, with the
   numbers and a downloadable STL.

   Geometry, not a picture: the scan's surface is offset along its own normals
   (cement gap for the inner surface, gap + wall for the outer), the two surfaces
   are stitched at the margin loop, and every number below is measured from the
   mesh that results. */

let THREE = null;


/* ---------------- copy ---------------- */
const COPY = {
  en: {
    open: 'Open your scan (.stl)', example: 'Use the worked example', scan: 'Show scan',
    gap: 'Cement gap', thick: 'Wall thickness', tilt: 'Insertion tilt',
    out: 'Crown, measured from the design',
    height: 'Crown height', md: 'Mesio-distal width', bl: 'Bucco-lingual width',
    vol: 'Crown material', area: 'Outer surface', margin: 'Margin perimeter', noMargin: 'no open margin ring in this scan',
    under: 'Undercut on the insertion axis', wall: 'Nominal wall',
    type: 'Tooth', auto: 'Auto', molar: 'Molar', premolar: 'Premolar', anterior: 'Anterior',
    mesial: 'Contact, mesial side', distal: 'Contact, distal side', noneNear: 'none in this scan',
    anatomy: 'Occlusal anatomy', generated: 'generated, not from the scan',
    licensed: 'Open the licensed scan (specimen 36, uncropped)',
    credit: 'Real prepared specimen, uncropped: tooth 36 with 35 and 37, so the numbers describe the whole strip. He et al. 2026, figshare 34067511, CC BY 4.0.',
    dlwarn: 'This STL is a demonstration shape, not a manufacturing file. Do not mill it and do not use it on a patient.',
    dl: 'Download crown STL', loading: 'Reading the scan…', ready: 'Crown designed.',
    notSolid: 'This design does not close into a solid: a surface is missing or the mesh folds back on itself, so there is nothing to export.',
    tooBig: 'That file is larger than 64 MB. Export the prepared tooth alone rather than the whole arch, and try again.',
    failed: 'That file could not be read. Export the prepared tooth as STL or OBJ and try again.',
    none: 'No scan yet. Open one, or use the worked example.',
    label: 'Prepared tooth with the designed crown',
    fine: 'Worked example is a generated prepared molar, not a patient scan. Crop a full-arch scan to the prepared tooth first. Educational geometry, not a clinical design.',
    hint: 'Drag to rotate · scroll or pinch to zoom · right-drag or two fingers to pan'
  },
  ar: {
    open: 'افتح السكان (.stl)', example: 'استخدم المثال', scan: 'إظهار السكان',
    gap: 'فراغ الإسمنت', thick: 'سُمك الجدار', tilt: 'ميل محور الإدخال',
    out: 'التاج، مقاس من التصميم',
    height: 'ارتفاع التاج', md: 'العرض الحوشي-اللساني', bl: 'العرض الدهليزي-اللساني',
    vol: 'مادة التاج', area: 'السطح الخارجي', margin: 'محيط خط الحافة', noMargin: 'لا توجد حافة مفتوحة في هذا السكان',
    under: 'التعشيق على محور الإدخال', wall: 'سُمك الجدار الاسمي',
    type: 'السن', auto: 'تلقائي', molar: 'ضرس', premolar: 'ضاحك', anterior: 'أمامي',
    mesial: 'التلامس من الجهة الحوشية', distal: 'التلامس من الجهة الوحشية', noneNear: 'لا يوجد في هذا السكان',
    anatomy: 'تشريح السطح الإطباقي', generated: 'مولَّد، وليس من السكان',
    licensed: 'افتح السكان المرخّص (عينة 36، غير مقصوصة)',
    credit: 'عينة حقيقية غير مقصوصة: السن 36 مع 35 و37، فالقياسات بتوصف الشريحة كلها. He et al. 2026، figshare 34067511، رخصة CC BY 4.0.',
    dlwarn: 'ملف STL ده شكل للعرض، مش ملف تصنيع. ما تفرمهوش وما تستخدمهوش على مريض.',
    dl: 'نزّل التاج STL', loading: 'جارٍ قراءة السكان…', ready: 'تم تصميم التاج.',
    notSolid: 'التصميم ده مش بيقفل جسم مصمت: في وش ناقص أو الشبكة بتترجع على نفسها، فمفيش حاجة تتنزّل.',
    tooBig: 'الملف أكبر من 64 ميجابايت. صدّر السن المحضّر وحده بدل الفك كامل، وحاول مرة أخرى.',
    failed: 'تعذّرت قراءة الملف. صدّر السن المحضّر بصيغة STL أو OBJ وحاول مرة أخرى.',
    none: 'لا يوجد سكان بعد. افتح ملفاً أو استخدم المثال.',
    label: 'سن محضّر مع التاج المصمم',
    fine: 'المثال سن محضّر مولَّد، وليس سكان مريض. اقتطع السن المحضّر من سكان الفك الكامل أولاً. هندسة تعليمية وليست تصميماً سريرياً.',
    hint: 'اسحب للتدوير · عجلة أو قرص للتكبير · زر أيمن أو إصبعان للتحريك'
  }
};
const lang = () => (document.documentElement.lang || 'en').toLowerCase();
const T = () => COPY[lang().startsWith('ar') ? 'ar' : 'en'];
// This page adds no strings of its own; the table and the accessor exist so this studio copy reads
// its strings the same way the landing-page copy does, which is what keeps the two bodies one.
const EXTRA = {};
const tx = (key) => { const full = lang(); const e = EXTRA[full] || EXTRA[full.split('-')[0]]; return (e && e[key]) || T()[key]; };
/* One numeral system on a page: the interface prints Latin digits, so the prose
   does too. Mina's call on 17 December, made for the customs page and true of
   every page here, since every one of them shows Latin digits in its controls. */
const arDigits = () => false;
const fmt = (v, d = 1) => Number(v).toLocaleString(arDigits() ? 'ar-EG' : 'en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
/* A number and its unit are one left-to-right run: bdi dir=ltr keeps "7.3 mm" from reading
   "mm 7.3" inside an Arabic paragraph. */
function putValue(el, text) {
  el.textContent = '';
  const run = document.createElement('bdi');
  run.setAttribute('dir', 'ltr');
  run.textContent = text;
  el.appendChild(run);
}

/* ---------------- mesh helpers ---------------- */
function vertexNormals(pos, idx) {
  const n = new Float32Array(pos.length);
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    const ax = pos[b] - pos[a], ay = pos[b + 1] - pos[a + 1], az = pos[b + 2] - pos[a + 2];
    const bx = pos[c] - pos[a], by = pos[c + 1] - pos[a + 1], bz = pos[c + 2] - pos[a + 2];
    const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    n[a] += nx; n[a + 1] += ny; n[a + 2] += nz;
    n[b] += nx; n[b + 1] += ny; n[b + 2] += nz;
    n[c] += nx; n[c + 1] += ny; n[c + 2] += nz;
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
    n[i] /= l; n[i + 1] /= l; n[i + 2] /= l;
  }
  return n;
}
function offset(pos, nor, amt) {
  const out = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 3) {
    out[i] = pos[i] + nor[i] * amt;
    out[i + 1] = pos[i + 1] + nor[i + 1] * amt;
    out[i + 2] = pos[i + 2] + nor[i + 2] * amt;
  }
  return out;
}
function signedVolume(pos, idx) {
  let v = 0;
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    v += (pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1])
      - pos[a + 1] * (pos[b] * pos[c + 2] - pos[b + 2] * pos[c])
      + pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c])) / 6;
  }
  return v;
}
function orientOutward(data) {
  if (signedVolume(data.pos, data.idx) < 0) {
    const idx = new Uint32Array(data.idx.length);
    for (let i = 0; i < data.idx.length; i += 3) {
      idx[i] = data.idx[i]; idx[i + 1] = data.idx[i + 2]; idx[i + 2] = data.idx[i + 1];
    }
    return { pos: data.pos, idx };
  }
  return data;
}
function components(pos, idx) {
  const n = pos.length / 3;
  const parent = new Int32Array(n); for (let i = 0; i < n; i++) parent[i] = i;
  const find = (a) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
  const join = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent[rb] = ra; };
  for (let i = 0; i < idx.length; i += 3) { join(idx[i], idx[i + 1]); join(idx[i], idx[i + 2]); }
  const groups = new Map();
  for (let i = 0; i < idx.length; i += 3) {
    const r = find(idx[i]);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r).push(idx[i], idx[i + 1], idx[i + 2]);
  }
  return [...groups.values()].map((tris) => new Uint32Array(tris));
}
function openBoundaryCount(idx) {
  const seen = new Map();
  for (let i = 0; i < idx.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const a = idx[i + k], b = idx[i + (k + 1) % 3];
      const key = a < b ? a + ':' + b : b + ':' + a;
      seen.set(key, (seen.get(key) || 0) + 1);
    }
  }
  let open = 0; for (const v of seen.values()) if (v === 1) open++;
  return open;
}
function splitPrep(pos, idx) {
  const parts = components(pos, idx);
  if (parts.length <= 1) return { prep: { pos, idx }, others: [] };
  const scored = parts.map((t) => ({ idx: t, open: openBoundaryCount(t), size: t.length }));
  // the prepared tooth is the one with an open margin ring; neighbours are closed
  // the prepared tooth is the biggest piece that still has an open margin ring;
  // a stray fragment with more open edges is not it
  const bySize = [...scored].sort((a, b) => b.size - a.size);
  const withMargin = bySize.filter((s) => s.open > 8);
  const pick = withMargin[0] || bySize[0];
  return { prep: { pos, idx: pick.idx }, others: scored.filter((s) => s !== pick).map((s) => s.idx) };
}
function boundaryLoops(idx) {
  const count = new Map(), next = new Map();
  for (let i = 0; i < idx.length; i += 3) {
    const t = [idx[i], idx[i + 1], idx[i + 2]];
    for (let k = 0; k < 3; k++) {
      const a = t[k], b = t[(k + 1) % 3];
      const key = a < b ? a + ':' + b : b + ':' + a;
      count.set(key, (count.get(key) || 0) + 1);
    }
  }
  for (let i = 0; i < idx.length; i += 3) {
    const t = [idx[i], idx[i + 1], idx[i + 2]];
    for (let k = 0; k < 3; k++) {
      const a = t[k], b = t[(k + 1) % 3];
      const key = a < b ? a + ':' + b : b + ':' + a;
      if (count.get(key) === 1) { if (!next.has(a)) next.set(a, []); next.get(a).push(b); }
    }
  }
  const loops = [], used = new Set();
  for (const start of next.keys()) {
    if (used.has(start)) continue;
    const loop = [start]; used.add(start);
    let cur = start, guard = 0;
    while (guard++ < 100000) {
      const outs = (next.get(cur) || []).filter((v) => !used.has(v));
      if (!outs.length) break;
      cur = outs[0]; used.add(cur); loop.push(cur);
    }
    if (loop.length > 2) loops.push(loop);
  }
  return loops;
}
function areaOf(pos, idx) {
  let a = 0;
  for (let i = 0; i < idx.length; i += 3) {
    const p = idx[i] * 3, q = idx[i + 1] * 3, r = idx[i + 2] * 3;
    const ux = pos[q] - pos[p], uy = pos[q + 1] - pos[p + 1], uz = pos[q + 2] - pos[p + 2];
    const vx = pos[r] - pos[p], vy = pos[r + 1] - pos[p + 1], vz = pos[r + 2] - pos[p + 2];
    a += 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
  }
  return a;
}
function enclosedVolume(pos, idx) {
  let v = 0;
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    v += (pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1])
      - pos[a + 1] * (pos[b] * pos[c + 2] - pos[b + 2] * pos[c])
      + pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c])) / 6;
  }
  return Math.abs(v);
}
function capLoops(pos, loops, reverse) {
  const tris = [];
  for (const loop of loops) {
    let cx = 0, cy = 0, cz = 0;
    for (const i of loop) { cx += pos[i * 3]; cy += pos[i * 3 + 1]; cz += pos[i * 3 + 2]; }
    cx /= loop.length; cy /= loop.length; cz /= loop.length;
    const centre = pos.length / 3;
    const grown = new Float32Array(pos.length + 3);
    grown.set(pos); grown[pos.length] = cx; grown[pos.length + 1] = cy; grown[pos.length + 2] = cz;
    void grown;
    for (let k = 0; k < loop.length; k++) {
      const a = loop[k], b = loop[(k + 1) % loop.length];
      if (reverse) tris.push(centre, b, a); else tris.push(centre, a, b);
    }
    return { centre, tris };
  }
  return { centre: -1, tris: [] };
}

/* ---------------- file readers ---------------- */
function parseSTL(buf) {
  const dv = new DataView(buf);
  const n = dv.getUint32(80, true);
  const looksBinary = 84 + n * 50 === buf.byteLength;
  if (looksBinary) {
    const pos = new Float32Array(n * 9);
    const idx = new Uint32Array(n * 3);
    let o = 84;
    for (let i = 0; i < n; i++) {
      o += 12;
      for (let k = 0; k < 9; k++) { pos[i * 9 + k] = dv.getFloat32(o, true); o += 4; }
      idx[i * 3] = i * 3; idx[i * 3 + 1] = i * 3 + 1; idx[i * 3 + 2] = i * 3 + 2;
      o += 2;
    }
    return { pos, idx };
  }
  const text = new TextDecoder().decode(buf);
  const verts = [], out = [];
  const re = /vertex\s+(-?[\d.eE+]+)\s+(-?[\d.eE+]+)\s+(-?[\d.eE+]+)/g;
  let m;
  while ((m = re.exec(text))) { verts.push(+m[1], +m[2], +m[3]); }
  for (let i = 0; i < verts.length; i++) out.push(verts[i]);
  const idx = new Uint32Array(out.length / 3);
  for (let i = 0; i < idx.length; i++) idx[i] = i;
  return { pos: new Float32Array(out), idx };
}
function parseOBJ(text) {
  const verts = [], idx = [];
  for (const line of text.split('\n')) {
    if (line.startsWith('v ')) { const p = line.trim().split(/\s+/); verts.push(+p[1], +p[2], +p[3]); }
    else if (line.startsWith('f ')) {
      const p = line.trim().split(/\s+/).slice(1).map((t) => parseInt(t.split('/')[0], 10) - 1);
      for (let k = 1; k + 1 < p.length; k++) idx.push(p[0], p[k], p[k + 1]);
    }
  }
  return { pos: new Float32Array(verts), idx: new Uint32Array(idx) };
}

/* ---------------- the worked example: a prepared molar ---------------- */
function exampleScan() {
  const N = 64, profile = [
    [5.40, 0.00], [5.00, 0.35], [4.85, 1.20], [4.70, 2.20], [4.55, 3.20],
    [4.40, 4.00], [3.30, 4.55], [2.20, 4.90], [1.10, 5.10], [0.00, 5.20]
  ];
  const pos = [], idx = [];
  const ring = (scale, ox, i, k, th) => {
    const [rr, z0] = profile[i];
    const outline = 1 + 0.10 * Math.cos(4 * th);
    const r = rr * outline * scale;
    let z = z0;
    if (i >= 6) {
      const f = 1 - rr / 4.4;
      z += 0.75 * Math.cos(4 * th) * f;
      z -= 0.55 * Math.exp(-Math.pow(rr / 1.1, 2));
    }
    pos.push(ox + r * Math.cos(th), z, r * Math.sin(th));
    void k;
  };
  // the prepared tooth: open at the margin, which is what marks it as the prep
  for (let i = 0; i < profile.length; i++) for (let k = 0; k < N; k++) ring(1, 0, i, k, (k / N) * Math.PI * 2);
  const at = (i, k) => i * N + (k % N);
  for (let i = 0; i + 1 < profile.length; i++) {
    for (let k = 0; k < N; k++) {
      const a = at(i, k), b = at(i, k + 1), c = at(i + 1, k + 1), d = at(i + 1, k);
      idx.push(a, b, c, a, c, d);
    }
  }
  // the two neighbours, closed solids, at contact distance from where the crown will sit
  for (const side of [-1, 1]) {
    const base = pos.length / 3;
    const cx = side * 11.75;
    for (let i = 0; i < profile.length; i++) for (let k = 0; k < N; k++) ring(0.94, cx, i, k, (k / N) * Math.PI * 2);
    const bot = pos.length / 3; pos.push(cx, -0.6, 0);
    const top = pos.length / 3; pos.push(cx, 5.5, 0);
    const A = (i, k) => base + i * N + (k % N);
    for (let i = 0; i + 1 < profile.length; i++) {
      for (let k = 0; k < N; k++) {
        const a = A(i, k), b = A(i, k + 1), c = A(i + 1, k + 1), d = A(i + 1, k);
        idx.push(a, b, c, a, c, d);
      }
    }
    for (let k = 0; k < N; k++) idx.push(bot, A(0, k + 1), A(0, k));
    for (let k = 0; k < N; k++) idx.push(top, A(profile.length - 1, k), A(profile.length - 1, k + 1));
  }
  return { pos: new Float32Array(pos), idx: new Uint32Array(idx) };
}

/* ---------------- crown from a scan ---------------- */
function smoothstep(a, b, x) { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

/* Occlusal anatomy is generated, not copied from the scan: the outer surface is
   lifted into cusps and dropped into the grooves between them, by tooth type, with
   a falloff that dies out before the shoulder so the margin stays exactly as the
   scan has it. */
function addAnatomy(outer, idx, kind) {
  const bb = new THREE.Box3().setFromBufferAttribute(new THREE.BufferAttribute(outer, 3));
  const y0 = bb.min.y, y1 = bb.max.y, R = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) / 2;
  const spec = kind === 'premolar' ? { cusps: 2, amp: 0.7, groove: 0.5, fossa: 0.45 }
    : kind === 'anterior' ? { cusps: 1, amp: 0.35, groove: 0.25, fossa: 0.2 }
      : { cusps: 4, amp: 0.95, groove: 0.62, fossa: 0.7 };
  const pos = new Float32Array(outer);
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], y = pos[i + 1], z = pos[i + 2];
    const t = (y - y0) / Math.max(0.001, y1 - y0);
    if (t <= 0.42) continue;
    const f = smoothstep(0.42, 0.96, t);
    const r = Math.hypot(x, z), th = Math.atan2(z, x);
    if (r < 0.02) continue;
    const cusp = spec.amp * Math.cos(spec.cusps * th) * f;
    const fossa = -spec.fossa * Math.exp(-Math.pow(r / (0.26 * R), 2)) * f;
    const ring = -spec.groove * Math.exp(-Math.pow((r - 0.62 * R) / (0.1 * R), 2)) * f;
    pos[i + 1] = y + cusp + fossa + ring;
  }
  void idx;
  return pos;
}

/* STL files are usually not indexed: every triangle carries its own three
   vertices, so the surface has no shared edges and nothing looks connected.
   Weld coincident vertices first, or every triangle becomes its own island. */
function weld(pos, idx, eps = 0.001) {
  const key = (i) => `${Math.round(pos[i] / eps)}:${Math.round(pos[i + 1] / eps)}:${Math.round(pos[i + 2] / eps)}`;
  const seen = new Map();
  const map = new Int32Array(pos.length / 3);
  const out = [];
  for (let v = 0; v < pos.length / 3; v++) {
    const i = v * 3, k = key(i);
    const hit = seen.get(k);
    if (hit === undefined) {
      const n = out.length / 3;
      seen.set(k, n);
      out.push(pos[i], pos[i + 1], pos[i + 2]);
      map[v] = n;
    } else map[v] = hit;
  }
  const nIdx = new Uint32Array(idx.length);
  for (let i = 0; i < idx.length; i++) nIdx[i] = map[idx[i]];
  return { pos: new Float32Array(out), idx: nIdx };
}

function compact(scan) {
  // the scan holds the neighbours too; the crown is built from the prepared tooth alone
  const map = new Int32Array(scan.pos.length / 3).fill(-1);
  let n = 0;
  for (let i = 0; i < scan.idx.length; i++) if (map[scan.idx[i]] === -1) map[scan.idx[i]] = n++;
  const pos = new Float32Array(n * 3);
  for (let v = 0; v < map.length; v++) {
    const to = map[v];
    if (to === -1) continue;
    pos[to * 3] = scan.pos[v * 3]; pos[to * 3 + 1] = scan.pos[v * 3 + 1]; pos[to * 3 + 2] = scan.pos[v * 3 + 2];
  }
  const idx = new Uint32Array(scan.idx.length);
  for (let i = 0; i < scan.idx.length; i++) idx[i] = map[scan.idx[i]];
  return { pos, idx };
}

function snapAxis(pos) {
  let cy = 0, n = 0;
  for (let i = 0; i < pos.length; i += 3) if (Math.hypot(pos[i], pos[i + 2]) < 0.05) { cy += pos[i + 1]; n++; }
  if (!n) return pos;
  cy /= n;
  for (let i = 0; i < pos.length; i += 3) if (Math.hypot(pos[i], pos[i + 2]) < 0.05) { pos[i] = 0; pos[i + 1] = cy; pos[i + 2] = 0; }
  return pos;
}
const FAN_CAP = 64;
function solidTopology(pos, idx) {
  const map = new Map(), canon = new Int32Array(pos.length / 3);
  for (let i = 0; i < pos.length / 3; i++) {
    const k = `${Math.round(pos[i * 3] * 1e4)}:${Math.round(pos[i * 3 + 1] * 1e4)}:${Math.round(pos[i * 3 + 2] * 1e4)}`;
    let c = map.get(k);
    if (c === undefined) { c = map.size; map.set(k, c); }
    canon[i] = c;
  }
  const tris = [];
  for (let i = 0; i < idx.length; i += 3) tris.push([canon[idx[i]], canon[idx[i + 1]], canon[idx[i + 2]]]);
  const use = new Map();
  for (const t of tris) {
    for (let k = 0; k < 3; k++) {
      const a = t[k], b = t[(k + 1) % 3];
      const key = a < b ? a + ':' + b : b + ':' + a;
      use.set(key, (use.get(key) || 0) + 1);
    }
  }
  let boundary = 0, overShared = 0;
  for (const n of use.values()) { if (n === 1) boundary++; else if (n > 2) overShared++; }

  /* A reversed duplicate is a fold: the same three vertices twice, wound opposite ways. Every
     edge still has two uses, so the edge pairing above says nothing about it, and a mill reads
     it as a wall of no thickness. */
  const byTriple = new Map();
  let reversed = 0;
  for (const t of tris) {
    const sorted = [...t].sort((x, y) => x - y).join(':');
    const order = t.join(':');
    const seen = byTriple.get(sorted);
    if (seen === undefined) byTriple.set(sorted, order);
    else if (seen !== order) reversed++;
  }

  /* The triangles around a vertex must form one closed ring. Two rings at one vertex are two
     shells joined at a point, which cannot be made; a ring that does not close is non-manifold
     in another way. Both pass the edge checks, so they are counted here. */
  const around = new Map();
  tris.forEach((t, n) => { for (const v of t) { if (!around.has(v)) around.set(v, []); around.get(v).push(n); } });
  let splitVertices = 0, openFans = 0, bigFans = 0;
  for (const [v, list] of around) {
    const parent = new Map(list.map((n) => [n, n]));
    const find = (n) => { while (parent.get(n) !== n) { parent.set(n, parent.get(parent.get(n))); n = parent.get(n); } return n; };
    /* Two triangles are neighbours at this vertex when they share an edge that runs through it.
       The edge is kept as a list: both of its triangles live in it, and the pair has to be
       visible from either side. */
    const edgeTo = new Map();
    const edgeOf = (t, n) => {
      const pairs = [];
      for (let k = 0; k < 3; k++) {
        const a = t[k], b = t[(k + 1) % 3];
        if (a === v && b !== v) pairs.push(b);
        else if (b === v && a !== v) pairs.push(a);
      }
      return pairs;
    };
    for (const n of list) {
      for (const other of edgeOf(tris[n], n)) {
        const key = v + ':' + other;
        if (!edgeTo.has(key)) edgeTo.set(key, []);
        edgeTo.get(key).push(n);
      }
    }
    for (const list2 of edgeTo.values()) if (list2.length === 2) parent.set(find(list2[0]), find(list2[1]));
    if (new Set(list.map(find)).size > 1) { splitVertices++; continue; }
    if (list.length > FAN_CAP) bigFans++;
    let broken = false;
    for (const n of list) {
      const neighbours = new Set();
      for (const other of edgeOf(tris[n], n)) for (const m of edgeTo.get(v + ':' + other)) if (m !== n) neighbours.add(m);
      if (neighbours.size !== 2) { broken = true; break; }
    }
    if (broken) openFans++;
  }
  return { boundary, overShared, reversed, splitVertices, openFans, bigFans, fanCap: FAN_CAP };
}

function buildCrown(scanIn, gap, wall, kind, others, fullPos) {
  const { pos, idx } = compact(scanIn);
  const nor = vertexNormals(pos, idx);
  const inner = snapAxis(offset(pos, nor, gap));
  const outer = snapAxis(addAnatomy(offset(pos, nor, gap + wall), idx, kind));
  const loops = boundaryLoops(idx);
  const margin = loops.reduce((s, loop) => {
    let p = 0;
    for (let k = 0; k < loop.length; k++) {
      const a = loop[k] * 3, b = loop[(k + 1) % loop.length] * 3;
      p += Math.hypot(pos[a] - pos[b], pos[a + 1] - pos[b + 1], pos[a + 2] - pos[b + 2]);
    }
    return s + p;
  }, 0);
  // closed volumes for the material number: each surface plus a fan cap at its margin loop
  const volOf = (surface, reverse) => {
    const capped = new Float32Array(surface.length + loops.length * 3);
    capped.set(surface);
    const tris = [];
    let cursor = surface.length / 3;
    for (const loop of loops) {
      let cx = 0, cy = 0, cz = 0;
      for (const i of loop) { cx += surface[i * 3]; cy += surface[i * 3 + 1]; cz += surface[i * 3 + 2]; }
      cx /= loop.length; cy /= loop.length; cz /= loop.length;
      capped[cursor * 3] = cx; capped[cursor * 3 + 1] = cy; capped[cursor * 3 + 2] = cz;
      for (let k = 0; k < loop.length; k++) {
        const a = loop[k], b = loop[(k + 1) % loop.length];
        if (reverse) tris.push(cursor, b, a); else tris.push(cursor, a, b);
      }
      cursor++;
    }
    const all = new Uint32Array(idx.length + tris.length);
    all.set(idx); all.set(tris, idx.length);
    return enclosedVolume(capped, all);
  };
  // Both surfaces are wound outward, so each is closed with a forward cap and the
  // material is the difference of the two enclosed solids.
  const vOuter = volOf(outer, false), vInner = volOf(inner, false);
  let crownVolume = Math.max(0, vOuter - vInner);

  // the solid to draw and to export: outer surface, inner surface reversed, rim at the margin
  const outPos = [], outIdx = [];
  const push = (src) => { const base = outPos.length / 3; for (let i = 0; i < src.length; i++) outPos.push(src[i]); return base; };
  const bo = push(outer), bi = push(inner);
  for (let i = 0; i < idx.length; i += 3) outIdx.push(bo + idx[i], bo + idx[i + 1], bo + idx[i + 2]);
  for (let i = 0; i < idx.length; i += 3) outIdx.push(bi + idx[i + 2], bi + idx[i + 1], bi + idx[i]);
  for (const loop of loops) {
    for (let k = 0; k < loop.length; k++) {
      const a = loop[k], b = loop[(k + 1) % loop.length];
      outIdx.push(bo + a, bi + a, bi + b, bo + a, bi + b, bo + b);
    }
  }
  // Snapping the apex leaves triangles that ran to the old ring points with no area. They are
  // not surface, they are the fan folding onto itself, and a file with them is closed but not
  // manifold. Dropping them changes no vertex.
  const keyOf = (v) => `${Math.round(outPos[v * 3] * 1e5)}:${Math.round(outPos[v * 3 + 1] * 1e5)}:${Math.round(outPos[v * 3 + 2] * 1e5)}`;
  const kept = [];
  for (let i = 0; i < outIdx.length; i += 3) {
    const ka = keyOf(outIdx[i]), kb = keyOf(outIdx[i + 1]), kc = keyOf(outIdx[i + 2]);
    if (ka === kb || kb === kc || ka === kc) continue;
    kept.push(outIdx[i], outIdx[i + 1], outIdx[i + 2]);
  }
  const solid = new Uint32Array(kept);
  // the material is measured from the file that is exported, one mesh and one number
  crownVolume = enclosedVolume(new Float32Array(outPos), solid);
  const topo = solidTopology(outPos, solid);
  // contacts: how close the designed crown comes to the rest of the scan
  let mesial = Infinity, distal = Infinity;
  if (others && others.length) {
    let cx = 0; for (let i = 0; i < pos.length; i += 3) cx += pos[i]; cx /= (pos.length / 3);
    const stride = Math.max(1, Math.floor(pos.length / 3 / 600));
    for (const t of others) {
      for (let j = 0; j < t.length; j += 3) {
        const v = t[j] * 3, vx = (fullPos || pos)[v], vy = (fullPos || pos)[v + 1], vz = (fullPos || pos)[v + 2];
        for (let i = 0; i < pos.length; i += 3 * stride) {
          const dx = outer[i] - vx, dy = outer[i + 1] - vy, dz = outer[i + 2] - vz;
          const d = Math.hypot(dx, dy, dz);
          if (outer[i] > cx) { if (d < distal) distal = d; } else if (d < mesial) mesial = d;
        }
      }
    }
  }
  return {
    pos: new Float32Array(outPos), idx: solid, mesial, distal,
    inner, outer, nor, loops,
    margin, crownVolume, area: areaOf(outer, idx),
    boundaryEdges: topo.boundary, overSharedEdges: topo.overShared,
    reversedFaces: topo.reversed, splitVertices: topo.splitVertices,
    openFans: topo.openFans, bigFans: topo.bigFans, fanCap: topo.fanCap,
    manifold: topo.boundary === 0 && topo.overShared === 0 && topo.reversed === 0 &&
      topo.splitVertices === 0 && topo.openFans === 0 && topo.bigFans === 0
  };
}

/* ---------------- STL out ---------------- */
function toSTL(pos, idx) {
  const nTri = idx.length / 3;
  const buf = new ArrayBuffer(84 + nTri * 50);
  const dv = new DataView(buf);
  /* The file travels away from the page, so the warning travels in it:
     bytes 0-79 of a binary STL are a free-form header every reader ignores. */
  const hdr = 'DentaLoop demonstration shape - NOT a manufacturing file - do not mill';
  for (let i = 0; i < Math.min(80, hdr.length); i++) dv.setUint8(i, hdr.charCodeAt(i));
  dv.setUint32(80, nTri, true);
  let o = 84;
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    dv.setFloat32(o, nx, true); dv.setFloat32(o + 4, ny, true); dv.setFloat32(o + 8, nz, true); o += 12;
    for (const v of [a, b, c]) {
      dv.setFloat32(o, pos[v], true); dv.setFloat32(o + 4, pos[v + 1], true); dv.setFloat32(o + 8, pos[v + 2], true); o += 12;
    }
    o += 2;
  }
  return buf;
}

/* ---------------- the slot ---------------- */
const CSS = `
.cs-wrap{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;min-width:0}
.cs-actions{display:flex;gap:8px;flex-wrap:wrap;min-width:0}
.cs-actions .btn{white-space:normal;text-align:start;max-width:100%}
.cs-stage{position:relative;min-width:0;border:1px solid var(--line,#e3e1d7);border-radius:16px;overflow:hidden;background:linear-gradient(180deg,#fff,#f6f5f0)}
.cs-stage canvas{display:block;width:100%;height:400px;cursor:grab;touch-action:none}
.cs-tag{position:absolute;inset-block-start:10px;inset-inline-start:12px;font-size:13px;font-weight:600;color:var(--muted,#5f6e66)}
.cs-tag b{color:var(--ink,#111d18)}
.cs-controls{display:flex;gap:14px;flex-wrap:wrap;align-items:center;font-size:14px;color:var(--muted,#5f6e66)}
.cs-controls label{display:flex;gap:8px;align-items:center}
.cs-controls input[type=range]{width:120px}
.cs-controls b{color:var(--ink,#111d18);font-variant-numeric:tabular-nums}
.cs-box{display:grid;grid-template-columns:minmax(0,1fr) auto;min-width:0;gap:4px 14px;margin:0;border:1px solid var(--line,#e3e1d7);border-radius:12px;padding:12px 14px;background:var(--surface,#fff)}
.cs-out{display:contents;margin:0}
.cs-out dt{color:var(--muted,#5f6e66);font-size:13.5px}
.cs-out dd{margin:0;text-align:end;font-weight:650;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.cs-cap{grid-column:1/-1;color:var(--muted,#5f6e66);font-size:12.5px}
.cs-fine{font-size:12.5px;color:var(--muted,#5f6e66);margin:0}
.cs-warn{margin:0;padding:9px 11px;border:1px solid #d9a3a3;border-left-width:4px;border-radius:8px;background:#fdf3f3;color:#7a1f1f;font-size:13px;font-weight:600;line-height:1.45}
.cs-status{font-size:13px;color:var(--muted,#5f6e66);min-height:18px;margin:0}
@media (max-width:520px){.cs-stage canvas{height:320px}.cs-controls input[type=range]{width:96px}}
`;

function mount(root) {
  if (!root || root.dataset.crownMounted) return;
  root.dataset.crownMounted = '1';
  const t = T();
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);

  const wrap = document.createElement('div'); wrap.className = 'cs-wrap';
  wrap.innerHTML = `
    <div class="cs-actions">
      <label class="btn small">${t.open}<input type="file" accept=".stl,.obj" hidden></label>
      <button class="btn ghost small" type="button" data-example>${t.example}</button>
      <button class="btn ghost small" type="button" data-licensed>${t.licensed}</button>
      <button class="btn ghost small" type="button" data-scan-toggle aria-pressed="true">${t.scan}</button>
    </div>
    <div class="cs-stage"><canvas role="img" aria-label="${t.label}"></canvas><span class="cs-tag" data-tag></span></div>
    <p class="cs-status" role="status" aria-live="polite">${t.none}</p>
    <div class="cs-controls">
      <label>${t.gap} <input type="range" data-gap min="0" max="100" step="5" value="30"><b data-gapv>30 µm</b></label>
      <label>${t.thick} <input type="range" data-thick min="60" max="200" step="5" value="120"><b data-thickv>1.20 mm</b></label>
      <label>${t.tilt} <input type="range" data-tilt min="-15" max="15" step="1" value="0"><b data-tiltv>0°</b></label>
      <label>${t.type} <select data-kind><option value="auto">${t.auto}</option><option value="molar">${t.molar}</option><option value="premolar">${t.premolar}</option><option value="anterior">${t.anterior}</option></select></label>
    </div>
    <div class="cs-box"><div class="cs-cap">${t.out}</div><dl class="cs-out"></dl></div>
    <div><button class="btn small" type="button" data-download disabled>${t.dl}</button></div>
    <p class="cs-warn" role="note">${t.dlwarn}</p>
    <p class="cs-fine">${t.fine}</p>
    <p class="cs-fine cs-credit"><a href="https://doi.org/10.6084/m9.figshare.34067511" rel="noopener">${t.credit}</a></p>`;
  root.replaceChildren(wrap);

  const canvas = wrap.querySelector('canvas');
  const tag = wrap.querySelector('[data-tag]');
  const status = wrap.querySelector('.cs-status');
  const out = wrap.querySelector('.cs-out');
  const dl = wrap.querySelector('[data-download]');
  const gapEl = wrap.querySelector('[data-gap]'), thickEl = wrap.querySelector('[data-thick]'), tiltEl = wrap.querySelector('[data-tilt]'), kindEl = wrap.querySelector('[data-kind]');
  const gapV = wrap.querySelector('[data-gapv]'), thickV = wrap.querySelector('[data-thickv]'), tiltV = wrap.querySelector('[data-tiltv]');

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  // Created up front here, so this is always true; it is written as a guard because the landing-page
  // copy of the studio builds its renderer lazily, and one body per function is what keeps the two
  // copies from drifting apart again (scripts/check-function-bodies.py enforces it).
  const draws = () => renderer !== null;
  const MAX_BYTES = 64 * 1024 * 1024;
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 4000);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8a80, 1.15));
  const key = new THREE.DirectionalLight(0xffffff, 1.5); key.position.set(1.2, 2.4, 1.6); scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 0.5); fill.position.set(-1.4, 1.0, -1.2); scene.add(fill);

  const scanMat = new THREE.MeshStandardMaterial({ color: 0xcfc4b2, roughness: 0.85, metalness: 0, transparent: true, opacity: 0.45, side: THREE.DoubleSide });
  const crownMat = new THREE.MeshStandardMaterial({ color: 0xf3f1e9, roughness: 0.32, metalness: 0.05, side: THREE.DoubleSide, flatShading: false });

  const scanGroup = new THREE.Group(), crownGroup = new THREE.Group();
  scene.add(scanGroup, crownGroup);
  let scanMesh = null, crownMesh = null, scanData = null, prepData = null, fullPos = null, others = [], crownData = null;
  let baseZ = 0;

  const view = { theta: 0.7, phi: 1.15, dist: 40, factor: 1, target: new THREE.Vector3() };
  const home = { theta: 0.7, phi: 1.15, dist: 40, target: new THREE.Vector3() };
  function apply() {
    const d = view.dist * view.factor, sp = Math.sin(view.phi);
    camera.position.set(view.target.x + d * sp * Math.sin(view.theta), view.target.y + d * Math.cos(view.phi), view.target.z + d * sp * Math.cos(view.theta));
    camera.up.set(0, 1, 0); camera.lookAt(view.target);
    if (draws()) renderer.render(scene, camera);
  }
  function resize() {
    const w = canvas.clientWidth || 600, h = canvas.clientHeight || 400;
    if (draws()) renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); apply();
  }
  if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas);
  window.addEventListener('resize', resize);

  let drag = null;
  canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); drag = { id: e.pointerId, x: e.clientX, y: e.clientY, pan: e.button === 2 || e.button === 1 || e.shiftKey }; canvas.focus({ preventScroll: true }); });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
    if (drag.pan) {
      const k = view.dist * view.factor / (canvas.clientHeight || 400) * 0.9;
      const right = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0);
      const up = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 1);
      view.target.addScaledVector(right, -dx * k).addScaledVector(up, dy * k);
    } else {
      view.theta -= dx * 0.0075;
      view.phi = Math.max(0.05, Math.min(Math.PI - 0.05, view.phi - dy * 0.0075));
    }
    apply();
  });
  const endDrag = (e) => { if (drag && e.pointerId === drag.id) drag = null; };
  canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); view.factor = Math.min(2.4, Math.max(0.55, view.factor * Math.exp(e.deltaY * 0.0012))); apply(); }, { passive: false });
  canvas.addEventListener('keydown', (e) => {
    const k = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, -0.15], ArrowDown: [0, 0.15] }[e.key];
    if (k) { e.preventDefault(); view.theta += k[0]; view.phi = Math.max(0.05, Math.min(Math.PI - 0.05, view.phi + k[1])); apply(); }
    else if (e.key === '+' || e.key === '=') { e.preventDefault(); view.factor = Math.max(0.55, view.factor - 0.1); apply(); }
    else if (e.key === '-' || e.key === '_') { e.preventDefault(); view.factor = Math.min(2.4, view.factor + 0.1); apply(); }
  });
  canvas.setAttribute('tabindex', '0');

  function setScanVisible(on) { scanGroup.visible = on; apply(); }

  function frame(radius) {
    home.dist = (radius / Math.tan((camera.fov * Math.PI / 180) / 2)) * 1.25;
    view.dist = home.dist; view.theta = home.theta; view.phi = home.phi; view.factor = 1;
    apply();
  }

  function rows(list) {
    for (const old of [...out.querySelectorAll('dt,dd')]) old.remove();
    for (const [k, v] of list) {
      const dt = document.createElement('dt'); dt.textContent = k;
      const dd = document.createElement('dd'); putValue(dd, v);
      out.append(dt, dd);
    }
  }

  function clearResult() {
    document.documentElement.removeAttribute('data-atlas-busy');
    crownData = null;
    if (crownMesh) { crownGroup.remove(crownMesh); crownMesh.geometry.dispose(); crownMesh = null; }
    rows([]);
    tag.innerHTML = '';
    dl.disabled = true;
    apply();
  }

  function design() {
    if (!scanData) return;
    const gap = Number(gapEl.value) / 1000, wall = Number(thickEl.value) / 100;
    const tilt = Number(tiltEl.value) * Math.PI / 180;
    putValue(gapV, `${Number(gapEl.value).toLocaleString('en-US')} µm`);
    putValue(thickV, `${fmt(wall, 2)} mm`);
    putValue(tiltV, `${fmt(Number(tiltEl.value), 0)}°`);

    // tooth type: from the measured width unless the page user picks one
    const pbb = new THREE.Box3().setFromBufferAttribute(new THREE.BufferAttribute(prepData.pos, 3));
    const psize = pbb.getSize(new THREE.Vector3());
    const width = Math.max(psize.x, psize.z);
    const auto = width < 7.5 ? 'anterior' : (width < 9.6 ? 'premolar' : 'molar');
    const kind = kindEl && kindEl.value !== 'auto' ? kindEl.value : auto;
    crownData = buildCrown(prepData, gap, wall, kind, others, fullPos);
    if (crownMesh) { crownGroup.remove(crownMesh); crownMesh.geometry.dispose(); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(crownData.pos, 3));
    g.setIndex(new THREE.BufferAttribute(crownData.idx, 1));
    g.computeVertexNormals();
    crownMesh = new THREE.Mesh(g, crownMat);
    crownGroup.add(crownMesh);
    crownGroup.rotation.z = tilt;

    const bb = new THREE.Box3().setFromBufferAttribute(new THREE.BufferAttribute(crownData.pos, 3));
    const size = bb.getSize(new THREE.Vector3());
    // undercut relative to the insertion axis (+Y, tilted with the crown)
    let under = 0, total = 0;
    for (let i = 0; i < scanData.idx.length; i += 3) {
      const a = scanData.idx[i] * 3, b = scanData.idx[i + 1] * 3, c = scanData.idx[i + 2] * 3;
      const ux = scanData.pos[b] - scanData.pos[a], uy = scanData.pos[b + 1] - scanData.pos[a + 1], uz = scanData.pos[b + 2] - scanData.pos[a + 2];
      const vx = scanData.pos[c] - scanData.pos[a], vy = scanData.pos[c + 1] - scanData.pos[a + 1], vz = scanData.pos[c + 2] - scanData.pos[a + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      if (scanData.pos[a + 1] < baseZ + 0.45) continue; // the shoulder is not an undercut
      total++;
      // the axis is tilted with the crown, so compare the tilted normal against it
      const nyT = nx * Math.sin(tilt) + ny * Math.cos(tilt);
      if (nyT < -0.08) under++;
    }
    const underPct = total ? (under / total) * 100 : 0;

    const contact = (d) => (!isFinite(d) ? t.noneNear : fmt(d, 2) + ' mm');
    rows([
      [t.height, fmt(size.y) + ' mm'],
      [t.md, fmt(size.x) + ' mm'],
      [t.bl, fmt(size.z) + ' mm'],
      [t.wall, fmt(wall, 2) + ' mm'],
      [t.vol, fmt(crownData.crownVolume, 0) + ' mm³'],
      [t.area, fmt(crownData.area, 0) + ' mm²'],
      [t.margin, crownData.loops.length ? fmt(crownData.margin) + ' mm' : t.noMargin],
      [t.under, fmt(underPct, 1) + '%'],
      [t.mesial, contact(crownData.mesial)],
      [t.distal, contact(crownData.distal)],
      [t.anatomy, t.generated + (kindEl && kindEl.value === 'auto' ? ' · ' + ({ molar: t.molar, premolar: t.premolar, anterior: t.anterior })[kind] : '')]
    ]);
    if (!crownData.manifold) {
      rows([]);
      tag.innerHTML = '';
      status.textContent = t.notSolid;
      dl.disabled = true;
      apply();
      return;
    }
    tag.innerHTML = `${t.label}`;
    status.textContent = t.ready;
    dl.disabled = false;
    apply();
  }

  function loadScan(raw) {
    let data = orientOutward(weld(raw.pos, raw.idx));
    // centre the scan at the origin so rotation and zoom behave
    const bb = new THREE.Box3().setFromBufferAttribute(new THREE.BufferAttribute(data.pos, 3));
    const c = bb.getCenter(new THREE.Vector3()), size = bb.getSize(new THREE.Vector3());
    baseZ = bb.min.y;
    const shifted = new Float32Array(data.pos.length);
    for (let i = 0; i < data.pos.length; i += 3) {
      shifted[i] = data.pos[i] - c.x; shifted[i + 1] = data.pos[i + 1] - c.y; shifted[i + 2] = data.pos[i + 2] - c.z;
    }
    data = { pos: shifted, idx: data.idx };
    scanData = data;
    const split = splitPrep(data.pos, data.idx);
    prepData = { pos: data.pos, idx: split.prep.idx };
    fullPos = data.pos;
    others = split.others;
    if (scanMesh) { scanGroup.remove(scanMesh); scanMesh.geometry.dispose(); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(data.pos, 3));
    g.setIndex(new THREE.BufferAttribute(data.idx, 1));
    g.computeVertexNormals();
    scanMesh = new THREE.Mesh(g, scanMat);
    scanGroup.add(scanMesh);
    // frame the prepared tooth, not the whole strip: the neighbours are context
    const pbox = new THREE.Box3();
    const v = new THREE.Vector3();
    for (const i of prepData.idx) { v.set(data.pos[i * 3], data.pos[i * 3 + 1], data.pos[i * 3 + 2]); pbox.expandByPoint(v); }
    const pc = pbox.getCenter(new THREE.Vector3()), psz = pbox.getSize(new THREE.Vector3());
    view.target.set(pc.x, pc.y, pc.z);
    home.target.copy(view.target);
    frame(Math.max(psz.x, psz.y, psz.z) / 2);
    design();
  }

  wrap.querySelector('[data-example]').addEventListener('click', () => { status.textContent = t.loading; loadScan(exampleScan()); });
  /* The licensed scan is a real prepared tooth from a published study. It is fetched and
     parsed by the same code as a visitor's own file, so the page cannot quietly treat it
     differently: same parser, same design, same numbers. */
  const LICENSED_SCAN = '/dentaloop/assets/prepared-36-G1-R-1-A.stl';
  wrap.querySelector('[data-licensed]').addEventListener('click', async () => {
    status.textContent = t.loading;
    try {
      const res = await fetch(LICENSED_SCAN);
      if (!res.ok) throw new Error('fetch');
      const data = parseSTL(await res.arrayBuffer());
      if (!data.pos.length || !data.idx.length) throw new Error('empty');
      loadScan(data);
    } catch (err) { status.textContent = t.failed; }
  });
  async function useFile(f) {
    if (!f) return;
    clearResult();
    if (f.size > MAX_BYTES) { status.textContent = tx('tooBig'); return; }
    status.textContent = t.loading;
    try {
      const buf = await f.arrayBuffer();
      const data = /\.obj$/i.test(f.name) ? parseOBJ(new TextDecoder().decode(buf)) : parseSTL(buf);
      if (!data.pos.length || !data.idx.length) throw new Error('empty');
      loadScan(data);
    } catch (err) {
      status.textContent = t.failed;
    }
  }
  root._csLoadFile = useFile;
  wrap.querySelector('input[type=file]').addEventListener('change', (e) => useFile(e.target.files && e.target.files[0]));
  wrap.querySelector('[data-scan-toggle]').addEventListener('click', (e) => {
    const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
    e.currentTarget.setAttribute('aria-pressed', String(on));
    setScanVisible(on);
  });
  for (const el of [gapEl, thickEl, tiltEl]) el.addEventListener('input', design);
  if (kindEl) kindEl.addEventListener('change', design);
  dl.addEventListener('click', () => {
    if (!crownData || !crownData.manifold) return;
    const buf = toSTL(crownData.pos, crownData.idx);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([buf], { type: 'model/stl' }));
    a.download = 'dentaloop-demo-not-for-machining.stl';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  });

  resize();
  status.textContent = t.none;
  // The worked example loads straight away so the slot is never an empty frame.
  loadScan(exampleScan());
}

/* ---------------- mount on either page ---------------- */
/* On /dentaloop/lab/ the visitor's path is: the app's own STL input (#stl), then its
   file check. The crown is appended right after that check and fed by the same input,
   so the scan a visitor already chose is the scan the crown is designed from. */
function mountLab() {
  const app = document.querySelector('#app');
  if (!app) return false;
  const section = document.createElement('section');
  section.className = 'tool atlas-anatomy';
  section.id = 'denta-anatomy';
  let attached = false;
  const attach = () => {
    if (attached) return;
    // the app's scan-file block is section.d-preflight; the crown goes straight after it,
    // so the visitor reads: choose file -> file check -> the crown designed from that file
    const host = document.querySelector('section.d-preflight') || document.querySelector('.d-preflight')
      || document.querySelector('#stl-file-report');
    if (host && host.parentElement) host.parentElement.insertBefore(section, host.nextSibling);
    else app.appendChild(section);
    attached = true;
    mount(section);
    // the app above already has the file picker; one input on the page, not two
    const ownPicker = section.querySelector('.cs-actions label');
    if (ownPicker) ownPicker.remove();
    const input = document.querySelector('#stl');
    if (input) {
      const feed = () => {
        const f = input.files && input.files[0];
        if (f && section._csLoadFile) section._csLoadFile(f);
      };
      input.addEventListener('change', feed);
      input.addEventListener('input', feed);
    }
  };
  const obs = new MutationObserver(() => { if (document.querySelector('#stl') && document.querySelector('.d-preflight')) attach(); });
  obs.observe(app, { childList: true, subtree: true });
  setTimeout(attach, 600);
  setTimeout(attach, 2000);
  return true;
}

function boot() {
  const procad = document.querySelector('[data-anatomy-gallery]');
  if (procad) { mount(procad); return; }
  const denta = document.querySelector('#denta-anatomy') || document.querySelector('.denta-anatomy');
  if (denta) {
    // the slot sits inside a collapsed "optional" disclosure on the page; a crown
    // designer is not optional, so open it rather than hide the pipeline behind a click
    const det = denta.closest('details');
    if (det) det.open = true;
    mount(denta);
    return;
  }
  if (/\/dentaloop\/lab\/?$/.test(location.pathname) && mountLab()) return;
  // DentaLoop: the injector used to create its own section. Do the same if it is absent.
  const host = document.querySelector('main') || document.body;
  const section = document.createElement('section');
  section.className = 'tool atlas-anatomy';
  section.id = 'denta-anatomy';
  host.prepend(section);
  mount(section);
}


(async () => {
  THREE = await import('/site/three.module.js');
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
  window.crownStudio = { mountCrownStudio: (root) => mount(root || document.querySelector('#denta-anatomy')), exampleScan, buildCrown, solidTopology };
})();
