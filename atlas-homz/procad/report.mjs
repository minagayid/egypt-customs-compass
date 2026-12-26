// The ProCAD report: what the estimated shape is, what it was made from, what it
// can and cannot answer, and what a clinician or technician would need next.
//
// This module is pure: it takes the surface the page already produced and returns
// a report object, its JSON, and a self-contained HTML file. It never invents a
// number. Where the geometry cannot answer a question, the report says so.
//
// Coordinates are the model grid's own: dimensionless, normalized, with the tooth
// fitted to a 32-voxel box. No millimetre value is derivable from them, and the
// report never presents one as if it were measured.

export const REPORT_VERSION = 2;
export const PAGE = 'https://atlasworkbench.pages.dev/procad/scan/';
export const TOOL = 'ProCAD scan, Atlas Workbench';
export const MODEL_ID = 'minagayid/procad-tooth-shape-research (32^3 occupancy checkpoint)';
export const LICENCE = 'CC BY-NC-SA 4.0';

const GRID = 32;

/* ---------------------------------------------------------------- measuring */

export function measureSurface(surface) {
  if (!surface || !surface.points || !surface.indices) throw new Error('No surface to measure.');
  const p = surface.points;
  const idx = surface.indices;
  const nv = p.length / 3;
  const nt = idx.length / 3;
  if (!nv || !nt) throw new Error('The surface has no triangles.');
  if (!Number.isInteger(nv) || !Number.isInteger(nt) || !p.every(Number.isFinite)) throw new Error('Surface coordinates must be finite triples.');
  if (!idx.every(i => Number.isSafeInteger(i) && i >= 0 && i < nv)) throw new Error('Invalid surface index.');

  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  const sum = [0, 0, 0];
  let boundary = false;
  for (let i = 0; i < p.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const v = p[i + k];
      if (v < lo[k]) lo[k] = v;
      if (v > hi[k]) hi[k] = v;
      sum[k] += v;
      if (Math.abs(Math.abs(v) - 0.5) < 1e-9) boundary = true;
    }
  }
  const extent = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]];
  const centroid = sum.map((s) => s / nv);

  // Area and signed volume straight from the triangles.
  let area = 0;
  let vol6 = 0, degenerate = 0;
  for (let t = 0; t < nt; t++) {
    const a = idx[t * 3] * 3;
    const b = idx[t * 3 + 1] * 3;
    const c = idx[t * 3 + 2] * 3;
    const ax = p[a], ay = p[a + 1], az = p[a + 2];
    const bx = p[b], by = p[b + 1], bz = p[b + 2];
    const cx = p[c], cy = p[c + 1], cz = p[c + 2];
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const twiceArea = Math.hypot(nx, ny, nz);
    if (twiceArea === 0) degenerate++;
    area += 0.5 * twiceArea;
    vol6 += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
  }

  // Inspect the actual shared indices serialized into OBJ, never a hidden welded copy.
  // Each edge must have exactly two opposite directions; each vertex link must
  // form one connected cycle (corner-touching voxel shells otherwise pass edges).
  const edges = new Map(), links = Array.from({ length: nv }, () => []);
  const faces = new Set();
  let duplicates = 0;
  for (let t = 0; t < nt; t++) {
    const tri = [idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]];
    const face = [...tri].sort((a,b) => a-b).join(':');
    if (faces.has(face)) duplicates++;
    faces.add(face);
    for (let k = 0; k < 3; k++) {
      const i = tri[k], j = tri[(k+1)%3], l = tri[(k+2)%3];
      const key = i < j ? i + ':' + j : j + ':' + i;
      const e = edges.get(key) || { count: 0, direction: 0 };
      e.count++; e.direction += i < j ? 1 : -1;
      edges.set(key, e);
      links[i].push([j,l]);
    }
  }
  let boundaryEdges = 0, nonManifoldEdges = 0, inconsistentEdges = 0;
  for (const {count,direction} of edges.values()) {
    if (count === 1) boundaryEdges++;
    else if (count !== 2) nonManifoldEdges++;
    else if (direction !== 0) inconsistentEdges++;
  }
  let badVertices = 0;
  for (const link of links) {
    const graph = new Map();
    for (const [a,b] of link) {
      if (!graph.has(a)) graph.set(a, []);
      if (!graph.has(b)) graph.set(b, []);
      graph.get(a).push(b); graph.get(b).push(a);
    }
    if (!graph.size || [...graph.values()].some(n => n.length !== 2 || n[0] === n[1])) {
      badVertices++; continue;
    }
    const seen = new Set(), todo = [graph.keys().next().value];
    while (todo.length) {
      const v = todo.pop();
      if (seen.has(v)) continue;
      seen.add(v); todo.push(...graph.get(v));
    }
    if (seen.size !== graph.size) badVertices++;
  }
  const closed = !boundaryEdges && !nonManifoldEdges && !inconsistentEdges && !badVertices && !degenerate && !duplicates && vol6 > 0;
  const volume = closed ? vol6 / 6 : null;
  const voxelVolume = (surface.occupied || 0) / (GRID * GRID * GRID);
  const volumeAgreement = volume > 0 && voxelVolume > 0 ? 1 - Math.abs(volume - voxelVolume) / volume : null;

  // Widths at three heights along the longest axis: the surface within half a
  // voxel of the plane. It is a width profile of the mesh, not a clinical
  // section, and the report words it that way.
  const order = [0, 1, 2].sort((m, n) => extent[n] - extent[m]);
  const longAxis = order[0];
  const half = 1 / (2 * GRID);
  const slices = [0.25, 0.5, 0.75].map((f) => {
    const plane = lo[longAxis] + extent[longAxis] * f;
    const a = (longAxis + 1) % 3;
    const b = (longAxis + 2) % 3;
    let alo = Infinity, ahi = -Infinity, blo = Infinity, bhi = -Infinity, count = 0;
    for (let i = 0; i < p.length; i += 3) {
      if (Math.abs(p[i + longAxis] - plane) > half) continue;
      count += 1;
      if (p[i + a] < alo) alo = p[i + a];
      if (p[i + a] > ahi) ahi = p[i + a];
      if (p[i + b] < blo) blo = p[i + b];
      if (p[i + b] > bhi) bhi = p[i + b];
    }
    return {
      fraction: f,
      plane: plane,
      width: count ? ahi - alo : 0,
      depth: count ? bhi - blo : 0,
      vertices: count,
    };
  });

  return {
    vertices: nv,
    triangles: nt,
    occupied_voxels: surface.occupied || 0,
    extents: extent,
    minimum: lo,
    maximum: hi,
    centroid: centroid,
    area: area,
    volume: volume,
    volume_from_voxels: voxelVolume,
    volume_agreement: volumeAgreement,
    closed,
    boundary_edges: boundaryEdges,
    non_manifold_edges: nonManifoldEdges,
    inconsistent_edges: inconsistentEdges,
    non_manifold_vertices: badVertices,
    degenerate_triangles: degenerate,
    duplicate_triangles: duplicates,
    touches_volume_boundary: boundary,
    longest_axis: 'XYZ'[longAxis],
    longest_extent: extent[longAxis],
    shortest_axis: 'XYZ'[order[2]],
    shortest_extent: extent[order[2]],
    aspect: extent[order[2]] > 0 ? extent[longAxis] / extent[order[2]] : 0,
    slices: slices,
    voxels_across_longest: extent[longAxis] * GRID,
  };
}

