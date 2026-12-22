/* Atlas Workbench - the crown studio, one copy for every page that shows it.
   Served once at /dentaloop/assets/crown-studio.js. The landing pages and the lab pages in all
   eight locales load this file; nothing else carries a copy of it. A classic script, not a module,
   because the lab page loads its scripts without type=module and this file pulls three.js in with
   a dynamic import for that reason. */
(function (root) {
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
    panel_h: 'What the study measured',
    panel_src: 'He et al. 2026 · figshare 34067511 · CC BY 4.0 — an in-vitro study on 32 robot-prepared teeth, not a clinical benchmark.',
    panel_sub: '32 robot-prepared teeth, four cement-space groups (40 / 60 / 80 / 100 µm), 8 per group.',
    col_region: 'Region',
    col_study: 'Study — the authors’ analysis',
    col_gap: 'Internal gap, range over the four groups (mm)',
    col_prep: 'Preparation error, mean ± SD (mm)',
    col_ours: 'Computed here — from the region meshes',
    col_area: 'Median area (mm²)',
    panel_marg: 'Marginal gap by group, mean ± SD (mm):',
    panel_crown: 'Crown accuracy: bias {b} mm, deviation {s} mm.',
    panel_n: 'n = {n} per group',
    whole: 'Whole tooth',
    specimens: 'The 32 specimens',
    sp_head: 'Specimen · marginal gap ± SD (mm) · IoU',
    licensed: 'Open the licensed scan (specimen 36, uncropped)',
    credit: 'Real prepared specimen, uncropped: tooth 36 with 35 and 37, so the numbers describe the whole strip. He et al. 2026, figshare 34067511, CC BY 4.0.',
    dlwarn: 'This STL is a demonstration shape, not a manufacturing file. Do not mill it and do not use it on a patient.',
    dl: 'Download crown STL', loading: 'Reading the scan…', ready: 'Crown designed.', noSurface: 'This scan has no usable surface: every dimension is zero, so there is nothing to design on. Check that the file is the prepared tooth and not an empty or placeholder mesh.', tooBig: 'That file is larger than 64 MB, which is the most this page reads in the browser. Export the prepared tooth on its own and try again.',
    failed: 'That file could not be read. Export the prepared tooth as STL or OBJ and try again.',
    notTooth: 'This scan does not design into a closed solid: the prepared tooth has to be one piece with a single open margin ring. Crop a full-arch scan down to the prepared tooth and open that.',
    none: 'No scan yet. Open one, or use the worked example.',
    no3d: 'The 3D view cannot start in this browser, so the crown is not drawn. The design and the STL download still work.',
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
    panel_h: 'اللي الدراسة قاسته',
    panel_src: 'He et al. 2026 · figshare 34067511 · CC BY 4.0 — دراسة معملية على 32 سنًا محضّرًا آليًا، مش معيار سريري.',
    panel_sub: '32 سنًا محضّرًا آليًا، 4 مجموعات فراغ أسمنت (40 / 60 / 80 / 100 ميكرومتر)، 8 لكل مجموعة.',
    col_region: 'المنطقة',
    col_study: 'الدراسة — تحليل المؤلفين',
    col_gap: 'الفجوة الداخلية، مدى المجموعات الأربع (مم)',
    col_prep: 'انحراف التحضير، متوسط ± انحراف (مم)',
    col_ours: 'محسوب هنا — من شبكات المناطق',
    col_area: 'وسيط المساحة (مم²)',
    panel_marg: 'الفجوة الحدية لكل مجموعة، متوسط ± انحراف (مم):',
    panel_crown: 'دقة التاج: انحياز {b} مم، انحراف {s} مم.',
    panel_n: 'n = {n} لكل مجموعة',
    whole: 'السن كامل',
    specimens: 'العينات الـ32',
    sp_head: 'العينة · الفجوة الحدية ± الانحراف (مم) · IoU',
    licensed: 'افتح السكان المرخّص (عينة 36، غير مقصوصة)',
    credit: 'عينة حقيقية غير مقصوصة: السن 36 مع 35 و37، فالقياسات بتوصف الشريحة كلها. He et al. 2026، figshare 34067511، رخصة CC BY 4.0.',
    dlwarn: 'ملف STL ده شكل للعرض، مش ملف تصنيع. ما تفرمهوش وما تستخدمهوش على مريض.',
    dl: 'نزّل التاج STL', loading: 'جارٍ قراءة السكان…', ready: 'تم تصميم التاج.', noSurface: 'السكان ده مفيش فيه سطح صالح: كل المقاسات صفر، فمفيش حاجة تتصمم عليها. اتأكد إن الملف هو السن المحضّر مش ملف فاضي.', tooBig: 'الملف أكبر من 64 ميجابايت، وده أقصى حجم الصفحة بتقراه في المتصفح. صدّر السن المحضّر لوحده وجرب تاني.',
    failed: 'تعذّرت قراءة الملف. صدّر السن المحضّر بصيغة STL أو OBJ وحاول مرة أخرى.',
    notTooth: 'التصميم على السكان ده مش بيطلع جسم مقفول: لازم السن المحضّر يكون قطعة واحدة بحلقة حافة مفتوحة واحدة. اقتص السكان الكامل على السن المحضّر وافتحه.',
    none: 'لا يوجد سكان بعد. افتح ملفاً أو استخدم المثال.',
    no3d: 'العرض ثلاثي الأبعاد مش شغال في المتصفح ده، فالتاج مش مرسوم. التصميم وتنزيل STL شغالين زي ما هما.',
    label: 'سن محضّر مع التاج المصمم',
    fine: 'المثال سن محضّر مولَّد، وليس سكان مريض. اقتطع السن المحضّر من سكان الفك الكامل أولاً. هندسة تعليمية وليست تصميماً سريرياً.',
    hint: 'اسحب للتدوير · عجلة أو قرص للتكبير · زر أيمن أو إصبعان للتحريك'
  }
};
const lang = () => (document.documentElement.lang || 'en').toLowerCase();
const T = () => COPY[lang().startsWith('ar') ? 'ar' : 'en'];
/* The two newest strings in the studio, in every language the site serves. COPY carries the
   whole studio in English and Arabic only; these two are translated here so no reader gets an
   English sentence on a page that promises their language. */
