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

/* One read at a time. A file read resolves asynchronously, and the reader can choose another file or
   clear the panel while the first one is still being read; without this, the slower read lands last
   and puts back geometry the reader has already replaced. A token is taken when a file is chosen and
   checked after every await, and clearResult cancels whatever is in flight so a removal cannot be
   undone by a read that finishes a moment later. */
const LOADS = {
  n: 0,
  next() { return ++this.n; },
  current(token) { return token === this.n; },
  cancel() { this.n += 1; },
};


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
    noMarginScan: 'This scan has no open margin ring, so a crown has nothing to sit on: nothing is designed and nothing can be downloaded. The scan needs the prepared tooth as one piece, with the margin where it meets the gum present in the file.',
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
    noMarginScan: 'السكان ده مفيش فيه حافة مفتوحة، فالتاج مالوش حاجة يقعد عليها: مفيش تصميم ومفيش حاجة تتنزّل. السكان محتاج السن المحضّر قطعة واحدة، والحافة اللي بتقابل اللثة موجودة في الملف.',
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
const T = () => COPY[lang()] || COPY[lang().split('-')[0]] || COPY.en;
/* Keep this note tied to the active surface-offset preview/download, not the separate
   distance-field experiment. The shared studio renders the same boundary in every locale. */
const FIELD_COPY = {
  "en": {
    "field_note": "This preview uses a surface-offset crown model: it offsets the prepared surface, adds an approximate outer anatomy, and joins the detected boundary loops. The separate distance-field experiment does not generate this download. Research and demonstration only; fit, margins and milling are not validated. Do not manufacture or use on a patient.",
    "field_density": "Output mesh: {n} triangles."
  },
  "ar": {
    "field_note": "المعاينة دي بتستخدم نموذج تاج مبني على إزاحة سطح التحضير، وإضافة شكل خارجي تقريبي، ووصل حلقات الحدود المكتشفة. تجربة حقل المسافة المنفصلة مش هي اللي بتولّد الملف المنزّل هنا. للبحث والعرض فقط؛ الملاءمة والحواف والتفريز غير متحقق منها. لا تستخدم الملف للتصنيع أو مع مريض.",
    "field_density": "الشبكة الناتجة: {n} مثلثًا."
  },
  "fr": {
    "field_note": "Cet aperçu utilise un modèle de couronne par décalage de surface : il décale la préparation, ajoute une anatomie externe approximative et relie les boucles de bord détectées. L’expérience distincte de champ de distance ne produit pas ce téléchargement. Pour la recherche et la démonstration uniquement ; l’ajustement, les limites et l’usinage ne sont pas validés. Ne pas fabriquer ni utiliser sur un patient.",
    "field_density": "Maillage de sortie : {n} triangles."
  },
  "es": {
    "field_note": "Esta vista previa emplea un modelo de corona por desplazamiento de superficie: desplaza la preparación, añade una anatomía externa aproximada y une los contornos detectados. El experimento independiente de campo de distancia no genera esta descarga. Solo para investigación y demostración; ajuste, márgenes y fresado sin validar. No fabricar ni usar en pacientes.",
    "field_density": "Malla de salida: {n} triángulos."
  },
  "de": {
    "field_note": "Diese Vorschau verwendet ein Kronenmodell mit Oberflächenversatz: Die Präparation wird versetzt, eine angenäherte äußere Anatomie hinzugefügt und erkannte Randkonturen verbunden. Das separate Distanzfeldexperiment erzeugt diesen Download nicht. Nur für Forschung und Demonstration; Passung, Ränder und Fräsen sind nicht validiert. Nicht fertigen oder an Patienten verwenden.",
    "field_density": "Ausgabenetz: {n} Dreiecke."
  },
  "ru": {
    "field_note": "В этом предварительном просмотре используется модель коронки со смещением поверхности: поверхность препарирования смещается, добавляется приблизительная наружная анатомия, а найденные граничные контуры соединяются. Отдельный эксперимент с полем расстояний не создаёт этот скачиваемый файл. Только для исследований и демонстрации; посадка, края и фрезерование не валидированы. Не изготавливать и не использовать на пациенте.",
    "field_density": "Выходная сетка: {n} треугольников."
  },
  "hi": {
    "field_note": "यह पूर्वावलोकन सतह-ऑफ़सेट क्राउन मॉडल का उपयोग करता है: तैयार सतह को विस्थापित करता है, अनुमानित बाहरी आकृति जोड़ता है और पहचाने गए किनारों के लूप जोड़ता है। अलग दूरी-क्षेत्र प्रयोग इस डाउनलोड को नहीं बनाता। केवल शोध और प्रदर्शन के लिए; फिट, मार्जिन और मिलिंग सत्यापित नहीं हैं। निर्माण या रोगी पर उपयोग न करें।",
    "field_density": "आउटपुट मेश: {n} त्रिभुज।"
  },
  "zh-hans": {
    "field_note": "此预览使用表面偏移牙冠模型：对预备体表面进行偏移，添加近似的外部解剖形态，并连接检测到的边界环。独立的距离场实验并不生成此下载文件。仅供研究和演示；适合度、边缘和铣削均未得到验证。不得用于制造或患者。",
    "field_density": "输出网格：{n} 个三角面。"
  }
};
for (const [code, extra] of Object.entries(FIELD_COPY)) COPY[code] = Object.assign({}, COPY.en, COPY[code] || {}, extra);

/* The two newest strings in the studio, in every language the site serves. COPY carries the
   whole studio in English and Arabic only; these two are translated here so no reader gets an
   English sentence on a page that promises their language. */