/* ------------------------------------------------------------------- prose */

const AXIS_MEANING = {
  X: 'horizontal across the radiographs, as they were framed',
  Y: 'vertical in the radiographs, as they were framed',
  Z: 'along the beam, the direction the two views see through',
};

/* The prose that has to change with the page's language. The report object keeps
   the English canonical copy, which is what the JSON carries; the HTML file
   renders these, with the computed numbers filled into the one step that has
   any. A half-translated report would be worse than an English one, so every
   sentence below exists in both. */
export const PROSE = {
  en: {
    axes: {
      X: 'horizontal across the radiographs, as they were framed',
      Y: 'vertical in the radiographs, as they were framed',
      Z: 'along the beam, the direction the two views see through',
    },
    limits: [
      { id: 'scale', title: 'No physical scale', text: 'The crop is fitted to the tooth and resampled to a fixed 64 x 64 frame, so a tooth is rescaled into the model box whatever its true size. Two teeth of different size give the same extents here. No millimetre value can be read from this output without an independent calibration, and this report gives none.' },
      { id: 'surface', title: 'An external surface, nothing inside', text: 'The output is a binary occupancy of an outer surface on a 32 x 32 x 32 grid, drawn as one flat face per exposed voxel. There is no pulp chamber, no canal, no bone, no caries, no CT attenuation.' },
      { id: 'landmarks', title: 'No anatomical landmarks are labelled', text: 'Cusp tips, marginal ridges, the cemento-enamel junction, the root apex and contact points are neither detected nor named. At one voxel of resolution several of them are at or below the grid.' },
      { id: 'accuracy', title: 'No accuracy figure in millimetres exists', text: 'The checkpoint scores 0.7345 Dice on 20 held-out teeth of simulated projections, against 0.6679 for the mean training shape. It was not trained on real radiographs, and about 97 per cent of its output is determined by a single view. The honest reading is a shape estimate from one view plus a prior, not a reconstruction of this patient.' },
      { id: 'patient', title: 'Nothing about this patient', text: 'No patient validation, no clinical study, no regulatory clearance. It is not a medical device and must not be used for diagnosis, measurement or treatment planning.' },
      { id: 'licence', title: 'Non-commercial', text: 'The checkpoint is CC BY-NC-SA 4.0. The mesh and anything built from it carries the same terms: non-commercial, share-alike.' },
    ],
    steps: [
      { id: 'measure', title: 'For any measurement', text: 'Use an intraoral scan or a CBCT. Nothing in this file substitutes for either, and no dimension in it is a measurement of a person.' },
      { id: 'scale', title: 'To give the mesh a scale', text: 'Put a reference of known size in the same two views, or record the detector pixel spacing and the source-to-object geometry, then calibrate the reconstruction. The page does not do this, so the mesh arrives in arbitrary units.' },
      { id: 'design', title: 'For a design', text: 'The prepared tooth surface with its margin line, the opposing dentition and the insertion axis are all needed and none of them is in this output. A technician would take those from a scan, not from this estimate.' },
      { id: 'machinable', title: 'To make the geometry machinable', text: "Scale it from a real measurement, re-surface it (the voxel surface is stair-stepped and needs smoothing and refinement), confirm it is manifold and correctly oriented, then compare against tolerance. One voxel is about {voxel} of this shape's longest dimension: for a tooth 10 mm on that axis a voxel is {mm10} mm, at 20 mm it is {mm20} mm. Crown fit is a problem measured in tens of micrometres (general dental-CAD context, not something measured here), so this estimate is roughly one to two orders of magnitude coarser than a seating tolerance." },
      { id: 'check', title: 'To check this report', text: 'The weights sha256 above can be compared with the published checkpoint, and the two view hashes with the images that were used. The page also exports the manifest (the same provenance without the measurements) and the mesh as OBJ.' },
    ],
  },
  ar: {
    axes: {
      X: 'أفقي في الصورتين، كما أُطّرتا',
      Y: 'رأسي في الصورتين، كما أُطّرتا',
      Z: 'على اتجاه الشعاع، الاتجاه الذي تنفذ منه الصورتان',
    },
    limits: [
      { id: 'scale', title: 'بلا مقياس فيزيائي', text: 'القصّ يُضبط على السنة ويُعاد تحجيمه إلى إطار ثابت 64 × 64، فالسنة تُحجَّم داخل صندوق الموديل أيًّا كان حجمها الحقيقي. سنتان مختلفتان في الحجم تعطيان نفس المدى هنا. لا يمكن قراءة أي قيمة بالمليمتر من هذا الناتج دون معايرة مستقلة، وهذا التقرير لا يقدّمها.' },
      { id: 'surface', title: 'سطح خارجي، ولا شيء بالداخل', text: 'الناتج إشغال ثنائي لسطح خارجي على شبكة 32 × 32 × 32، يُرسم وجهًا مسطحًا لكل فوكسل مكشوف. لا حجرة لب، ولا قناة، ولا عظم، ولا تسوس، ولا توهين أشعة مقطعية.' },
      { id: 'landmarks', title: 'لا معالم تشريحية مسمّاة', text: 'رؤوس الحدبات والحواف الهامشية والملتقى المينائي-العاجي وذروة الجذر ونقاط التلامس لا تُكتشف ولا تُسمّى. وعند دقة فوكسل واحد فإن عدة منها في حدود الشبكة أو أدنى منها.' },
      { id: 'accuracy', title: 'لا يوجد رقم دقة بالمليمتر', text: 'الموديل يحقق 0.7345 Dice على 20 سنة محجوزة من إسقاطات محاكاة، مقابل 0.6679 لمتوسط شكل التدريب. لم يُدرَّب على صور شعاعية حقيقية، ونحو 97 بالمئة من ناتجه يحدده منظر واحد. القراءة الصادقة: تقدير شكل من منظر واحد مع أولوية شكلية، لا إعادة بناء لهذا المريض.' },
      { id: 'patient', title: 'لا شيء عن هذا المريض', text: 'لا تحقق على مرضى، ولا دراسة سريرية، ولا موافقة تنظيمية. ليس جهازًا طبيًا ولا يُستخدم للتشخيص أو القياس أو تخطيط العلاج.' },
      { id: 'licence', title: 'غير تجاري', text: 'الموديل بترخيص CC BY-NC-SA 4.0. والشبكة وكل ما يُبنى منها تحمل نفس الشروط: غير تجاري، وبالمثل.' },
    ],
    steps: [
      { id: 'measure', title: 'لأي قياس', text: 'استخدم مسحًا داخل الفم أو أشعة مقطعية مخروطية. لا شيء في هذا الملف يغني عن أي منهما، ولا بُعد فيه قياس لشخص.' },
      { id: 'scale', title: 'لإعطاء الشبكة مقياسًا', text: 'ضع مرجعًا معلوم الحجم في نفس الصورتين، أو سجّل تباعد بكسلات الكاشف وهندسة المصدر إلى الجسم، ثم عاير إعادة البناء. الصفحة لا تفعل ذلك، فالشبكة تأتي بوحدات اعتباطية.' },
      { id: 'design', title: 'للتصميم', text: 'سطح السن المحضّر مع خط حافته، والإطباق المقابل، ومحور الإدخال: كلها مطلوبة وليس أي منها في هذا الناتج. الفنّي يأخذها من مسح، لا من هذا التقدير.' },
      { id: 'machinable', title: 'لجعل الهندسة قابلة للتفريز', text: 'حجّمها من قياس حقيقي، وأعد تسطيحها (سطح الفوكسل متدرّج ويحتاج تمهيدًا وتحسينًا)، وتأكد أنها مغلقة وموجّهة صحيحًا، ثم قارنها بالتفاوت المطلوب. الفوكسل الواحد نحو {voxel} من أطول بُعد لهذا الشكل: لسنة طولها 10 مم على ذلك المحور يكون الفوكسل {mm10} مم، وعند 20 مم يكون {mm20} مم. تناسب التاج مشكلة تُقاس بعشرات الميكرومتر (سياق عام في CAD السني، وليس مقيسًا هنا)، فهذا التقدير أخشن بنحو رتبة إلى رتبتين من تفاوت الجلوس.' },
      { id: 'check', title: 'للتحقق من هذا التقرير', text: 'بصمة أوزان الموديل أعلاه يمكن مقابلتها بالنموذج المنشور، وبصمتا الصورتين بالصور المستخدمة. الصفحة تصدّر أيضًا البيان (نفس المصدر بلا القياسات) والشبكة بصيغة OBJ.' },
    ],
  },
};

