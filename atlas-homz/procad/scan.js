// The ProCAD scan page: two radiographs in, the published checkpoint's 3D shape
// out, on the visitor's own device. No upload, no server inference, no fake mesh.
import { prepareImages, backprojectViews, surfaceFromLogits, toObj, lumaToValues, PIXELS, SIZE } from './prep.mjs';
import { buildReport, reportHtml, reportJson } from './report.mjs';

const $ = (id) => document.getElementById(id);
const ar = (document.documentElement.lang || 'en').startsWith('ar');
const strings = $('pc-input-source').dataset;
const maxFileBytes = 20 * 1024 * 1024;
function imageType(bytes) {
  const b = new Uint8Array(bytes);
  if ([137,80,78,71,13,10,26,10].every((v,i) => b[i] === v)) return 'image/png';
  if (b[0] === 255 && b[1] === 216 && b[2] === 255) return 'image/jpeg';
  return null;
}
const say = (message, state) => {
  const el = $('pc-status');
  el.textContent = message || '';
  el.dataset.state = state || '';
};
const T = {
  en: {
    reading: 'Reading the two views…', running: 'Running the checkpoint in this browser…',
    building: 'Building the surface…', done: 'Shape estimated from the two views. Coordinates are normalized: no physical scale is calibrated, and the checkpoint cannot tell a −10° view from a +10° one, so the shape says nothing about the angle.',
    needBoth: 'Choose both views: A (mesial, about −10°) and C (distal, about +10°).',
    sameSize: 'The two views must be the same size, as they come from the same detector.',
    small: 'Each view has to be at least 64 by 64 pixels.',
    noRegion: 'No tooth-shaped region was found in the view. Crop to one isolated tooth with margin around it.',
    angle: 'Keep the angles within ±2° of −10° and +10°, which is what the checkpoint was trained on.',
    flat: 'One view is blank or has no contrast. Choose a different image.',
    failed: 'The estimate could not finish: ',
    example: 'Loading the ACTA-DIRECT example…', reset: 'Cleared.',
    noHash: 'The two views could not be hashed, so there is no report: a report that cannot name the images it was made from cannot be checked by anyone reading it.',
    stale: 'The views changed while this run was going, so its result was thrown away. Run it again.',
    alike: 'These two views are the same picture to within {r}. The checkpoint reads a fixed −10° and +10° pair and cannot tell the two apart in its output, so it would return a confident shape that means nothing. Use two genuinely different views.',
  },
  ar: {
    reading: 'بيقرا الصورتين…', running: 'بيشغّل الموديل جوه المتصفح…',
    building: 'بيبني السطح…', done: 'الشكل اتقدّر من الصورتين. الإحداثيات معيارية: مفيش مقياس فيزيائي معاير، والموديل ما بيفرّقش بين صورة بزاوية −10° وصورة بزاوية +10°، فالشكل ما بيقولش حاجة عن الزاوية.',
    needBoth: 'اختار الصورتين: A (ميزيال، حوالي −10°) و C (ديستال، حوالي +10°).',
    sameSize: 'الصورتين لازم يكونوا نفس المقاس، لأنهم من نفس الكاشف.',
    small: 'كل صورة لازم تكون 64×64 بكسل على الأقل.',
    noRegion: 'مفيش منطقة بشكل سنة في الصورة. اقصّ على سنة واحدة بس بهامش حواليها.',
    angle: 'خلّي الزوايا في حدود ±2° من −10° و+10°، لأن الموديل اتدرب عليها.',
    flat: 'في صورة فاضية أو كلها درجة واحدة. اختار صورة تانية.',
    failed: 'التقدير مكملش: ',
    example: 'بيحمّل مثال ACTA-DIRECT…', reset: 'اتفضّى.',
    noHash: 'مش عارفين نحسب بصمة الصورتين، فمفيش تقرير: التقرير اللي مش بيسمّي الصور اللي اتعمل منها مفيش حد يقدر يتأكد منه.',
    stale: 'الصور اتغيّرت والنتيجة بتتحسب، فالنتيجة دي اترمت. شغّلها تاني.',
    alike: 'الصورتين دول نفس الصورة تقريبًا (تشابه {r}). الموديل بيقرا زوج ثابت −10° و+10° وما بيفرّقش بينهم في الناتج، فكان هيرجّع شكل واثق وما بيعنيش حاجة. استخدم صورتين مختلفين فعلًا.',
  },
}[ar ? 'ar' : 'en'];

/* The report card's own wording. The report file carries its copy in
   report.mjs; this is only the card that offers it. */