const EXTRA = {
  de: {noMarginScan: 'Dieser Scan hat keinen offenen Präparationsrand, also hat eine Krone nichts, worauf sie sitzen könnte: Es wird nichts konstruiert und nichts zum Herunterladen angeboten. Der Scan braucht den präparierten Zahn als ein Stück, mit dem Rand zum Zahnfleisch in der Datei.', noSurface: 'Dieser Scan hat keine brauchbare Oberfläche: alle Maße sind null, es gibt also nichts, worauf konstruiert werden könnte. Prüfen Sie, ob die Datei der präparierte Zahn ist und kein leeres Platzhalter-Netz.', tooBig: 'Die Datei ist größer als 64 MB, mehr liest diese Seite im Browser nicht. Exportieren Sie nur den präparierten Zahn und versuchen Sie es erneut.'},
  fr: {noMarginScan: 'Ce scan n’a pas de limite cervicale ouverte : une couronne n’a donc rien sur quoi reposer. Rien n’est conçu et rien n’est téléchargeable. Le scan doit contenir la dent préparée d’une seule pièce, avec le bord gingival dans le fichier.', noSurface: 'Ce scan n’a aucune surface exploitable : toutes les dimensions sont nulles, il n’y a donc rien sur quoi concevoir. Vérifiez que le fichier est bien la dent préparée et non un maillage vide.', tooBig: 'Ce fichier dépasse 64 Mo, la limite de lecture dans le navigateur sur cette page. Exportez uniquement la dent préparée et réessayez.'},
  es: {noMarginScan: 'Este escaneo no tiene un margen abierto, así que una corona no tiene sobre qué apoyarse: no se diseña nada y no hay nada que descargar. El escaneo necesita el diente preparado en una sola pieza, con el margen donde toca la encía presente en el archivo.', noSurface: 'Este escaneo no tiene superficie utilizable: todas las dimensiones son cero, así que no hay nada sobre lo que diseñar. Comprueba que el archivo sea el diente preparado y no una malla vacía.', tooBig: 'El archivo supera los 64 MB, que es lo máximo que esta página lee en el navegador. Exporta solo el diente preparado y vuelve a intentarlo.'},
  ru: {noMarginScan: 'В этом скане нет открытого края препарирования, поэтому коронке не на что опираться: ничего не проектируется и не скачивается. Нужен скан, где препарированный зуб — одна деталь, а граница у десны есть в файле.', noSurface: 'В этом скане нет пригодной поверхности: все размеры нулевые, проектировать не на чем. Проверьте, что файл — это подготовленный зуб, а не пустой макет.', tooBig: 'Файл больше 64 МБ — это максимум, который страница читает в браузере. Экспортируйте только подготовленный зуб и повторите.'},
  hi: {noMarginScan: 'इस स्कैन में कोई खुला मार्जिन रिंग नहीं है, इसलिए क्राउन के बैठने की कोई जगह नहीं: कुछ डिज़ाइन नहीं होता और कुछ डाउनलोड नहीं होता। स्कैन में तैयार किया हुआ दाँत एक ही टुकड़े में और मसूड़े के पास का मार्जिन फ़ाइल में मौजूद होना चाहिए।', noSurface: 'इस स्कैन में कोई उपयोगी सतह नहीं है: सभी माप शून्य हैं, इसलिए डिज़ाइन करने के लिए कुछ नहीं है। जाँचें कि फ़ाइल तैयार किया दाँत है, खाली मेश नहीं।', tooBig: 'यह फ़ाइल 64 MB से बड़ी है, जो इस पेज की ब्राउज़र में पढ़ने की सीमा है। केवल तैयार किया दाँत निर्यात करें और फिर कोशिश करें।'},
  'zh-hans': {noMarginScan: '这个扫描没有开放的边缘环，牙冠没有可以落座的地方：不生成设计，也不提供下载。扫描需要把预备牙作为一整块，并且文件里要包含与牙龈相接的边缘。', noSurface: '该扫描没有可用表面：所有尺寸都是零，因此没有可设计的对象。请确认文件是预备牙，而不是空网格。', tooBig: '该文件超过 64 MB，这是本页在浏览器中读取的上限。请只导出预备牙后重试。'}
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
  if (buf && !(buf instanceof ArrayBuffer) && buf.buffer) buf = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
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
.cs-note{margin:0;padding:9px 11px;border:1px solid #cfd8d3;border-left-width:4px;border-radius:8px;background:#f6f8f7;color:#33443c;font-size:13px;line-height:1.5}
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
    <p class="cs-note" role="note">${t.field_note}</p>
    <p class="cs-fine" data-density hidden></p>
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
    LOADS.cancel();
    document.documentElement.removeAttribute('data-atlas-busy');
    crownData = null;
    if (crownMesh) { crownGroup.remove(crownMesh); crownMesh.geometry.dispose(); crownMesh = null; }
    rows([]);
    const density = wrap.querySelector('[data-density]');
    if (density) { density.textContent = ''; density.hidden = true; }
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
    /* A crown with no margin ring is not a crown: there is nothing for it to sit on. A scan can
       be a perfectly closed solid - eight triangles is one - and still have no margin, and the
       page printed the headline, the numbers and the download over that row. A design that
       cannot be fitted is not a design, so the download stays shut and the page says what the
       scan needs. */
    if (!crownData.loops.length) {
      rows([]);
      tag.innerHTML = '';
      status.textContent = tx('noMarginScan');
      dl.disabled = true;
      apply();
      return;
    }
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
    /* The triangle count is measured from the design that is on screen and that the
       download writes, not a fixed figure: the string carries {n} and this fills it. */
    const density = wrap.querySelector('[data-density]');
    if (density) {
      const tris = Math.round(crownData.idx.length / 3);
      const line = tx('field_density') || '';
      density.textContent = line ? line.replace('{n}', fmt(tris, 0)) : '';
      density.hidden = !line;
    }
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
    const token = LOADS.next();
    status.textContent = t.loading;
    try {
      const buf = await f.arrayBuffer();
      if (!LOADS.current(token)) return;
      const data = /\.obj$/i.test(f.name) ? parseOBJ(new TextDecoder().decode(buf)) : parseSTL(buf);
      if (!LOADS.current(token)) return;
      if (!data.pos.length || !data.idx.length) throw new Error('empty');
      loadScan(data);
    } catch (err) {
      if (!LOADS.current(token)) return;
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
  if (!host) return;   // no page to mount into (a test harness, or a document without a body)
  const section = document.createElement('section');
  section.className = 'tool atlas-anatomy';
  section.id = 'denta-anatomy';
  host.prepend(section);
  mount(section);
}


(async () => {
  const provided = (typeof globalThis !== 'undefined' && globalThis.THREE) || null;
  try { THREE = provided || await import('/site/three.module.js'); }
  catch (err) { THREE = provided; }   // no 3D: the design and the STL download still work, which the copy says
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
  window.crownStudio = { mountCrownStudio: (root) => mount(root || document.querySelector('#denta-anatomy')), exampleScan, buildCrown, prepareScan, designFromScan, toSTL, solidTopology };
})();

/* ---------------- the crown as a distance field ----------------
   Goes inside crown-studio.js, in the same scope as parseSTL, prepareScan, boundaryLoops,
   toSTL and solidTopology, and is exported as AtlasCrownStudio.designFromField.

   Why this exists. Offsetting the scan's surface along its own normals folds wherever the
   preparation's inside is not a uniform offset of its outside, and the exported mesh then has
   edges used by more than two triangles. Here the crown is a volume instead: a signed distance
   field over the preparation, negative inside the material, and the surface is where it crosses
   zero. The surface is extracted with marching tetrahedra over one consistent cube split, so the
   zero set is a manifold by construction. The margin is the scan's own segmentation cut, smoothed
   into one ring, and the crown is closed on that ring instead of on a plane. */


/* Region meshes and scans arrive with winding that is locally inconsistent, and a winding number
   built on inconsistent winding is meaningless. This walks the patch's neighbours and flips a
   triangle when it shares a directed edge with the one before it, then points the patch away from
   its own centroid. */
function cfConsistentWinding(pos, idxIn) {
  const idx = new Uint32Array(idxIn);
  const nTri = idx.length / 3;
  const edgeMap = new Map();
  const key = (a, b) => (a < b ? a + ':' + b : b + ':' + a);
  for (let t = 0; t < nTri; t++) {
    for (let k = 0; k < 3; k++) {
      const a = idx[t * 3 + k], b = idx[t * 3 + (k + 1) % 3];
      const kk = key(a, b);
      let e = edgeMap.get(kk);
      if (!e) { e = []; edgeMap.set(kk, e); }
      e.push(t);
    }
  }
  const seen = new Uint8Array(nTri);
  const flip = (t) => { const a = idx[t * 3 + 1]; idx[t * 3 + 1] = idx[t * 3 + 2]; idx[t * 3 + 2] = a; };
  const dir = (t, a, b) => {
    for (let k = 0; k < 3; k++) {
      const u = idx[t * 3 + k], v = idx[t * 3 + (k + 1) % 3];
      if ((u === a && v === b) || (u === b && v === a)) return u === a ? 1 : -1;
    }
    return 0;
  };
  for (let seed = 0; seed < nTri; seed++) {
    if (seen[seed]) continue;
    seen[seed] = 1;
    const stack = [seed];
    while (stack.length) {
      const t = stack.pop();
      for (let k = 0; k < 3; k++) {
        const a = idx[t * 3 + k], b = idx[t * 3 + (k + 1) % 3];
        for (const u of edgeMap.get(key(a, b))) {
          if (u === t || seen[u]) continue;
          if (dir(u, a, b) === dir(t, a, b)) flip(u);
          seen[u] = 1;
          stack.push(u);
        }
      }
    }
  }
  let cx = 0, cy = 0, cz = 0;
  for (let i = 0; i < pos.length; i += 3) { cx += pos[i]; cy += pos[i + 1]; cz += pos[i + 2]; }
  cx /= pos.length / 3; cy /= pos.length / 3; cz /= pos.length / 3;
  let score = 0;
  for (let t = 0; t < nTri; t++) {
    const A = idx[t * 3] * 3, B = idx[t * 3 + 1] * 3, C = idx[t * 3 + 2] * 3;
    const ux = pos[B] - pos[A], uy = pos[B + 1] - pos[A + 1], uz = pos[B + 2] - pos[A + 2];
    const vx = pos[C] - pos[A], vy = pos[C + 1] - pos[A + 1], vz = pos[C + 2] - pos[A + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const mx = (pos[A] + pos[B] + pos[C]) / 3 - cx, my = (pos[A + 1] + pos[B + 1] + pos[C + 1]) / 3 - cy, mz = (pos[A + 2] + pos[B + 2] + pos[C + 2]) / 3 - cz;
    score += nx * mx + ny * my + nz * mz;
  }
  if (score < 0) for (let t = 0; t < nTri; t++) flip(t);
  return idx;
}

/* Nearest point on a triangle, squared, with no allocation in the inner loop. */
function cfPtTri2(px, py, pz, ax, ay, az, bx, by, bz, cx, cy, cz) {
  const abx = bx - ax, aby = by - ay, abz = bz - az;
  const acx = cx - ax, acy = cy - ay, acz = cz - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz;
  const d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) return apx * apx + apy * apy + apz * apz;
  const bpx = px - bx, bpy = py - by, bpz = pz - bz;
  const d3 = abx * bpx + aby * bpy + abz * bpz;
  const d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) return bpx * bpx + bpy * bpy + bpz * bpz;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    const qx = apx - v * abx, qy = apy - v * aby, qz = apz - v * abz;
    return qx * qx + qy * qy + qz * qz;
  }
  const cpx = px - cx, cpy = py - cy, cpz = pz - cz;
  const d5 = abx * cpx + aby * cpy + abz * cpz;
  const d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) return cpx * cpx + cpy * cpy + cpz * cpz;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    const qx = apx - w * acx, qy = apy - w * acy, qz = apz - w * acz;
    return qx * qx + qy * qy + qz * qz;
  }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) {
    const w = (d4 - d3) / ((d4 - d3) + (d5 - d6));
    const qx = px - (bx + w * (cx - bx)), qy = py - (by + w * (cy - by)), qz = pz - (bz + w * (cz - bz));
    return qx * qx + qy * qy + qz * qz;
  }
  const den = 1 / (va + vb + vc);
  const v = vb * den, w = vc * den;
  const qx = px - (ax + abx * v + acx * w), qy = py - (ay + aby * v + acy * w), qz = pz - (az + abz * v + acz * w);
  return qx * qx + qy * qy + qz * qz;
}