export function fillProse(list, geometry) {
  const voxel = geometry && geometry.voxels_across_longest ? '1/' + Math.round(geometry.voxels_across_longest) : '-';
  const mm10 = geometry && Number.isFinite(geometry.voxel_mm_at_10mm) ? geometry.voxel_mm_at_10mm.toFixed(2) : '-';
  const mm20 = geometry && Number.isFinite(geometry.voxel_mm_at_20mm) ? geometry.voxel_mm_at_20mm.toFixed(2) : '-';
  return list.map((item) => ({
    id: item.id,
    title: item.title,
    text: item.text.replace(/\{voxel\}/g, voxel).replace(/\{mm10\}/g, mm10).replace(/\{mm20\}/g, mm20),
  }));
}

/* ---------------------------------------------------------------- the report */

export function buildReport(input) {
  const g = input.geometry || measureSurface(input.surface);
  const views = (input.views || []).map((v) => ({
    slot: v.slot,
    name: v.name || '(unnamed)',
    width: v.width,
    height: v.height,
    angle_deg: v.angle_deg,
    sha256: v.sha256 || '',
  }));
  const tooth = typeof input.tooth === 'string' ? input.tooth.trim().slice(0, 24) : '';
  const at = input.at ? new Date(input.at) : new Date();
  const longest = g.longest_axis;
  const voxelAt = (mm) => (g.voxels_across_longest > 0 ? mm / g.voxels_across_longest : null);
  const numbers = {
    voxels_across_longest: g.voxels_across_longest,
    voxel_mm_at_10mm: voxelAt(10),
    voxel_mm_at_20mm: voxelAt(20),
  };

  return {
    report_version: REPORT_VERSION,
    tool: TOOL,
    page: input.page || PAGE,
    generated_at: at.toISOString(),
    subject: {
      tooth_recorded: tooth || null,
      tooth_source: tooth ? 'operator' : 'not recorded',
      identified_by_page: false,
    },
    source: {
      input_source: input.input_source || 'user_selected',
      views: views,
      grid: [GRID, GRID, GRID],
      crop_px: input.crop_pixels || 64,
      coordinate_system: 'normalized model grid; dimensionless; no physical scale',
      inference: 'the forward pass ran in this browser, in a worker, on the two images named here; nothing was uploaded',
      run_id: input.run_id == null ? null : input.run_id,
      /* The same identifier the page shows and the OBJ carries, so a report on disk can be
         matched to the screen and to the mesh it describes. */
      case_id: input.case_id || null,
    },
    model: {
      id: MODEL_ID,
      weights_sha256: input.weights_sha256 || '',
      metadata_sha256: input.metadata_sha256 || '',
      class_index: input.class_index == null ? 5 : input.class_index,
      class_slots: 32,
      training: 'simulated projections of extracted teeth with known geometry; not trained on real radiographs',
      dice_heldout: 0.7345,
      dice_mean_shape: 0.6679,
      dice_note: '0.7345 Dice on 20 held-out teeth, against 0.6679 for the mean training shape',
      single_view_determinacy: 0.97,
    },
    geometry: {
      occupied_voxels: g.occupied_voxels,
      vertices: g.vertices,
      triangles: g.triangles,
      extents: [
        { axis: 'X', meaning: AXIS_MEANING.X, extent: g.extents[0], voxels: g.extents[0] * GRID, share: g.extents[0] / (g.longest_extent || 1) },
        { axis: 'Y', meaning: AXIS_MEANING.Y, extent: g.extents[1], voxels: g.extents[1] * GRID, share: g.extents[1] / (g.longest_extent || 1) },
        { axis: 'Z', meaning: AXIS_MEANING.Z, extent: g.extents[2], voxels: g.extents[2] * GRID, share: g.extents[2] / (g.longest_extent || 1) },
      ],
      longest_axis: longest,
      voxels_across_longest: g.voxels_across_longest,
      aspect: g.aspect,
      area: g.area,
      volume: g.volume,
      volume_from_voxels: g.volume_from_voxels,
      volume_agreement: g.volume_agreement,
      closed: g.closed,
      boundary_edges: g.boundary_edges,
      non_manifold_edges: g.non_manifold_edges,
      inconsistent_edges: g.inconsistent_edges,
      non_manifold_vertices: g.non_manifold_vertices,
      degenerate_triangles: g.degenerate_triangles,
      duplicate_triangles: g.duplicate_triangles,
      touches_volume_boundary: g.touches_volume_boundary,
      centroid: g.centroid,
      slices: g.slices.map((s) => ({ ...s, axis: longest })),
      voxel_mm_at_10mm: numbers.voxel_mm_at_10mm,
      voxel_mm_at_20mm: numbers.voxel_mm_at_20mm,
      units: 'grid units; 1 voxel = 1/32 grid unit',
    },
    limits: fillProse(PROSE.en.limits, numbers),
    next_steps: fillProse(PROSE.en.steps, numbers),
  };
}