const EXTRA = {
  de: {noSurface: 'Dieser Scan hat keine brauchbare Oberfläche: alle Maße sind null, es gibt also nichts, worauf konstruiert werden könnte. Prüfen Sie, ob die Datei der präparierte Zahn ist und kein leeres Platzhalter-Netz.', tooBig: 'Die Datei ist größer als 64 MB, mehr liest diese Seite im Browser nicht. Exportieren Sie nur den präparierten Zahn und versuchen Sie es erneut.'},
  fr: {noSurface: 'Ce scan n’a aucune surface exploitable : toutes les dimensions sont nulles, il n’y a donc rien sur quoi concevoir. Vérifiez que le fichier est bien la dent préparée et non un maillage vide.', tooBig: 'Ce fichier dépasse 64 Mo, la limite de lecture dans le navigateur sur cette page. Exportez uniquement la dent préparée et réessayez.'},
  es: {noSurface: 'Este escaneo no tiene superficie utilizable: todas las dimensiones son cero, así que no hay nada sobre lo que diseñar. Comprueba que el archivo sea el diente preparado y no una malla vacía.', tooBig: 'El archivo supera los 64 MB, que es lo máximo que esta página lee en el navegador. Exporta solo el diente preparado y vuelve a intentarlo.'},
  ru: {noSurface: 'В этом скане нет пригодной поверхности: все размеры нулевые, проектировать не на чем. Проверьте, что файл — это подготовленный зуб, а не пустой макет.', tooBig: 'Файл больше 64 МБ — это максимум, который страница читает в браузере. Экспортируйте только подготовленный зуб и повторите.'},
  hi: {noSurface: 'इस स्कैन में कोई उपयोगी सतह नहीं है: सभी माप शून्य हैं, इसलिए डिज़ाइन करने के लिए कुछ नहीं है। जाँचें कि फ़ाइल तैयार किया दाँत है, खाली मेश नहीं।', tooBig: 'यह फ़ाइल 64 MB से बड़ी है, जो इस पेज की ब्राउज़र में पढ़ने की सीमा है। केवल तैयार किया दाँत निर्यात करें और फिर कोशिश करें।'},
  'zh-hans': {noSurface: '该扫描没有可用表面：所有尺寸都是零，因此没有可设计的对象。请确认文件是预备牙，而不是空网格。', tooBig: '该文件超过 64 MB，这是本页在浏览器中读取的上限。请只导出预备牙后重试。'}
};
const tx = (key) => { const full = lang(); const e = EXTRA[full] || EXTRA[full.split('-')[0]]; return (e && e[key]) || T()[key]; };
/* One numeral system on the whole site: Latin digits everywhere, Arabic pages included. This is
   Mina's call of 17 Dec on the Arabic pages, and the Denta Lab tool already prints Latin digits.
   A reader comparing the screen with a lab's paperwork should not have to convert numerals. */