/* A bounding volume hierarchy over the triangles, built once per design. Every query carries the
   band radius as its starting best, so a point outside the band costs a handful of node visits
   instead of a walk over the whole tree. */
function cfBuildBVH(pos, idx) {
  const nTri = idx.length / 3;
  const cen = new Float64Array(nTri * 3), bb = new Float64Array(nTri * 6);
  for (let t = 0; t < nTri; t++) {
    let mnx = Infinity, mny = Infinity, mnz = Infinity, mxx = -Infinity, mxy = -Infinity, mxz = -Infinity;
    for (let k = 0; k < 3; k++) {
      const v = idx[t * 3 + k] * 3;
      const x = pos[v], y = pos[v + 1], z = pos[v + 2];
      if (x < mnx) mnx = x; if (x > mxx) mxx = x;
      if (y < mny) mny = y; if (y > mxy) mxy = y;
      if (z < mnz) mnz = z; if (z > mxz) mxz = z;
    }
    bb[t * 6] = mnx; bb[t * 6 + 1] = mny; bb[t * 6 + 2] = mnz;
    bb[t * 6 + 3] = mxx; bb[t * 6 + 4] = mxy; bb[t * 6 + 5] = mxz;
    cen[t * 3] = (mnx + mxx) / 2; cen[t * 3 + 1] = (mny + mxy) / 2; cen[t * 3 + 2] = (mnz + mxz) / 2;
  }
  const order = new Uint32Array(nTri);
  for (let i = 0; i < nTri; i++) order[i] = i;
  const nodeMin = [], nodeMax = [], nodeL = [], nodeR = [], nodeStart = [], nodeCount = [];
  const make = () => { nodeMin.push(new Float64Array(3)); nodeMax.push(new Float64Array(3)); nodeL.push(-1); nodeR.push(-1); nodeStart.push(0); nodeCount.push(0); return nodeMin.length - 1; };
  const build = (start, end) => {
    const n = make();
    let mnx = Infinity, mny = Infinity, mnz = Infinity, mxx = -Infinity, mxy = -Infinity, mxz = -Infinity;
    for (let i = start; i < end; i++) {
      const t = order[i];
      if (bb[t * 6] < mnx) mnx = bb[t * 6]; if (bb[t * 6 + 3] > mxx) mxx = bb[t * 6 + 3];
      if (bb[t * 6 + 1] < mny) mny = bb[t * 6 + 1]; if (bb[t * 6 + 4] > mxy) mxy = bb[t * 6 + 4];
      if (bb[t * 6 + 2] < mnz) mnz = bb[t * 6 + 2]; if (bb[t * 6 + 5] > mxz) mxz = bb[t * 6 + 5];
    }
    nodeMin[n].set([mnx, mny, mnz]); nodeMax[n].set([mxx, mxy, mxz]);
    if (end - start <= 8) { nodeStart[n] = start; nodeCount[n] = end - start; return n; }
    const ex = mxx - mnx, ey = mxy - mny, ez = mxz - mnz;
    const axis = ex >= ey && ex >= ez ? 0 : (ey >= ez ? 1 : 2);
    const sub = Array.from(order.subarray(start, end));
    sub.sort((a, b) => cen[a * 3 + axis] - cen[b * 3 + axis]);
    for (let i = 0; i < sub.length; i++) order[start + i] = sub[i];
    const mid = (start + end) >> 1;
    nodeL[n] = build(start, mid); nodeR[n] = build(mid, end);
    return n;
  };
  build(0, nTri);
  return { pos, idx, order, nodeMin, nodeMax, nodeL, nodeR, nodeStart, nodeCount };
}