export function reportJson(report) {
  return JSON.stringify(report, null, 2) + '\n';
}

/* --------------------------------------------------------------- rendering */

const n3 = (v) => (Number.isFinite(v) ? Number(v).toFixed(3) : '-');
const pct = (v) => (Number.isFinite(v) ? Math.round(v * 100) + '%' : '-');
const stamp = (iso) => String(iso || '').replace('T', ' ').replace(/\.\d+Z$/, ' UTC');

export const STRINGS = {
  en: {
    title: 'Shape estimate report',
    lede: 'ProCAD, Atlas Workbench. An external surface of one isolated tooth, estimated in a browser from two radiographs.',
    banner: 'Not a measurement. Not a scan. Not for clinical use.',
    bannerBody: 'This estimate carries no physical scale and was not made from a scan of a patient. It is a research output and nothing in it should be read as a dimension of a person.',
    s1: 'What this describes',
    s1body: "One triangle mesh passing indexed closure and winding checks, representing an outer tooth surface, on a 32 x 32 x 32 grid, estimated from two shifted radiographs. Coordinates are the model grid's own: normalized, dimensionless. Every number below is in grid units.",
    s1bodyOpen: "One triangle mesh of an outer tooth surface, on a 32 x 32 x 32 grid, estimated from two shifted radiographs. The mesh did not pass the indexed closure and orientation checks, so enclosed volume is not reported. Coordinates are the model grid's own: normalized, dimensionless, and every number below is in grid units.",
    s2: 'What it was made from',
    s2body: "Two radiographs of the same isolated tooth, taken about twenty degrees apart, run through a published research checkpoint in the browser that produced this file. Nothing was uploaded and no server was involved. The images, their sizes, their angles and their SHA-256 hashes are listed under Provenance, with the checkpoint's own hashes.",
    s3: 'How the tooth was identified',
    s3body: 'Not identified. The page does not read a tooth number from the radiograph and does not ask for one: it passes a fixed class index to the checkpoint for every pair of images, so the shape prior is the same whichever tooth is in the views.',
    s3operator: 'The operator recorded this tooth for the run:',
    s3none: 'No tooth was recorded for this run.',
    s4: 'Dimensions, and the axis each is measured on',
    axis: 'Axis',
    means: 'Measured along',
    extent: 'Extent (grid units)',
    voxels: 'Voxels',
    share: 'Of the longest',
    s4body: "The axes are the model grid's, not anatomy. Which of them is mesio-distal, occluso-cervical or bucco-lingual depends on how the two images were framed, and the page does not know, so this report does not name them.",
    s5: 'What the geometry supports',
    s5body: 'Gross extent along three axes, to about one voxel; the width of the surface at three heights along the longest axis; the area and (only if checks pass) enclosed volume; and surface geometry for research viewing. Closure checks do not establish physical scale or clinical or manufacturing suitability.',
    s6: 'What it cannot resolve',
    s7: 'What a clinician or technician would need next',
    s8: 'Provenance',
    mesh: 'Mesh',
    closed: 'Indexed closure and winding checks',
    topology: 'Boundary / non-manifold / inconsistent edges; non-manifold vertices; degenerate / duplicate triangles',
    yes: 'yes',
    no: 'no, ',
    vertices: 'vertices',
    triangles: 'triangles',
    occupied: 'occupied voxels',
    areaWord: 'area',
    volumeWord: 'volume',
    truncated: 'The surface touches the edge of the model box, so the shape is clipped there and its extents are lower bounds.',
    agreement: 'Mesh volume agrees with the occupied-voxel count to',
    generated: 'Generated',
    views: 'Views',
    viewsNote: "The two angles are the setup the operator declared. The page checks they are within 2 degrees of the model's fixed -10 and +10 degree views; it does not measure them, and it does not know how the tooth was actually positioned.",
    sample: 'bundled ACTA-DIRECT sample pair',
    own: 'files chosen by the operator',
    model: 'Model',
    classNote: 'class index {n} of {slots} slots, fixed by the page',
    licence: 'Licence',
    licenceNote: 'non-commercial, share-alike',
    research: 'Research use only.',
    slices: 'Surface width at three heights along the longest axis',
    height: 'Height along',
    width: 'Width',
    depth: 'Depth',
    figCaption: 'The shape as it was drawn on screen when this report was made. The orientation is not anatomical.',
    page: 'Page',
    run: 'Run',
    file: 'File',
    size: 'Size',
    angle: 'Angle',
    footer: 'Produced by the ProCAD scan page. The weights hash above can be checked against the published checkpoint; the view hashes against the two images used.',
  },
  ar: {
    title: 'تقرير تقدير الشكل',
    lede: 'ProCAD من Atlas Workbench. سطح خارجي لسنة واحدة معزولة، مُقدَّر داخل المتصفح من صورتين شعاعيتين.',
    banner: 'ليس قياسًا، وليس مسحًا، ولا يُستخدم سريريًا.',
    bannerBody: 'هذا التقدير بلا مقياس فيزيائي، ولم يُصنع من مسح لمريض. هو ناتج بحثي، ولا شيء فيه يُقرأ كبُعد لشخص.',
    s1: 'ما يصفه هذا التقرير',
    s1body: 'شبكة مثلثات اجتازت فحص الإغلاق واتجاه الأوجه لسطح خارجي لسنة، على شبكة 32 × 32 × 32، مُقدَّرة من صورتين شعاعيتين مُزاحتين. الإحداثيات إحداثيات الشبكة نفسها: معيارية وبلا وحدة. كل رقم أدناه بوحدات الشبكة.',
    s1bodyOpen: 'شبكة مثلثات لسطح خارجي لسنة، على شبكة 32 × 32 × 32، مُقدَّرة من صورتين شعاعيتين مُزاحتين. لم تجتز الشبكة فحوص الإغلاق واتجاه الأوجه، لذلك لا نعرض الحجم المحصور. الإحداثيات إحداثيات الشبكة، وكل رقم أدناه بوحدات الشبكة.',
    s2: 'ما صُنع منه',
    s2body: 'صورتان شعاعيتان لنفس السنة المعزولة، بينهما نحو عشرين درجة، شُغّلتا عبر موديل بحثي منشور داخل المتصفح الذي أنتج هذا الملف. لم يُرفع شيء ولم يشارك أي خادم. الصورتان ومقاساهما وزاويتاهما وبصماتهما مذكورة في قسم المصدر، مع بصمات الموديل.',
    s3: 'كيف عُرفت السنة',
    s3body: 'لم تُعرف. الصفحة لا تقرأ رقم سنة من الصورة ولا تطلبه: تمرّر رقم صنف ثابتًا للموديل مع كل زوج صور، فالأولوية الشكلية واحدة أيًّا كانت السنة في الصورتين.',
    s3operator: 'سجّل المشغّل هذه السنة لهذه التشغيلة:',
    s3none: 'لم تُسجَّل سنة لهذه التشغيلة.',
    s4: 'الأبعاد، والمحور الذي قيست عليه',
    axis: 'المحور',
    means: 'مقيس على',
    extent: 'المدى (وحدات الشبكة)',
    voxels: 'فوكسل',
    share: 'من الأطول',
    s4body: 'المحاور محاور الشبكة، لا التشريح. أيّها ميزي-داني أو تاجي-عنقي أو شدقي-لساني يعتمد على تأطير الصورتين، والصفحة لا تعرفه، فالتقرير لا يسمّيه.',
    s5: 'ما تدعمه الهندسة',
    s5body: 'المدى الكلي على ثلاثة محاور، بدقة فوكسل واحد تقريبًا؛ وعرض السطح على ثلاثة ارتفاعات على المحور الأطول؛ ومساحة الشبكة وحجمها إذا اجتازت فحص الإغلاق؛ وهندسة سطحية للعرض البحثي فقط. لا يثبت الفحص مقياسًا ماديًا أو صلاحية سريرية أو تصنيعية.',
    s6: 'ما لا تستطيع تحديده',
    s7: 'ما يحتاجه الطبيب أو الفنّي بعد ذلك',
    s8: 'المصدر والإسناد',
    mesh: 'الشبكة',
    closed: 'فحص الإغلاق واتجاه الأوجه',
    topology: 'حواف حدودية / غير مانيفولد / اتجاهات غير متسقة؛ رؤوس غير مانيفولد؛ مثلثات منعدمة / مكررة',
    yes: 'نعم',
    no: 'لا، ',
    vertices: 'رأس',
    triangles: 'مثلث',
    occupied: 'فوكسل مشغول',
    areaWord: 'المساحة',
    volumeWord: 'الحجم',
    truncated: 'السطح يلامس حافة صندوق الموديل، فالشكل مقطوع هناك ومداه حدّ أدنى.',
    agreement: 'حجم الشبكة يوافق عدد الفوكسل المشغول بنسبة',
    generated: 'أُنشئ',
    views: 'الصورتان',
    viewsNote: 'الزاويتان هما الإعداد الذي أعلنه المشغّل. الصفحة تتحقق أنهما في حدود درجتين من زاويتي الموديل الثابتتين −10 و+10، ولا تقيسهما، ولا تعرف كيف كانت السنة موضوعًا فعلًا.',
    sample: 'زوج ACTA-DIRECT المرفق',
    own: 'ملفات اختارها المشغّل',
    model: 'الموديل',
    classNote: 'رقم الصنف {n} من {slots} خانة، تختاره الصفحة ثابتًا',
    licence: 'الترخيص',
    licenceNote: 'غير تجاري، وبالمثل',
    research: 'للاستخدام البحثي فقط.',
    slices: 'عرض السطح على ثلاثة ارتفاعات على المحور الأطول',
    height: 'الارتفاع على',
    width: 'العرض',
    depth: 'العمق',
    figCaption: 'الشكل كما رُسم على الشاشة وقت إنشاء التقرير. الاتجاه ليس تشريحيًا.',
    page: 'الصفحة',
    run: 'التشغيلة',
    file: 'الملف',
    size: 'المقاس',
    angle: 'الزاوية',
    footer: 'أُنشئ بواسطة صفحة ProCAD scan. بصمة أوزان الموديل أعلاه يمكن مقابلتها بالنموذج المنشور، وبصمات الصورتين بالصور المستخدمة.',
  },
};