const RC = {
  en: {
    title: 'The report', tag: 'a page you can send',
    lede: 'A one-page report built from this estimate: the dimensions and the axis each is measured on, what the geometry supports, what it cannot resolve, and what a clinician or technician would need next. It says what it was made from and what it is not.',
    extent: 'extent, X × Y × Z (grid units)', closed: 'closure / winding checks passed', open: 'closure / winding checks failed',
    yes: 'yes', no: 'no',
    voxel: 'one voxel, of the longest axis',
    tooth: 'Tooth, as recorded by you (optional)', toothHint: 'e.g. 16',
    toothNote: 'The page does not read a tooth number from the radiographs: it passes a fixed class index to the model. So this field records what you say, not what the image shows.',
    html: 'Download the report (.html)', json: 'Download the report data (.json)',
    note: 'The report carries no millimetre value, no internal anatomy and no named landmarks, and it says so in the file. It also carries the two image names and hashes, the model hashes, and the date.',
  },
  ar: {
    title: 'التقرير', tag: 'صفحة قابلة للإرسال',
    lede: 'تقرير من صفحة واحدة مبني على هذا التقدير: الأبعاد والمحور الذي قُيست عليه، وما تدعمه الهندسة، وما لا تستطيع تحديده، وما يحتاجه الطبيب أو الفنّي بعد ذلك. يقول مما صُنع وما ليس هو.',
    extent: 'المدى، X × Y × Z (وحدات الشبكة)', closed: 'اجتاز فحص الإغلاق والاتجاه', open: 'لم يجتز فحص الإغلاق والاتجاه',
    yes: 'نعم', no: 'لا',
    voxel: 'فوكسل واحد، من المحور الأطول',
    tooth: 'السنة كما تسجّلها أنت (اختياري)', toothHint: 'مثال: 16',
    toothNote: 'الصفحة لا تقرأ رقم السنة من الصورتين: تمرّر رقم صنف ثابتًا للموديل. فالحقل يسجّل ما تقوله أنت، لا ما تُظهره الصورة.',
    html: 'نزّل التقرير (.html)', json: 'نزّل بيانات التقرير (.json)',
    note: 'التقرير لا يحمل قيمة بالمليمتر ولا تشريحًا داخليًا ولا معالم مسمّاة، وهو يقول ذلك في الملف. ويحمل اسمي الصورتين وبصمتيهما وبصمات الموديل والتاريخ.',
  },
}[ar ? 'ar' : 'en'];


/* ---- the case line -------------------------------------------------------
   A manifest on disk that cannot be matched to what is on screen is provenance
   for us, not for the reader. The case identifier is shown here, written into
   the .obj header and carried in the manifest and the report, so the three can
   be matched in both directions. */
const CASE_T = {
  en: { label: 'Case', run: 'run', note: 'The same identifier is written into the .obj and the report.' },
  ar: { label: 'الحالة', run: 'تشغيل', note: 'نفس المعرّف مكتوب في ملف .obj وفي التقرير.' },
  de: { label: 'Fall', run: 'Lauf', note: 'Dieselbe Kennung steht in der .obj-Datei und im Bericht.' },
  fr: { label: 'Cas', run: 'exécution', note: 'Le même identifiant est écrit dans le .obj et dans le rapport.' },
  es: { label: 'Caso', run: 'ejecución', note: 'El mismo identificador está escrito en el .obj y en el informe.' },
  ru: { label: 'Случай', run: 'запуск', note: 'Тот же идентификатор записан в .obj и в отчёте.' },
  hi: { label: 'केस', run: 'रन', note: 'यही पहचान .obj फ़ाइल और रिपोर्ट में लिखी है।' },
  'zh-hans': { label: '病例', run: '运行', note: '同一标识写入 .obj 文件和报告。' },
};
const caseLang = ar ? 'ar' : ((document.documentElement.lang || 'en').toLowerCase());
const caseWords = CASE_T[caseLang] || CASE_T[caseLang.split('-')[0]] || CASE_T.en;

function showCaseLine(caseId, run) {
  let el = document.getElementById('pc-case');
  if (!el) {
    const source = document.getElementById('pc-result-source');
    if (!source || !source.parentNode || typeof document.createElement !== 'function') return;
    el = document.createElement('p');
    el.id = 'pc-case';
    el.className = 'fine';
    source.parentNode.insertBefore(el, source.nextSibling);
  }
  const a = String(run.a.sha256 || '').slice(0, 12), c = String(run.c.sha256 || '').slice(0, 12);
  /* One text assignment, with Unicode isolates around the identifier (LRI ... PDI), so the Latin
     id reads left to right inside an Arabic sentence without building extra elements. Building a
     bdi and a text node threw in the page harness and killed the run before the downloads were
     enabled: nothing that can throw belongs between a finished result and its files. */
  el.textContent = caseWords.label + ' \u2066' + caseId + ' \u00b7 A ' + a + ' \u00b7 C ' + c +
    ' \u00b7 ' + caseWords.run + ' ' + run.id + '\u2069 ' + caseWords.note;
  el.hidden = false;
}