function cfNearest(bvh, px, py, pz, limit) {
  const { pos, idx, order, nodeMin, nodeMax, nodeL, nodeR, nodeStart, nodeCount } = bvh;
  let best = limit === undefined ? Infinity : limit, bestTri = -1;
  const boxDist = (n) => {
    const mn = nodeMin[n], mx = nodeMax[n];
    let dx = 0, dy = 0, dz = 0;
    if (px < mn[0]) dx = mn[0] - px; else if (px > mx[0]) dx = px - mx[0];
    if (py < mn[1]) dy = mn[1] - py; else if (py > mx[1]) dy = py - mx[1];
    if (pz < mn[2]) dz = mn[2] - pz; else if (pz > mx[2]) dz = pz - mx[2];
    return dx * dx + dy * dy + dz * dz;
  };
  const stack = [0];
  while (stack.length) {
    const n = stack.pop();
    if (boxDist(n) >= best) continue;
    if (nodeCount[n] > 0) {
      for (let i = nodeStart[n]; i < nodeStart[n] + nodeCount[n]; i++) {
        const t = order[i];
        const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3;
        const d = cfPtTri2(px, py, pz, pos[a], pos[a + 1], pos[a + 2], pos[b], pos[b + 1], pos[b + 2], pos[c], pos[c + 1], pos[c + 2]);
        if (d < best) { best = d; bestTri = t; }
      }
    } else {
      const l = nodeL[n], r = nodeR[n];
      const dl = boxDist(l), dr = boxDist(r);
      if (dl < dr) { if (dr < best) stack.push(r); if (dl < best) stack.push(l); }
      else { if (dl < best) stack.push(l); if (dr < best) stack.push(r); }
    }
  }
  return { d2: best, tri: bestTri };
}