const arDigits = () => false;
const fmt = (v, d = 1) => Number(v).toLocaleString(arDigits() ? 'ar-EG' : 'en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
/* A number and its unit are one left-to-right run. Inside an Arabic paragraph the bidi algorithm
   otherwise moves the unit to the wrong side and a reader sees "mm 7.3". bdi dir=ltr isolates the
   run, so the value reads 7.3 mm in every language. */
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


/* A ring that collapses onto the axis leaves several vertices in the same place, and
   offsetting each along its own normal spreads them into a line. The fan around that line
   has edges shared by eight triangles, which CAM software flags and repairs. A closed solid
   wants one apex per surface, so every vertex near the axis is snapped to a single point.
   Nothing off the axis moves, so no dimension changes. */
function snapAxis(pos) {
  let cy = 0, n = 0;
  for (let i = 0; i < pos.length; i += 3) if (Math.hypot(pos[i], pos[i + 2]) < 0.05) { cy += pos[i + 1]; n++; }
  if (!n) return pos;
  cy /= n;
  for (let i = 0; i < pos.length; i += 3) if (Math.hypot(pos[i], pos[i + 2]) < 0.05) { pos[i] = 0; pos[i + 1] = cy; pos[i + 2] = 0; }
  return pos;
}
/* Every edge of the exported solid used exactly twice is what "closed" means to a lab's CAM
   software. Positions are welded at 0.1 um first: the same point reached through two code paths
   can differ in the last bits, and an exact compare would call a closed mesh open. */
/* No fan around one vertex may hold more than this many triangles: a crown's fan is a handful,
   and a huge one means the surface folded onto itself somewhere. */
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
  // Snapping the apex leaves the triangles that ran to the old ring points with no area.
  // They are not surface: they are the fan folding onto itself. Dropping them is what makes
  // the file manifold rather than merely closed, and no vertex moves.
  const keyOf = (v) => `${Math.round(outPos[v * 3] * 1e5)}:${Math.round(outPos[v * 3 + 1] * 1e5)}:${Math.round(outPos[v * 3 + 2] * 1e5)}`;
  const kept = [];
  for (let i = 0; i < outIdx.length; i += 3) {
    const ka = keyOf(outIdx[i]), kb = keyOf(outIdx[i + 1]), kc = keyOf(outIdx[i + 2]);
    if (ka === kb || kb === kc || ka === kc) continue;
    kept.push(outIdx[i], outIdx[i + 1], outIdx[i + 2]);
  }
  const solid = new Uint32Array(kept);
  /* The material number is measured from the closed solid that is exported, not from the two
     surfaces capped on their own: the separate caps put the margin region into both surfaces
     and the difference read 39% low on the worked example (183 mm3 printed against 255.5 mm3
     in the file). One mesh, one number, and the test compares them. */
  const crownVolume = enclosedVolume(new Float32Array(outPos), solid);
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

/* The path a scan takes before it is designed on, in one place so the page and the test run the
   same code: weld, orient outward, centre, then split the prepared tooth from its neighbours.
   Calling buildCrown on the raw scan instead designs over the whole strip, which is not the
   tooth the button designs on. */
function prepareScan(raw) {
  const welded = orientOutward(weld(raw.pos, raw.idx));
  const bb = new THREE.Box3().setFromBufferAttribute(new THREE.BufferAttribute(welded.pos, 3));
  const c = bb.getCenter(new THREE.Vector3());
  const shifted = new Float32Array(welded.pos.length);
  for (let i = 0; i < welded.pos.length; i += 3) {
    shifted[i] = welded.pos[i] - c.x; shifted[i + 1] = welded.pos[i + 1] - c.y; shifted[i + 2] = welded.pos[i + 2] - c.z;
  }
  const pos = shifted, idx = welded.idx;
  const split = splitPrep(pos, idx);
  return { pos, idx, baseZ: bb.min.y, prep: { pos, idx: split.prep.idx }, others: split.others };
}
/* Tooth type from the measured width of the prepared tooth, unless the page user picks one. */
function kindFor(prep, pick) {
  if (pick && pick !== 'auto') return pick;
  const pbox = new THREE.Box3(), v = new THREE.Vector3();
  for (const i of prep.idx) { v.set(prep.pos[i * 3], prep.pos[i * 3 + 1], prep.pos[i * 3 + 2]); pbox.expandByPoint(v); }
  const psz = pbox.getSize(new THREE.Vector3());
  const width = Math.max(psz.x, psz.z);
  return width < 7.5 ? 'anterior' : (width < 9.6 ? 'premolar' : 'molar');
}
function designFromScan(raw, gap, wall, pick) {
  const prepared = prepareScan(raw);
  const kind = kindFor(prepared.prep, pick);
  const crown = buildCrown(prepared.prep, gap, wall, kind, prepared.others, prepared.pos);
  return { ...prepared, kind, crown };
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
.cs-panel{margin-top:18px;padding-top:16px;border-top:1px solid var(--line,#e6e2da);min-width:0}
.cs-tablewrap{min-width:0;max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}
.cs-panel h3{margin:0 0 6px;font-size:15px}
.cs-src{font-size:12px;line-height:1.5;color:var(--muted,#5f6e66);margin:0 0 4px}
.cs-src a{color:inherit}
.cs-table{width:100%;border-collapse:collapse;font-size:12.5px;margin:10px 0 8px}
.cs-table th,.cs-table td{padding:6px 8px;border-bottom:1px solid var(--line,#eee9e1);text-align:start;vertical-align:top}
.cs-table thead th{font-weight:600;color:var(--muted,#5f6e66);font-size:11.5px;line-height:1.35}
.cs-table thead tr:first-child th{color:var(--ink,#22201d);font-size:12px}
.cs-table td.num{font-variant-numeric:tabular-nums;white-space:nowrap}
.cs-table tbody th{font-weight:600;white-space:nowrap}
.cs-split{font-size:11.5px;color:var(--muted,#5f6e66);margin:0}
@media (max-width:560px){.cs-table{font-size:11.5px}.cs-table th,.cs-table td{padding:5px 5px}}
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
    <p class="cs-fine cs-credit"><a href="https://doi.org/10.6084/m9.figshare.34067511" rel="noopener">${t.credit}</a></p>
    <section class="cs-panel" aria-labelledby="cs-panel-h" data-panel hidden>
      <h3 id="cs-panel-h">${t.panel_h}</h3>
      <p class="cs-src">${t.panel_src}</p>
      <p class="cs-src">${t.panel_sub}</p>
      <div class="cs-tablewrap" tabindex="0" role="group" aria-label="${t.panel_h}"><table class="cs-table"><thead>
        <tr><th rowspan="2">${t.col_region}</th><th colspan="2">${t.col_study}</th><th>${t.col_ours}</th></tr>
        <tr><th>${t.col_gap}</th><th>${t.col_prep}</th><th>${t.col_area}</th></tr>
      </thead><tbody data-panel-rows></tbody></table></div>
      <p class="cs-src" data-panel-marg></p>
      <p class="cs-src" data-panel-crown></p>
      <details class="cs-specimens"><summary>${t.specimens}</summary>
        <p class="cs-src">${t.sp_head}</p><ul class="cs-spec-list" data-panel-specimens></ul>
      </details>
    </section>`;
  root.replaceChildren(wrap);

  const canvas = wrap.querySelector('canvas');
  const tag = wrap.querySelector('[data-tag]');
  const status = wrap.querySelector('.cs-status');
  const out = wrap.querySelector('.cs-out');
  const dl = wrap.querySelector('[data-download]');
  const gapEl = wrap.querySelector('[data-gap]'), thickEl = wrap.querySelector('[data-thick]'), tiltEl = wrap.querySelector('[data-tilt]'), kindEl = wrap.querySelector('[data-kind]');
  const gapV = wrap.querySelector('[data-gapv]'), thickV = wrap.querySelector('[data-thickv]'), tiltV = wrap.querySelector('[data-tiltv]');

  // WebGL is for drawing only. A browser that cannot give a context still gets a design and
  // an export, so the failure is caught here rather than allowed to take the whole studio
  // down and leave a page that says there is no scan when the real cause is the renderer.
  let renderer = null;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  } catch (error) { renderer = null; }
  const draws = () => renderer !== null;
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

  /* A result must not outlive the file that produced it. Called before a new file is parsed,
     so a read that fails leaves nothing of the previous crown on screen, numbers included. */
  const MAX_BYTES = 64 * 1024 * 1024;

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

    const kind = kindFor(prepData, kindEl && kindEl.value);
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
    /* A mesh with triangles but no extent is not a design. Say so, show no numbers, and leave
       the download shut, rather than print a headline over a row of zeros. */
    const flat = !(size.x > 0.01 || size.y > 0.01 || size.z > 0.01);
    if (flat || !(crownData.crownVolume > 0.001) || !(crownData.area > 0.001)) {
      rows([]);
      tag.innerHTML = '';
      status.textContent = tx('noSurface');
      dl.disabled = true;
      apply();
      return;
    }
    /* A file that is not a closed solid is not a crown: no numbers, no download, and a sentence
       that says why. The claim on the page is only as good as this check. */
    if (!crownData.manifold) {
      rows([]);
      tag.innerHTML = '';
      status.textContent = tx('notTooth');
      dl.disabled = true;
      apply();
      return;
    }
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
    tag.innerHTML = `${t.label}`;
    status.textContent = draws() ? t.ready : t.no3d;
    dl.disabled = false;
    /* A design exists, so a reload would throw it away: the update check offers the reload
       instead of taking it. */
    document.documentElement.setAttribute('data-atlas-busy', '1');
    apply();
  }

  function loadScan(raw) {
    // centre the scan at the origin so rotation and zoom behave
    const prepared = prepareScan(raw);
    baseZ = prepared.baseZ;
    const data = { pos: prepared.pos, idx: prepared.idx };
    scanData = data;
    prepData = prepared.prep;
    fullPos = prepared.pos;
    others = prepared.others;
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

  wrap.querySelector('[data-example]').addEventListener('click', () => { clearResult(); status.textContent = t.loading; loadScan(exampleScan()); });
  /* The licensed scan is a real prepared tooth from a published study. It is fetched and
     parsed by the same code as a visitor's own file: same parser, same design, same numbers. */
  const LICENSED_SCAN = '/dentaloop/assets/prepared-36-G1-R-1-A.stl';
  wrap.querySelector('[data-licensed]').addEventListener('click', async () => {
    clearResult(); status.textContent = t.loading;
    try {
      const res = await fetch(LICENSED_SCAN);
      if (!res.ok) throw new Error('fetch');
      const data = parseSTL(await res.arrayBuffer());
      if (!data.pos.length || !data.idx.length) throw new Error('empty');
      loadScan(data);
    } catch (err) { status.textContent = t.failed; }
  });

  /* ---------------- the study panel ----------------
     Two sources, two column groups, never merged: the study's own numbers (the
     authors' analysis tables) and the geometry this project computed from the
     same record's region meshes. A reader can tell which is which from the
     column headings, and no number here is estimated or extrapolated. */
  const REGION_NAMES = {
    en: { F1: 'F1 shoulder', F2: 'F2 axial wall', F3: 'F3 buccal cusp reduction', F4: 'F4 lingual cusp reduction', F5: 'F5 buccal occlusal', F6: 'F6 lingual occlusal' },
    ar: { F1: 'F1 الشفة', F2: 'F2 الجدار المحوري', F3: 'F3 الحدّ الشدقي', F4: 'F4 الحدّ اللساني', F5: 'F5 السطح الطاحن الشدقي', F6: 'F6 السطح الطاحن اللساني' }
  };
  const LANG_KEY = (document.documentElement.lang || 'en').toLowerCase().startsWith('ar') ? 'ar' : 'en';
  const rn = REGION_NAMES[LANG_KEY];
  const num = (v, d) => (v == null || !isFinite(v)) ? '—' : Number(v).toFixed(d).replace('-', '−');
  const panel = wrap.querySelector('[data-panel]');
  (async () => {
    try {
      const res = await fetch('/dentaloop/assets/data/prepared-tooth-library.json');
      if (!res.ok) return;
      const lib = await res.json();
      const gapByRegion = {};
      for (const row of (lib.internal_gap_by_group_region || [])) {
        const k = String(row.RegionShort);
        const v = row['μ_gap (mm)_mean'];
        if (!isFinite(v)) continue;
        gapByRegion[k] = gapByRegion[k] || { lo: v, hi: v };
        gapByRegion[k].lo = Math.min(gapByRegion[k].lo, v);
        gapByRegion[k].hi = Math.max(gapByRegion[k].hi, v);
      }
      const area = {};
      for (const [k, v] of Object.entries(lib.geometry_by_region || {})) {
        if (v && isFinite(v.median_surface_area_mm2)) area[k] = v.median_surface_area_mm2;
      }
      const rows = (lib.preparation_error_by_region || []).map(row => {
        const k = String(row.RegionShort);
        const prep = String(row['μ_prep (mm)'] || '');
        const m = prep.match(/^(-?[\d.]+)\s*±\s*(-?[\d.]+)$/);
        const prepText = m ? num(m[1], 3) + ' ± ' + num(m[2], 3) : '—';
        const g = gapByRegion[k];
        const gapText = g ? num(g.lo, 3) + '–' + num(g.hi, 3) : '—';
        const label = k === '36' ? t.whole : (rn[k] || k);
        return '<tr><th scope="row">' + label + '</th><td class="num">' + gapText + '</td><td class="num">' + prepText + '</td><td class="num">' + (area[k] != null ? num(area[k], 1) : '—') + '</td></tr>';
      });
      wrap.querySelector('[data-panel-rows]').innerHTML = rows.join('');

      const marg = Object.entries(lib.marginal_gap_by_group || {}).map(([g, v]) =>
        g + ' ' + num(v.mean_mm, 3) + ' ± ' + num(v.sd_mm, 3) + ' (' + t.panel_n.replace('{n}', v.n) + ')').join(' · ');
      wrap.querySelector('[data-panel-marg]').textContent = t.panel_marg + ' ' + marg;

      const ca = Object.values(lib.crown_accuracy_by_group || {});
      if (ca.length) {
        const b = ca.map(v => v.mu_mean_mm), sd = ca.map(v => v.sigma_mean_mm);
        wrap.querySelector('[data-panel-crown]').textContent = t.panel_crown
          .replace('{b}', num(Math.min(...b), 4) + ' to ' + num(Math.max(...b), 4))
          .replace('{s}', num(Math.min(...sd), 3) + '–' + num(Math.max(...sd), 3));
      }
      wrap.querySelector('[data-panel-specimens]').innerHTML = (lib.specimens || []).map(sp =>
        '<li>' + sp.id + ' · ' + num(sp.marginal_gap_mean_mm, 3) + ' ± ' + num(sp.marginal_gap_sd_mm, 3) + ' · ' + num(sp.iou_xy, 3) + '</li>').join('');
      panel.hidden = false;
    } catch (err) { /* the studio works without the panel; no half-filled table */ }
  })();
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
  if (!crownData) status.textContent = draws() ? t.none : t.no3d;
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
  window.crownStudio = { mountCrownStudio: (root) => mount(root || document.querySelector('#denta-anatomy')), exampleScan, buildCrown, prepareScan, designFromScan, toSTL, solidTopology };
})();

root.AtlasCrownStudio = { putValue, vertexNormals, offset, signedVolume, orientOutward, components, openBoundaryCount, splitPrep, boundaryLoops, areaOf, enclosedVolume, capLoops, parseSTL, parseOBJ, exampleScan, smoothstep, addAnatomy, weld, compact, snapAxis, solidTopology, buildCrown, prepareScan, kindFor, designFromScan, toSTL, mount, mountLab, boot, COPY, lang, T, EXTRA, tx, arDigits, fmt, FAN_CAP, CSS };
})(typeof self !== 'undefined' ? self : globalThis);