/* ------------------------------------------------------------- decoding */
const canvas = document.createElement('canvas');
const ctx = canvas.getContext('2d', { willReadFrequently: true });

async function decodeBlob(blob, label) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(blob);
  } catch {
    throw new Error(strings.badFormat);
  }
  const { width, height } = bitmap;
  try {
    if (width < 64 || height < 64 || width * height > 6000000) throw new Error(strings.badSize);
    canvas.width = width;
    canvas.height = height;
    ctx.drawImage(bitmap, 0, 0);
  } finally {
    bitmap.close();
  }
  const data = ctx.getImageData(0, 0, width, height).data;
  return { values: lumaToValues(data, width, height), width, height };
}

async function digest(buffer) {
  try {
    const hash = await crypto.subtle.digest('SHA-256', buffer);
    return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return '';
  }
}

/* --------------------------------------------------------------- state */
const state = { a: null, b: null, c: null, surface: null, obj: null, manifest: null, report: null, rot: { x: -0.45, y: 0.55 }, zoom: 1, spin: false, busy: false, source: 'own' };

/* -------------------------------------------------------------- render */
const view = $('pc-canvas');
const vctx = view.getContext('2d');

function resizeView() {
  const rect = view.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  view.width = Math.max(240, Math.round(rect.width * dpr));
  view.height = Math.round(Math.max(220, rect.width * 0.78) * dpr);
  draw();
}

function draw() {
  const surface = state.surface;
  vctx.setTransform(1, 0, 0, 1, 0, 0);
  vctx.clearRect(0, 0, view.width, view.height);
  if (!surface) return;
  const W = view.width;
  const H = view.height;
  const cosY = Math.cos(state.rot.y);
  const sinY = Math.sin(state.rot.y);
  const cosX = Math.cos(state.rot.x);
  const sinX = Math.sin(state.rot.x);
  const scale = Math.min(W, H) * 0.95 * state.zoom;
  const points = surface.points;
  const n = points.length / 3;
  const px = new Float32Array(n);
  const py = new Float32Array(n);
  const pz = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = points[i * 3];
    const y = points[i * 3 + 1];
    const z = points[i * 3 + 2];
    const x1 = x * cosY + z * sinY;
    const z1 = -x * sinY + z * cosY;
    const y1 = y * cosX - z1 * sinX;
    const z2 = y * sinX + z1 * cosX;
    const depth = z2 + 2.4;
    const k = scale / depth;
    px[i] = W / 2 + x1 * k;
    py[i] = H / 2 - y1 * k;
    pz[i] = depth;
  }
  const idx = surface.indices;
  const order = [];
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i];
    const b = idx[i + 1];
    const c = idx[i + 2];
    order.push([(pz[a] + pz[b] + pz[c]) / 3, a, b, c]);
  }
  order.sort((m, o) => o[0] - m[0]);
  const light = [0.42, -0.62, 0.66];
  for (const [, a, b, c] of order) {
    const ax = px[a], ay = py[a];
    const bx = px[b], by = py[b];
    const cx = px[c], cy = py[c];
    // flat shading from the screen-space normal
    const nx = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    const shade = Math.max(0.18, Math.min(1, Math.abs(nx) / 900));
    const tone = 0.55 + 0.45 * shade;
    vctx.fillStyle = `rgb(${Math.round(214 * tone)},${Math.round(206 * tone)},${Math.round(184 * tone)})`;
    vctx.strokeStyle = `rgba(90,86,74,${0.18 + 0.2 * shade})`;
    vctx.lineWidth = 0.6;
    vctx.beginPath();
    vctx.moveTo(ax, ay);
    vctx.lineTo(bx, by);
    vctx.lineTo(cx, cy);
    vctx.closePath();
    vctx.fill();
    vctx.stroke();
  }
  void light;
}

let pointer = null;
view.addEventListener('pointerdown', (event) => {
  if (!state.surface || event.button !== 0 || pointer) return;
  view.focus();
  pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
  view.setPointerCapture(event.pointerId);
});
view.addEventListener('pointermove', (event) => {
  if (event.pointerId !== pointer?.id) return;
  state.rot.y += (event.clientX - pointer.x) * 0.01;
  state.rot.x += (event.clientY - pointer.y) * 0.01;
  pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
  draw();
});
for (const event of ['pointerup','pointercancel','lostpointercapture']) view.addEventListener(event, e => {
  if (pointer?.id === e.pointerId) pointer = null;
});
view.addEventListener('keydown', event => {
  if (!state.surface || event.altKey || event.ctrlKey || event.metaKey) return;
  const k = event.key;
  if (k === 'ArrowLeft') state.rot.y -= .15;
  else if (k === 'ArrowRight') state.rot.y += .15;
  else if (k === 'ArrowUp') state.rot.x -= .15;
  else if (k === 'ArrowDown') state.rot.x += .15;
  else if (k === '+' || k === '=') state.zoom = Math.min(2.4, state.zoom * 1.12);
  else if (k === '-') state.zoom = Math.max(.5, state.zoom / 1.12);
  else if (k === 'Home') { state.zoom = 1; state.rot = { x: -.45, y: .55 }; }
  else return;
  event.preventDefault();
  draw();
});
view.addEventListener('wheel', (event) => {
  if (!state.surface || document.activeElement !== view) return;
  event.preventDefault();
  state.zoom = Math.max(0.5, Math.min(2.4, state.zoom * (event.deltaY > 0 ? 0.94 : 1.06)));
  draw();
}, { passive: false });
window.addEventListener('resize', resizeView);