/* Winding number: the sum of the solid angles the surface subtends, over 4 pi. It is 1 inside and
   0 outside and it cannot flip at a crease or an open edge, which a per-triangle normal test does.
   Far clusters use the dipole approximation, which is what keeps it affordable. */
function cfBuildWinding(bvh) {
  const { pos, idx, nodeMin, nodeMax, nodeL, nodeR, nodeStart, nodeCount } = bvh;
  const n = nodeMin.length;
  const area = new Float64Array(n), ax = new Float64Array(n), ay = new Float64Array(n), az = new Float64Array(n);
  const cx = new Float64Array(n), cy = new Float64Array(n), cz = new Float64Array(n), rad = new Float64Array(n);
  for (let k = n - 1; k >= 0; k--) {
    if (nodeCount[k] > 0) {
      for (let i = nodeStart[k]; i < nodeStart[k] + nodeCount[k]; i++) {
        const t = bvh.order[i];
        const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3;
        const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
        const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        area[k] += 0.5 * Math.hypot(nx, ny, nz);
        ax[k] += 0.5 * nx; ay[k] += 0.5 * ny; az[k] += 0.5 * nz;
        cx[k] += (pos[a] + pos[b] + pos[c]) / 3; cy[k] += (pos[a + 1] + pos[b + 1] + pos[c + 1]) / 3; cz[k] += (pos[a + 2] + pos[b + 2] + pos[c + 2]) / 3;
      }
      const m = nodeCount[k];
      cx[k] /= m; cy[k] /= m; cz[k] /= m;
    } else {
      const l = nodeL[k], r = nodeR[k];
      area[k] = area[l] + area[r];
      ax[k] = ax[l] + ax[r]; ay[k] = ay[l] + ay[r]; az[k] = az[l] + az[r];
      cx[k] = (cx[l] + cx[r]) / 2; cy[k] = (cy[l] + cy[r]) / 2; cz[k] = (cz[l] + cz[r]) / 2;
    }
    const mn = nodeMin[k], mx = nodeMax[k];
    rad[k] = 0.5 * Math.hypot(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]);
  }
  return { bvh, area, ax, ay, az, cx, cy, cz, rad };
}

function cfTriSolidAngle(px, py, pz, ax, ay, az, bx, by, bz, cx, cy, cz) {
  const r1x = ax - px, r1y = ay - py, r1z = az - pz;
  const r2x = bx - px, r2y = by - py, r2z = bz - pz;
  const r3x = cx - px, r3y = cy - py, r3z = cz - pz;
  const l1 = Math.hypot(r1x, r1y, r1z), l2 = Math.hypot(r2x, r2y, r2z), l3 = Math.hypot(r3x, r3y, r3z);
  if (l1 < 1e-12 || l2 < 1e-12 || l3 < 1e-12) return 0;
  const det = r1x * (r2y * r3z - r2z * r3y) - r1y * (r2x * r3z - r2z * r3x) + r1z * (r2x * r3y - r2y * r3x);
  const den = l1 * l2 * l3 + (r1x * r2x + r1y * r2y + r1z * r2z) * l3
    + (r2x * r3x + r2y * r3y + r2z * r3z) * l1 + (r3x * r1x + r3y * r1y + r3z * r1z) * l2;
  return 2 * Math.atan2(det, den);
}

function cfWinding(w, px, py, pz) {
  const { bvh, area, ax, ay, az, cx, cy, cz, rad } = w;
  const { pos, idx, nodeL, nodeR, nodeStart, nodeCount, order } = bvh;
  let sum = 0;
  const stack = [0];
  while (stack.length) {
    const k = stack.pop();
    if (area[k] === 0) continue;
    const dx = cx[k] - px, dy = cy[k] - py, dz = cz[k] - pz;
    const d = Math.hypot(dx, dy, dz);
    if (d > 3 * rad[k]) { sum += (dx * ax[k] + dy * ay[k] + dz * az[k]) / (d * d * d); continue; }
    if (nodeCount[k] > 0) {
      for (let i = nodeStart[k]; i < nodeStart[k] + nodeCount[k]; i++) {
        const t = order[i];
        const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3;
        sum += cfTriSolidAngle(px, py, pz, pos[a], pos[a + 1], pos[a + 2], pos[b], pos[b + 1], pos[b + 2], pos[c], pos[c + 1], pos[c + 2]);
      }
      continue;
    }
    stack.push(nodeL[k], nodeR[k]);
  }
  return sum / (4 * Math.PI);
}