export function strings(lang) {
  return STRINGS[lang] || STRINGS.en;
}

function esc(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// A self-contained, printable HTML file: one file a clinician can be sent, with
// the numbers, the limits and the provenance, and the on-screen render embedded.
export function reportHtml(report, options = {}) {
  const t = strings(options.lang);
  const prose = PROSE[options.lang] || PROSE.en;
  const rtl = options.lang === 'ar';
  const g = report.geometry;
  const s = report.source;
  const m = report.model;
  const numbers = { voxels_across_longest: g.voxels_across_longest, voxel_mm_at_10mm: g.voxel_mm_at_10mm, voxel_mm_at_20mm: g.voxel_mm_at_20mm };
  const image = options.image ? `<figure class="fig"><img src="${esc(options.image)}" alt="${esc(t.title)}"><figcaption>${esc(t.figCaption)}</figcaption></figure>` : '';
  const views = s.views.map((v) => `<tr><td>${esc(v.slot)}</td><td>${esc(v.name)}</td><td class="num">${v.width} &times; ${v.height}</td><td class="num">${esc(v.angle_deg)}&deg;</td><td class="mono">${esc(v.sha256)}</td></tr>`).join('');
  const extents = g.extents.map((e) => `<tr><td><b>${e.axis}</b></td><td>${esc(prose.axes[e.axis] || e.meaning)}</td><td>${n3(e.extent)}</td><td>${Math.round(e.voxels)}</td><td>${pct(e.share)}</td></tr>`).join('');
  const slices = g.slices.map((x) => `<tr><td>${Math.round(x.fraction * 100)}%</td><td>${n3(x.width)}</td><td>${n3(x.depth)}</td></tr>`).join('');
  const limits = fillProse(prose.limits, numbers).map((l) => `<li><b>${esc(l.title)}.</b> ${esc(l.text)}</li>`).join('');
  const steps = fillProse(prose.steps, numbers).map((l) => `<li><b>${esc(l.title)}.</b> ${esc(l.text)}</li>`).join('');
  const tooth = report.subject.tooth_recorded
    ? `${esc(t.s3operator)} <b>${esc(report.subject.tooth_recorded)}</b>.`
    : esc(t.s3none);

  return `<!doctype html>
<html lang="${esc(options.lang || 'en')}"${rtl ? ' dir="rtl"' : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(t.title)} - ProCAD</title>
<style>
:root{color-scheme:light}
*{box-sizing:border-box}
body{margin:0;padding:28px 20px 60px;background:#f6f5f1;color:#1c2320;font:16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:820px;margin:0 auto;background:#fff;padding:32px 34px 40px;border:1px solid #dcd8cf;border-radius:10px}
h1{font-size:1.55rem;line-height:1.25;margin:0 0 6px}
h2{font-size:1.02rem;margin:30px 0 8px;padding-bottom:5px;border-bottom:1px solid #e6e2d9;letter-spacing:.01em}
p{margin:8px 0}
.lede{color:#4a5551;margin:0 0 18px}
.banner{border:2px solid #9d2f22;background:#fdf1ee;color:#7d2318;padding:12px 14px;border-radius:8px;margin:18px 0}
.banner b{display:block;font-size:1.02rem;margin-bottom:4px}
.banner p{margin:0;color:#7d2318}
table{border-collapse:collapse;width:100%;margin:10px 0 4px;font-size:.92rem}
th,td{text-align:start;padding:6px 8px;border-bottom:1px solid #e9e5dc;vertical-align:top}
th{font-weight:600;background:#faf8f3;color:#3b4642;font-size:.86rem}
.mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:.78rem;word-break:break-all;color:#4a5551;direction:ltr;unicode-bidi:isolate}
.num{direction:ltr;unicode-bidi:isolate}
ul{margin:8px 0;padding-inline-start:20px}
li{margin:7px 0}
.fig{margin:16px 0;text-align:center}
.fig img{max-width:100%;max-height:360px;width:auto;border:1px solid #e2ded4;border-radius:8px;background:#f2efe7}
.fig figcaption{font-size:.82rem;color:#5b6662;margin-top:6px}
.kv{font-size:.9rem;color:#3b4642}
.kv dt{font-weight:600;margin-top:8px}
.kv dd{margin:0;color:#4a5551}
.fine{font-size:.85rem;color:#5b6662;margin:6px 0 0}
footer{margin-top:28px;padding-top:12px;border-top:1px solid #e6e2d9;font-size:.82rem;color:#5b6662}
@media print{
  body{background:#fff;padding:0;font-size:13.5px;line-height:1.45}
  main{border:0;border-radius:0;padding:0;max-width:none}
  h1{font-size:1.3rem}
  h2{margin:18px 0 6px;break-after:avoid}
  table{break-inside:avoid}
  li{break-inside:avoid}
  .banner{break-inside:avoid;margin:12px 0}
  .fig{margin:10px 0}
  .fig img{max-height:210px}
  footer{margin-top:16px}
}
</style>
</head>
<body>
<main>
<h1>${esc(t.title)}</h1>
<p class="lede">${esc(t.lede)}</p>
<div class="banner"><b>${esc(t.banner)}</b><p>${esc(t.bannerBody)}</p></div>

<h2>${esc(t.s1)}</h2>
<p>${esc(g.closed ? t.s1body : t.s1bodyOpen)}</p>
${image}

<h2>${esc(t.s2)}</h2>
<p>${esc(t.s2body)}</p>

<h2>${esc(t.s3)}</h2>
<p>${esc(t.s3body)}</p>
<p>${tooth}</p>

<h2>${esc(t.s4)}</h2>
<table>
<thead><tr><th>${esc(t.axis)}</th><th>${esc(t.means)}</th><th>${esc(t.extent)}</th><th>${esc(t.voxels)}</th><th>${esc(t.share)}</th></tr></thead>
<tbody>${extents}</tbody>
</table>
<p>${esc(t.s4body)}</p>
<p class="fine">${esc(t.slices)}</p>
<table>
<thead><tr><th>${esc(t.height)} ${esc(g.longest_axis)}</th><th>${esc(t.width)}</th><th>${esc(t.depth)}</th></tr></thead>
<tbody>${slices}</tbody>
</table>
<p class="kv">${esc(t.mesh)}: ${g.vertices} ${esc(t.vertices)}, ${g.triangles} ${esc(t.triangles)}, ${g.occupied_voxels} ${esc(t.occupied)} &middot; ${esc(t.closed)}: ${g.closed ? esc(t.yes) : esc(t.no)} &middot; ${esc(t.areaWord)} ${n3(g.area)} &middot; ${esc(t.volumeWord)} ${n3(g.volume)} (${esc(t.agreement)} ${pct(g.volume_agreement)})</p>
<p class="kv">${esc(t.topology)}: ${g.boundary_edges ?? "-"} / ${g.non_manifold_edges ?? "-"} / ${g.inconsistent_edges ?? "-"}; ${g.non_manifold_vertices ?? "-"}; ${g.degenerate_triangles ?? "-"} / ${g.duplicate_triangles ?? "-"}</p>
${g.touches_volume_boundary ? `<p><b>${esc(t.truncated)}</b></p>` : ''}

<h2>${esc(t.s5)}</h2>
<p>${esc(t.s5body)}</p>

<h2>${esc(t.s6)}</h2>
<ul>${limits}</ul>

<h2>${esc(t.s7)}</h2>
<ul>${steps}</ul>

<h2>${esc(t.s8)}</h2>
<dl class="kv">
<dt>${esc(t.generated)}</dt><dd>${esc(stamp(report.generated_at))}</dd>
<dt>${esc(t.views)}</dt><dd>${esc(s.input_source === 'bundled_acta_direct' ? t.sample : t.own)}</dd>
<dt>${esc(t.model)}</dt><dd>${esc(m.id)}<br><span class="mono">weights ${esc(m.weights_sha256)}</span><br><span class="mono">metadata ${esc(m.metadata_sha256)}</span><br>${esc(t.classNote.replace('{n}', m.class_index).replace('{slots}', m.class_slots))}</dd>
<dt>${esc(t.page)}</dt><dd>${esc(report.page)}</dd>
<dt>${esc(t.run)}</dt><dd>${esc(report.source.run_id)}</dd>
<dt>${esc(t.licence)}</dt><dd>${esc(LICENCE)}: ${esc(t.licenceNote)}. ${esc(t.research)}</dd>
</dl>
<table>
<thead><tr><th>${esc(t.views)}</th><th>${esc(t.file)}</th><th>${esc(t.size)}</th><th>${esc(t.angle)}</th><th>SHA-256</th></tr></thead>
<tbody>${views}</tbody>
</table>
<p class="fine">${esc(t.viewsNote)}</p>
<footer>${esc(t.footer)}</footer>
</main>
</body>
</html>
`;
}