let spinFrame = 0;
function spinLoop() {
  if (!state.spin) return;
  state.rot.y += 0.012;
  draw();
  spinFrame = requestAnimationFrame(spinLoop);
}
$('pc-spin').addEventListener('click', (event) => {
  if (!state.surface) return;
  state.spin = !state.spin;
  event.currentTarget.setAttribute('aria-pressed', String(state.spin));
  if (state.spin) spinLoop();
  else cancelAnimationFrame(spinFrame);
});

/* --------------------------------------------------------------- files */
const loadEpoch = { a: 0, c: 0 };
const fileErrors = { a: '', c: '' };
const fileUiCopy = ({
  en: ['The selected file is not a readable PNG or JPEG image.', 'Both files must finish loading successfully before continuing.'],
  ar: ['الملف المختار مش صورة PNG أو JPEG قابلة للقراءة.', 'لازم الملفين يتحمّلوا بنجاح قبل المتابعة.'],
  de: ['Die gewählte Datei ist kein lesbares PNG- oder JPEG-Bild.', 'Beide Dateien müssen erfolgreich geladen sein.'],
  es: ['El archivo elegido no es una imagen PNG o JPEG legible.', 'Ambos archivos deben cargarse correctamente para continuar.'],
  fr: ['Le fichier choisi n’est pas une image PNG ou JPEG lisible.', 'Les deux fichiers doivent être chargés correctement pour continuer.'],
  ru: ['Выбранный файл не является читаемым изображением PNG или JPEG.', 'Для продолжения оба файла должны успешно загрузиться.'],
  hi: ['चुनी गई फ़ाइल पढ़ने योग्य PNG या JPEG छवि नहीं है।', 'आगे बढ़ने से पहले दोनों फ़ाइलें सफलतापूर्वक लोड होनी चाहिए।'],
  'zh-hans': ['所选文件不是可读取的 PNG 或 JPEG 图像。', '继续前，两个文件都必须成功加载。']
})[document.documentElement.lang.toLowerCase()] || ['The selected file is not a readable PNG or JPEG image.', 'Both files must finish loading successfully before continuing.'];
function fileUiStatus(id, anchor, control) {
  let el = $(id);
  if (!el) {
    el = document.createElement('p');
    el.id = id;
    el.className = 'status';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    anchor.insertAdjacentElement('afterend', el);
    const described = (control.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
    if (!described.includes(id)) described.push(id);
    control.setAttribute('aria-describedby', described.join(' '));
  }
  return el;
}
function setFileError(slot, message) {
  fileErrors[slot] = message || '';
  const input = $(`pc-${slot}`);
  const reason = fileUiStatus(`pc-${slot}-reason`, input.parentElement, input);
  reason.textContent = fileErrors[slot];
  reason.hidden = !fileErrors[slot];
  reason.dataset.state = fileErrors[slot] ? 'error' : '';
  input.setAttribute('aria-invalid', fileErrors[slot] ? 'true' : 'false');
}
function showSource() {
  const source = $('pc-input-source');
  source.textContent = source.dataset[state.source];
}
function switchSource(source) {
  state.source = source;
  for (const slot of ['a','c']) {
    ++loadEpoch[slot];
    state[slot] = null;
    setFileError(slot, '');
    $(`pc-${slot}`).value = '';
    syncPickName(`pc-${slot}`);
  }
  showSource();
}

async function loadFile(input, slot) {
  const file = input.files && input.files[0];
  // A picked file must never be paired with one half of the reference example.
  if (state.source === 'sample') {
    state.source = 'own';
    for (const key of ['a','c']) {
      ++loadEpoch[key];
      state[key] = null;
      setFileError(key, '');
      if (key !== slot) $(`pc-${key}`).value = '';
    }
    showSource();
  }
  const epoch = ++loadEpoch[slot];
  const previousFileError = fileErrors[slot];
  setFileError(slot, '');
  if (previousFileError && $('pc-status').textContent === previousFileError) {
    const remainingError = fileErrors.a || fileErrors.c;
    say(remainingError, remainingError ? 'bad' : '');
  }
  state[slot] = null;
  invalidate();
  updateReady();
  draw();
  if (!file) return;
  try {
    if (file.size > maxFileBytes) throw new Error(strings.badSize);
    const buffer = await file.arrayBuffer();
    const type = imageType(buffer);
    if (!type) throw new Error(strings.badFormat);
    const decoded = await decodeBlob(new Blob([buffer], { type }), file.name);
    decoded.name = file.name;
    decoded.sha256 = await digest(buffer);
    decoded.bytes = buffer.byteLength;
    if (loadEpoch[slot] !== epoch) return;
    state[slot] = decoded;
    updateReady();
    const remainingError = fileErrors.a || fileErrors.c;
    say(remainingError, remainingError ? 'bad' : '');
  } catch (error) {
    if (loadEpoch[slot] === epoch) {
      const raw = String(error.message || error);
      const message = raw === strings.badFormat ? fileUiCopy[0] : raw;
      setFileError(slot, message);
      say(message, 'bad');
    }
  }
}

/* The native file input is hidden, so its own filename line is gone too: the button
   beside it carries the page's wording, and takes the chosen file's name once there
   is one. */
function syncPickName(id) {
  const input = $(id);
  if (!input) return;
  const btn = input.parentElement && input.parentElement.querySelector('.filepick-btn');
  if (!btn) return;
  if (!btn.dataset.pick) btn.dataset.pick = btn.textContent;
  const picked = input.files && input.files[0];
  btn.textContent = picked ? picked.name : btn.dataset.pick;
  if (picked) btn.title = picked.name; else btn.removeAttribute('title');
}

for (const [id, slot] of [['pc-a', 'a'], ['pc-c', 'c']]) {
  const input = $(id);
  if (!input) continue;
  input.addEventListener('change', async (event) => {
    syncPickName(id);
    await loadFile(event.target, slot);
  });
}

function updateReady() {
  const ready = Boolean(state.a && state.c) && !state.busy;
  const run = $('pc-run');
  run.disabled = !ready;
  const reason = fileUiStatus('pc-ready-reason', run.parentElement, run);
  reason.textContent = state.a && state.c ? '' : fileUiCopy[1];
  reason.hidden = !reason.textContent;
}

/* An estimate belongs to the pair it was made from. When either view, either angle or the whole
   page changes, the estimate on screen and the two files it can be exported as stop describing
   anything, so they go: a disabled button is better than an artifact with the wrong provenance. */
function invalidate() {
  state.surface = null;
  state.obj = null;
  state.manifest = null;
  state.runId = 0;
  $('pc-result-stage').hidden = true;
  $('pc-result-empty').hidden = false;
  $('pc-result-source').hidden = true;
  const spin = $('pc-spin');
  if (spin) { spin.disabled = true; spin.setAttribute('aria-pressed', 'false'); }
  state.spin = false;
  cancelAnimationFrame(spinFrame);
  const obj = $('pc-obj');
  const man = $('pc-manifest');
  const stats = $('pc-stats-wrap');
  const notes = $('pc-notes');
  if (obj) obj.disabled = true;
  if (man) man.disabled = true;
  if (stats) stats.hidden = true;
  if (notes) notes.hidden = true;
  state.report = null;
  const card = $('pc-report');
  if (card) card.hidden = true;
  for (const id of ['pc-report-html', 'pc-report-json']) {
    const button = $(id);
    if (button) button.disabled = true;
  }
}

$('pc-example').addEventListener('click', async () => {
  switchSource('sample');
  const epochs = { a: loadEpoch.a, c: loadEpoch.c };
  const current = () => loadEpoch.a === epochs.a && loadEpoch.c === epochs.c;
  invalidate();
  updateReady();
  draw();
  say(T.example);
  try {
    const [a, c] = await Promise.all([
      ...['a','c'].map(async (slot) => {
        const response = await fetch('/procad/example-' + slot + '.png');
        if (!response.ok) throw new Error('Example image not available');
        return response.blob();
      }),
    ]);
    const decodedViews = {};
    for (const [blob, slot, name] of [[a, 'a', 'ACTA-DIRECT 0058.1'], [c, 'c', 'ACTA-DIRECT 0058.5']]) {
      const buffer = await blob.arrayBuffer();
      const decoded = await decodeBlob(new Blob([buffer], { type: 'image/png' }), name);
      decoded.name = name;
      decoded.sha256 = await digest(buffer);
      decoded.bytes = buffer.byteLength;
      if (!current()) return;
      decodedViews[slot] = decoded;
    }
    if (!current()) return;
    Object.assign(state, decodedViews);
    invalidate();
    $('pc-angle-a').value = '-10';
    $('pc-angle-c').value = '10';
    updateReady();
    say(ar ? 'المثال اتحمّل. دوس «قدّر الشكل».' : 'Example loaded. Press Estimate the shape.');
  } catch (error) {
    if (current()) say(String(error.message || error), 'bad');
  }
});

for (const id of ['pc-angle-a', 'pc-angle-c']) $(id).addEventListener('input', () => {
  invalidate();
  draw();
});

/* ---------------------------------------------------------------- run */
const worker = new Worker('/procad/worker.js?v=verified-artifacts-1', { type: 'module' });
let jobId = 0;
let runSeq = 0;
let pending = null;

worker.addEventListener('message', (event) => {
  if (!pending || event.data.id !== pending.id) return;
  const { logits, checkpoint, error } = event.data;
  if (error) pending.reject(new Error(error));
  else if (!/^[0-9a-f]{64}$/.test(checkpoint?.weights_sha256 || '') ||
           !/^[0-9a-f]{64}$/.test(checkpoint?.metadata_sha256 || '')) {
    pending.reject(new Error('Checkpoint provenance is unavailable. Reload and try again.'));
  } else pending.resolve({ logits, checkpoint });
  pending = null;
});
worker.addEventListener('error', () => {
  if (pending) { pending.reject(new Error('worker')); pending = null; }
});

function runModel(features, fdi) {
  const id = ++jobId;
  return new Promise((resolve, reject) => {
    pending = { id, resolve, reject };
    worker.postMessage({ id, features: features.buffer, fdi }, [features.buffer]);
  });
}

$('pc-run').addEventListener('click', async () => {
  if (state.busy || !state.a || !state.c) return say(T.needBoth, 'bad');
  const angleA = Number($('pc-angle-a').value);
  const angleC = Number($('pc-angle-c').value);
  if (!Number.isFinite(angleA) || !Number.isFinite(angleC) || Math.abs(angleA + 10) > 2 || Math.abs(angleC - 10) > 2) return say(T.angle, 'bad');
  if (state.a.width !== state.c.width || state.a.height !== state.c.height) return say(T.sameSize, 'bad');
  if (state.a.sha256 && state.a.sha256 === state.c.sha256) return say(strings.sameFile, 'bad');
  // Retrying is a new attempt; don't leave an earlier result available if this check fails.
  invalidate();
  draw();
  state.busy = true;
  updateReady();
  $('pc-run').disabled = true;
  say(T.reading);
  /* Everything this run uses is copied once, here: the images, their hashes, the angles. A view
     replaced while the model is running cannot reach the result or the manifest, because neither
     reads state again. */
  const run = {
    id: ++runSeq,
    source: state.source,
    a: { name: state.a.name, sha256: state.a.sha256, width: state.a.width, height: state.a.height, values: state.a.values },
    c: { name: state.c.name, sha256: state.c.sha256, width: state.c.width, height: state.c.height, values: state.c.values },
    angleA: angleA,
    angleC: angleC,
  };
  state.runId = run.id;
  try {
    const views = [run.a.values, null, run.c.values];
    let prepared;
    try {
      prepared = prepareImages(views, run.a.width, run.a.height);
    } catch (error) {
      const message = error.code === 'views_too_alike' ? T.alike.replace('{r}', (error.correlation || 0).toFixed(3))
        : error.code === 'flat_view' ? T.flat : error.code === 'same_view' ? strings.sameFile
        : error.message && error.message.includes('tooth-shaped') ? T.noRegion : error.message;
      throw new Error(message);
    }
    say(T.running);
    await new Promise((r) => setTimeout(r, 30));
    const features = backprojectViews(prepared, [0, 2]);
    const { logits, checkpoint } = await runModel(features, 5);
    /* If the page moved on while the model ran, this result belongs to a pair that is no longer on
       screen. It is thrown away rather than shown, and the buttons stay disabled. */
    if (run.id !== state.runId) return;
    say(T.building);
    const surface = surfaceFromLogits(logits);
    state.surface = surface;
    const box = bounds(surface.points);
    /* A case identifier the reader can match between the screen, the mesh and the report. It is
       taken from the two input hashes, so the same pair of views always names the same case. */
    const caseId = 'PC-' + String(run.a.sha256 || '').slice(0, 6) + '-' + String(run.c.sha256 || '').slice(0, 6);
    state.caseId = caseId;
    state.obj = toObj(surface, {
      views: run.source === 'sample' ? 'bundled ACTA-DIRECT pair (A and C)' : 'user-selected pair (A and C)',
      case_id: caseId,
      inputs: 'A ' + String(run.a.sha256 || '').slice(0, 16) + ' C ' + String(run.c.sha256 || '').slice(0, 16),
    });
    state.manifest = {
      tool: 'ProCAD scan, Atlas Workbench',
      input_source: run.source === 'sample' ? 'bundled_acta_direct' : 'user_selected',
      model: 'minagayid/procad-tooth-shape-research (32^3 occupancy checkpoint, CC BY-NC-SA 4.0)',
      model_sha256: checkpoint.weights_sha256,
      model_metadata_sha256: checkpoint.metadata_sha256,
      model_digest_scope: 'browser weights.bin and weights.json; not the original ONNX package',
      inference: 'the forward pass runs in this browser, in a worker, on the two images named here; nothing is uploaded',
      run_id: run.id,
      case_id: caseId,
      views: [
        { slot: 'A', name: run.a.name, width: run.a.width, height: run.a.height, angle_deg: run.angleA, sha256: run.a.sha256 },
        { slot: 'C', name: run.c.name, width: run.c.width, height: run.c.height, angle_deg: run.angleC, sha256: run.c.sha256 },
      ],
      grid: [SIZE, SIZE, SIZE],
      crop_pixels: PIXELS,
      occupied_voxels: surface.occupied,
      vertices: surface.points.length / 3,
      triangles: surface.indices.length / 3,
      bounding_box_grid_units: box,
      coordinate_system: 'normalized, dimensionless, no physical scale',
      research_only: true,
      at: new Date().toISOString(),
    };
    /* The report is built from the same surface, the same hashes and the same
       run as the manifest: one estimate, described twice, for two readers.
       Both image hashes have to be there. A report with empty hashes and no case id is a document
       that looks like evidence and cannot be traced: it names neither the images it came from nor
       a case anyone can match. When the hashes cannot be computed the estimate still stands on the
       page, and there is no report. */
    const hashed = /^[0-9a-f]{64}$/.test(String(run.a.sha256 || '')) && /^[0-9a-f]{64}$/.test(String(run.c.sha256 || ''));
    try {
      if (!hashed) throw new Error('no hash');
      state.report = buildReport({
        surface,
        views: [
          { slot: 'A', name: run.a.name, width: run.a.width, height: run.a.height, angle_deg: run.angleA, sha256: run.a.sha256 },
          { slot: 'C', name: run.c.name, width: run.c.width, height: run.c.height, angle_deg: run.angleC, sha256: run.c.sha256 },
        ],
        input_source: run.source === 'sample' ? 'bundled_acta_direct' : 'user_selected',
        page: location.origin + location.pathname,
        crop_pixels: PIXELS,
        weights_sha256: checkpoint.weights_sha256,
        metadata_sha256: checkpoint.metadata_sha256,
        run_id: run.id,
        case_id: caseId,
        tooth: $('pc-tooth') ? $('pc-tooth').value : '',
      });
    } catch {
      /* A report that cannot be built must not take the estimate down with it. */
      state.report = null;
    }
    $('pc-stats').innerHTML = [
      [surface.occupied, ar ? 'فوكسل مشغول' : 'occupied voxels'],
      [surface.indices.length / 3, ar ? 'مثلث' : 'triangles'],
      [box.map((v) => v.toFixed(2)).join(' × '), ar ? 'المدى (وحدات الشبكة)' : 'extent (grid units)'],
    ].map(([value, label]) => `<li><b>${value}</b><span>${label}</span></li>`).join('');
    const source = $('pc-result-source');
    source.hidden = false;
    source.textContent = source.dataset[run.source];
    showCaseLine(caseId, run);
    $('pc-result-stage').hidden = false;
    $('pc-result-empty').hidden = true;
    $('pc-stats-wrap').hidden = false;
    $('pc-spin').disabled = false;
    $('pc-obj').disabled = false;
    $('pc-manifest').disabled = false;
    $('pc-notes').hidden = false;
    renderReportCard(state.report);
    resizeView();
    draw();
    say(hashed ? T.done : T.noHash, hashed ? 'ok' : 'bad');
  } catch (error) {
    if (run.id === state.runId) say(T.failed + String((error && error.message) || error), 'bad');
  } finally {
    state.busy = false;
    updateReady();
  }
});

function bounds(points) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < points.length; i += 3) {
    if (points[i] < minX) minX = points[i];
    if (points[i] > maxX) maxX = points[i];
    if (points[i + 1] < minY) minY = points[i + 1];
    if (points[i + 1] > maxY) maxY = points[i + 1];
    if (points[i + 2] < minZ) minZ = points[i + 2];
    if (points[i + 2] > maxZ) maxZ = points[i + 2];
  }
  return [maxX - minX, maxY - minY, maxZ - minZ];
}