const CF_CUBE = [[0, 1, 2, 6], [0, 2, 3, 6], [0, 3, 7, 6], [0, 7, 4, 6], [0, 4, 5, 6], [0, 5, 1, 6]];
const CF_OFF = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]];

/* Marching tetrahedra over the same six-tet split in every cell, so a face shared by two cells is
   cut the same way in both and the zero set closes. Each triangle is wound so its normal points
   from the negative corners to the positive ones; that one rule is what makes the whole surface
   consistent, and without it the signed volume cancels and the directed-edge walk fails. */
function cfMarchingTets(b, F) {
  const { nx, ny, nz, x0, y0, z0, h } = b;
  const vid = (i, j, k) => (k * ny + j) * nx + i;
  const posOut = [], idxOut = [], cache = new Map();
  const point = (a, c) => {
    const key = a < c ? a + ':' + c : c + ':' + a;
    let p = cache.get(key);
    if (p !== undefined) return p;
    const ia = a % nx, ja = Math.floor(a / nx) % ny, ka = Math.floor(a / (nx * ny));
    const ic = c % nx, jc = Math.floor(c / nx) % ny, kc = Math.floor(c / (nx * ny));
    const fa = F[a], fc = F[c];
    let t = fa / (fa - fc);
    if (!isFinite(t)) t = 0.5;
    t = Math.min(0.999, Math.max(0.001, t));
    p = posOut.length / 3;
    posOut.push(x0 + (ia + t * (ic - ia)) * h, y0 + (ja + t * (jc - ja)) * h, z0 + (ka + t * (kc - ka)) * h);
    cache.set(key, p);
    return p;
  };
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const v = CF_OFF.map(([di, dj, dk]) => vid(i + di, j + dj, k + dk));
        for (const tet of CF_CUBE) {
          const ids = tet.map((q) => v[q]);
          const vals = ids.map((q) => F[q]);
          let neg = 0;
          for (const s of vals) if (s < 0) neg++;
          if (neg === 0 || neg === 4) continue;
          const negIdx = [], posIdx = [];
          for (let q = 0; q < 4; q++) (vals[q] < 0 ? negIdx : posIdx).push(q);
          const gp = (id) => [id % nx, Math.floor(id / nx) % ny, Math.floor(id / (nx * ny))];
          if (negIdx.length === 1 || posIdx.length === 1) {
            const lone = negIdx.length === 1 ? negIdx[0] : posIdx[0];
            const others = [0, 1, 2, 3].filter((q) => q !== lone);
            const p0 = point(ids[lone], ids[others[0]]);
            const p1 = point(ids[lone], ids[others[1]]);
            const p2 = point(ids[lone], ids[others[2]]);
            if (p0 === p1 || p1 === p2 || p0 === p2) continue;
            const a0 = gp(ids[lone]), a1 = gp(ids[others[0]]), a2 = gp(ids[others[1]]), a3 = gp(ids[others[2]]);
            const s3 = negIdx.length === 1 ? 1 : -1;
            const gx = s3 * ((a1[0] + a2[0] + a3[0]) / 3 - a0[0]);
            const gy = s3 * ((a1[1] + a2[1] + a3[1]) / 3 - a0[1]);
            const gz = s3 * ((a1[2] + a2[2] + a3[2]) / 3 - a0[2]);
            const ax = posOut[p0 * 3], ay = posOut[p0 * 3 + 1], az = posOut[p0 * 3 + 2];
            const bx = posOut[p1 * 3], by = posOut[p1 * 3 + 1], bz = posOut[p1 * 3 + 2];
            const cx = posOut[p2 * 3], cy = posOut[p2 * 3 + 1], cz = posOut[p2 * 3 + 2];
            const ux = bx - ax, uy = by - ay, uz = bz - az;
            const vx = cx - ax, vy = cy - ay, vz = cz - az;
            const nX = uy * vz - uz * vy, nY = uz * vx - ux * vz, nZ = ux * vy - uy * vx;
            if (nX * gx + nY * gy + nZ * gz >= 0) idxOut.push(p0, p1, p2); else idxOut.push(p0, p2, p1);
          } else {
            const a1 = negIdx[0], a2 = negIdx[1], b1 = posIdx[0], b2 = posIdx[1];
            const q0 = point(ids[a1], ids[b1]), q1 = point(ids[a1], ids[b2]);
            const q2 = point(ids[a2], ids[b2]), q3 = point(ids[a2], ids[b1]);
            if (q0 === q1 || q1 === q2 || q2 === q3 || q0 === q2 || q1 === q3 || q0 === q3) continue;
            const q1p = gp(ids[a1]), q2p = gp(ids[a2]), q3p = gp(ids[b1]), q4p = gp(ids[b2]);
            const gx = (q3p[0] + q4p[0]) / 2 - (q1p[0] + q2p[0]) / 2;
            const gy = (q3p[1] + q4p[1]) / 2 - (q1p[1] + q2p[1]) / 2;
            const gz = (q3p[2] + q4p[2]) / 2 - (q1p[2] + q2p[2]) / 2;
            const ax = posOut[q0 * 3], ay = posOut[q0 * 3 + 1], az = posOut[q0 * 3 + 2];
            const bx = posOut[q1 * 3], by = posOut[q1 * 3 + 1], bz = posOut[q1 * 3 + 2];
            const cx = posOut[q2 * 3], cy = posOut[q2 * 3 + 1], cz = posOut[q2 * 3 + 2];
            const ux = bx - ax, uy = by - ay, uz = bz - az;
            const vx = cx - ax, vy = cy - ay, vz = cz - az;
            const nX = uy * vz - uz * vy, nY = uz * vx - ux * vz, nZ = ux * vy - uy * vx;
            if (nX * gx + nY * gy + nZ * gz >= 0) idxOut.push(q0, q1, q2, q0, q2, q3);
            else idxOut.push(q0, q2, q1, q0, q3, q2);
          }
        }
      }
    }
  }
  return { pos: new Float32Array(posOut), idx: new Uint32Array(idxOut) };
}