function save(text, name, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
$('pc-obj').addEventListener('click', () => state.obj && save(state.obj, 'procad-shape-estimate.obj', 'text/plain'));
$('pc-manifest').addEventListener('click', () => state.manifest && save(JSON.stringify(state.manifest, null, 2) + '\n', 'procad-manifest.json', 'application/json'));
$('pc-reset').addEventListener('click', () => {
  switchSource('own');
  invalidate();
  state.rot = { x: -0.45, y: 0.55 };
  state.zoom = 1;
  $('pc-angle-a').value = '-10';
  $('pc-angle-c').value = '10';
  /* The tooth number is part of the case, not a setting: it used to survive Clear, so the next
     estimate's report carried the tooth recorded for the pair before it - a value about one
     radiograph pair printed on a report about another. Clear means clear. */
  if ($('pc-tooth')) $('pc-tooth').value = '';
  if (state.report && state.report.subject) {
    state.report.subject.tooth_recorded = null;
    state.report.subject.tooth_source = 'not recorded';
  }
  updateReady();
  draw();
  say(T.reset);
});

/* ------------------------------------------------------------- the report */
/* Built here rather than in the page template so the eight localized routes
   stay one template: the card only exists when there is an estimate to
   describe. */
const reportCard = document.createElement('section');
reportCard.className = 'hd-card';
reportCard.id = 'pc-report';
reportCard.hidden = true;
reportCard.innerHTML = [
  `<div class="hd-card-head"><h2>${RC.title}</h2><span class="tag">${RC.tag}</span></div>`,
  `<p class="sub">${RC.lede}</p>`,
  '<ul class="hd-stats" id="pc-report-stats"></ul>',
  `<div class="field" style="margin-top:14px"><label for="pc-tooth">${RC.tooth}</label>`,
  `<input id="pc-tooth" type="text" maxlength="24" placeholder="${RC.toothHint}" autocomplete="off"></div>`,
  `<p class="fine">${RC.toothNote}</p>`,
  '<div class="actions">',
  `<button class="btn small" id="pc-report-html" type="button" disabled>${RC.html}</button>`,
  `<button class="btn ghost small" id="pc-report-json" type="button" disabled>${RC.json}</button>`,
  '</div>',
  `<p class="fine">${RC.note}</p>`,
].join('');
const notesBlock = $('pc-notes');
if (notesBlock && notesBlock.parentNode) notesBlock.parentNode.insertBefore(reportCard, notesBlock);

function renderReportCard(report) {
  if (!report) return;
  const g = report.geometry;
  const box = g.extents.map((e) => e.extent.toFixed(2)).join(' × ');
  const across = g.voxels_across_longest ? '1/' + Math.round(g.voxels_across_longest) : '-';
  $('pc-report-stats').innerHTML = [
    [box, RC.extent],
    [g.closed ? RC.yes : RC.no, g.closed ? RC.closed : RC.open],
    [across, RC.voxel],
  ].map(([value, label]) => `<li><b>${value}</b><span>${label}</span></li>`).join('');
  reportCard.hidden = false;
  $('pc-report-html').disabled = false;
  $('pc-report-json').disabled = false;
}

/* The report is generated at the moment it is downloaded, so its date and its
   picture are the ones the reader actually got, not the ones from the run. */
function reportImage() {
  const full = document.createElement('canvas');
  full.width = view.width;
  full.height = view.height;
  const c = full.getContext('2d');
  c.fillStyle = '#f2efe7';
  c.fillRect(0, 0, full.width, full.height);
  try {
    c.drawImage(view, 0, 0);
    /* The canvas frames the whole model box, so most of it is paper. Crop to
       what was actually drawn, or the report shows an empty field. */
    const data = c.getImageData(0, 0, full.width, full.height).data;
    let minX = full.width, minY = full.height, maxX = -1, maxY = -1;
    for (let y = 0; y < full.height; y++) {
      for (let x = 0; x < full.width; x++) {
        const i = (y * full.width + x) * 4;
        if (Math.abs(data[i] - 242) > 6 || Math.abs(data[i + 1] - 239) > 6 || Math.abs(data[i + 2] - 231) > 6) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) return full.toDataURL('image/png');
    const pad = Math.round(Math.min(full.width, full.height) * 0.06);
    minX = Math.max(0, minX - pad);
    minY = Math.max(0, minY - pad);
    maxX = Math.min(full.width - 1, maxX + pad);
    maxY = Math.min(full.height - 1, maxY + pad);
    const cut = document.createElement('canvas');
    cut.width = maxX - minX + 1;
    cut.height = maxY - minY + 1;
    cut.getContext('2d').drawImage(full, minX, minY, cut.width, cut.height, 0, 0, cut.width, cut.height);
    return cut.toDataURL('image/png');
  } catch {
    return '';
  }
}
$('pc-report-html').addEventListener('click', () => {
  if (!state.report) return;
  state.report.generated_at = new Date().toISOString();
  save(reportHtml(state.report, { lang: ar ? 'ar' : 'en', image: reportImage() }), 'procad-shape-report.html', 'text/html');
});
$('pc-report-json').addEventListener('click', () => {
  if (!state.report) return;
  state.report.generated_at = new Date().toISOString();
  save(reportJson(state.report), 'procad-shape-report.json', 'application/json');
});
$('pc-tooth').addEventListener('input', () => {
  if (!state.report) return;
  const value = $('pc-tooth').value.trim().slice(0, 24);
  state.report.subject.tooth_recorded = value || null;
  state.report.subject.tooth_source = value ? 'operator' : 'not recorded';
});

resizeView();
updateReady();