/* A facet thinner than the grid is the isosurface grazing a sample point, not surface. Merge two
   vertices only when they have exactly two neighbours in common - the link condition, which is
   what keeps the surface a manifold - and drop the facets that collapse onto a line. */
function cfCollapseShortEdges(pos, idx, tau) {
  const map = new Uint32Array(pos.length / 3);
  for (let i = 0; i < map.length; i++) map[i] = i;
  const find = (a) => { while (map[a] !== a) { map[a] = map[map[a]]; a = map[a]; } return a; };
  const nb = new Map();
  const addNb = (a, b) => { if (!nb.has(a)) nb.set(a, new Set()); nb.get(a).add(b); };
  for (let i = 0; i < idx.length; i += 3) {
    for (let k = 0; k < 3; k++) { const a = idx[i + k], b = idx[i + (k + 1) % 3]; addNb(a, b); addNb(b, a); }
  }
  const cand = [];
  for (const [a, set] of nb) for (const b of set) {
    if (a >= b) continue;
    const d = Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]);
    if (d < tau) cand.push([a, b]);
  }
  let collapsed = 0;
  for (const [a0, b0] of cand) {
    const a = find(a0), b = find(b0);
    if (a === b) continue;
    const sa = nb.get(a), sb = nb.get(b);
    if (!sa || !sb) continue;
    let common = 0;
    for (const v of sa) if (sb.has(v)) common++;
    if (common !== 2) continue;
    map[b] = a;
    for (const v of sb) { nb.get(v).delete(b); nb.get(v).add(a); sa.add(v); }
    nb.delete(b);
    collapsed++;
  }
  const outIdx = [];
  for (let i = 0; i < idx.length; i += 3) {
    const a = find(idx[i]), b = find(idx[i + 1]), c = find(idx[i + 2]);
    if (a === b || b === c || a === c) continue;
    outIdx.push(a, b, c);
  }
  const remap = new Int32Array(pos.length / 3).fill(-1);
  const outPos = [];
  for (const v of outIdx) {
    if (remap[v] === -1) { remap[v] = outPos.length / 3; outPos.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); }
  }
  const finalIdx = new Uint32Array(outIdx.length);
  for (let i = 0; i < outIdx.length; i++) finalIdx[i] = remap[outIdx[i]];
  return { pos: new Float32Array(outPos), idx: finalIdx, collapsed };
}

/* The margin: the scan's own cut arrives as fragments, and every boundary vertex is placed on one
   ring by its angle around the tooth's long axis, then smoothed. That ring is the input the page
   says it needs - the finish line, either marked or supplied by a segmented scan. */
function cfMarginRing(pos, loops, N) {
  const acc = Array.from({ length: N }, () => ({ r: 0, z: 0, n: 0 }));
  let verts = 0;
  for (const loop of loops) for (const v of loop) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    const b = ((Math.round(((Math.atan2(y, x) + Math.PI) / (2 * Math.PI)) * N) % N) + N) % N;
    acc[b].r += Math.hypot(x, y); acc[b].z += z; acc[b].n++; verts++;
  }
  for (const a of acc) if (a.n) { a.r /= a.n; a.z /= a.n; }
  const r0 = [], z0 = [];
  for (let i = 0; i < N; i++) {
    if (acc[i].n) { r0.push(acc[i].r); z0.push(acc[i].z); continue; }
    let a = 1, b = 1;
    while (!acc[((i - a) % N + N) % N].n) a++;
    while (!acc[(i + b) % N].n) b++;
    const A = acc[((i - a) % N + N) % N], B = acc[(i + b) % N], t = a / (a + b);
    r0.push(A.r + t * (B.r - A.r)); z0.push(A.z + t * (B.z - A.z));
  }
  const W = 12;
  let r = r0.slice(), z = z0.slice();
  for (let pass = 0; pass < 3; pass++) {
    const nr = [], nz = [];
    for (let i = 0; i < N; i++) {
      let sr = 0, sz = 0;
      for (let k = -W; k <= W; k++) { const j = ((i + k) % N + N) % N; sr += r[j]; sz += z[j]; }
      nr.push(sr / (2 * W + 1)); nz.push(sz / (2 * W + 1));
    }
    r = nr; z = nz;
  }
  const ring = [];
  for (let i = 0; i < N; i++) {
    const th = (i / N) * 2 * Math.PI - Math.PI;
    ring.push([r[i] * Math.cos(th), r[i] * Math.sin(th), z[i]]);
  }
  let per = 0;
  for (let i = 0; i < N; i++) { const a = ring[i], b = ring[(i + 1) % N]; per += Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }
  return { ring, r, z, per, verts };
}

/* The design. Returns the crown, the material the field holds, the measured margin, and the
   triangle count and area the page prints - all measured, none fixed. */
function designFromField(raw, opts) {
  const o = opts || {};
  const gap = o.gap === undefined ? 0.04 : o.gap;
  const wall = o.wall === undefined ? 1.2 : o.wall;
  const h = o.h === undefined ? 0.2 : o.h;
  const prepared = prepareScan(raw);
  const pos = prepared.pos, idx = cfConsistentWinding(prepared.pos, prepared.idx);
  const loops = boundaryLoops(idx);
  if (!loops.length) {
    return { refused: true, reason: 'noMargin', crown: null };
  }
  const N = 720;
  const margin = cfMarginRing(pos, loops, N);
  if (!(margin.per > 5)) return { refused: true, reason: 'noMargin', crown: null };
  /* every boundary vertex is snapped onto the ring, so the surface's border and the ring are the
     same curve and the field's own edge is the margin */
  const nearestOnRing = (px, py, pz) => {
    let best = Infinity, bx = 0, by = 0, bz = 0;
    for (let i = 0; i < N; i++) {
      const a = margin.ring[i], b = margin.ring[(i + 1) % N];
      const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
      const l2 = abx * abx + aby * aby + abz * abz || 1;
      let t = ((px - a[0]) * abx + (py - a[1]) * aby + (pz - a[2]) * abz) / l2;
      t = Math.min(1, Math.max(0, t));
      const qx = a[0] + t * abx, qy = a[1] + t * aby, qz = a[2] + t * abz;
      const d2 = (px - qx) ** 2 + (py - qy) ** 2 + (pz - qz) ** 2;
      if (d2 < best) { best = d2; bx = qx; by = qy; bz = qz; }
    }
    return [bx, by, bz];
  };
  for (const loop of loops) for (const v of loop) {
    const p = nearestOnRing(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
    pos[v * 3] = p[0]; pos[v * 3 + 1] = p[1]; pos[v * 3 + 2] = p[2];
  }
  let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { const v = pos[i + k]; if (v < mn[k]) mn[k] = v; if (v > mx[k]) mx[k] = v; }
  const pad = gap + wall + 3 * h;
  const b = {
    x0: mn[0] - pad + 0.37 * h, y0: mn[1] - pad + 0.29 * h, z0: mn[2] - pad + 0.41 * h,
    nx: Math.ceil((mx[0] - mn[0] + 2 * pad) / h) + 1,
    ny: Math.ceil((mx[1] - mn[1] + 2 * pad) / h) + 1,
    nz: Math.ceil((mx[2] - mn[2] + 2 * pad) / h) + 1,
    h
  };
  const bvh = cfBuildBVH(pos, idx);
  const wind = cfBuildWinding(bvh);
  const far = gap + wall + 3 * h, lim = far * far;
  const F = new Float32Array(b.nx * b.ny * b.nz);
  let inside = 0;
  for (let k = 0; k < b.nz; k++) {
    const pz = b.z0 + k * h;
    for (let j = 0; j < b.ny; j++) {
      const py = b.y0 + j * h;
      for (let i = 0; i < b.nx; i++) {
        const px = b.x0 + i * h;
        const off = (k * b.ny + j) * b.nx + i;
        const hit = cfNearest(bvh, px, py, pz, lim);
        if (hit.tri < 0) { F[off] = far; continue; }
        const d = Math.sqrt(hit.d2);
        const sgn = cfWinding(wind, px, py, pz) > 0.5 ? -1 : 1;
        const sd = d * sgn;
        let f = Math.max(gap - sd, sd - (gap + wall));
        if (f < 0) {
          let u = ((Math.atan2(py, px) + Math.PI) / (2 * Math.PI)) * N;
          u = ((u % N) + N) % N;
          const i0 = Math.floor(u), i1 = (i0 + 1) % N, t = u - i0;
          const zr = margin.z[i0] * (1 - t) + margin.z[i1] * t;
          const rr = margin.r[i0] * (1 - t) + margin.r[i1] * t;
          f = Math.max(f, (zr - 0.6 * Math.max(0, Math.hypot(px, py) - rr)) - pz);
        }
        if (f < 0) inside++;
        F[off] = f === 0 ? 1e-9 : f;
      }
    }
  }
  const fieldMaterial = inside * h * h * h;
  const mesh = cfMarchingTets(b, F);
  const thin = cfCollapseShortEdges(mesh.pos, mesh.idx, 0.02);
  const oriented = orientOutward({ pos: thin.pos, idx: thin.idx });
  const topo = solidTopology(oriented.pos, oriented.idx);
  const area = areaOf(oriented.pos, oriented.idx);
  const crown = {
    pos: oriented.pos, idx: oriented.idx,
    manifold: topo.boundary === 0 && topo.overShared === 0 && topo.reversed === 0 &&
      topo.splitVertices === 0 && topo.openFans === 0 && topo.bigFans === 0,
    boundaryEdges: topo.boundary, overSharedEdges: topo.overShared, reversedFaces: topo.reversed,
    splitVertices: topo.splitVertices, openFans: topo.openFans, bigFans: topo.bigFans, fanCap: topo.fanCap,
    margin: margin.per, loops: 1, fieldMaterial, area, triangles: oriented.idx.length / 3, grid: h,
    crownVolume: enclosedVolume(oriented.pos, oriented.idx)
  };
  return { refused: false, crown, prepared };
}

root.AtlasCrownStudio = { designFromField, LOADS, putValue, vertexNormals, offset, signedVolume, orientOutward, components, openBoundaryCount, splitPrep, boundaryLoops, areaOf, enclosedVolume, capLoops, parseSTL, parseOBJ, exampleScan, smoothstep, addAnatomy, weld, compact, snapAxis, solidTopology, buildCrown, prepareScan, kindFor, designFromScan, toSTL, mount, mountLab, boot, COPY, lang, T, EXTRA, tx, arDigits, fmt, FAN_CAP, CSS };
})(typeof self !== 'undefined' ? self : globalThis);
