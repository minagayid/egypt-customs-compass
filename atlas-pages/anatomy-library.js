/* The anatomy library browser.
 *
 * The library is data, not pictures: assets/anatomy/library/index.json lists every
 * structure the library ships with an id, a name in English and Arabic, its region,
 * the measured extent of its mesh in millimetres and the mesh to open. This module
 * turns that into something a visitor can search, and exposes the same data to the
 * page so a project can reference a structure by id instead of copying numbers.
 *
 * Nothing here computes an anatomy: every figure shown is read from the served
 * library. A structure with no value keeps its blank rather than a guess.
 */
import { parseStaticOBJ, initRenderer, isToothMesh } from './anatomy-gallery.js';

const BASE = '/assets/anatomy/library/';

// The index carries the SPDX id, because that is the form a machine reads. A person
// reading the record gets the same spelling the licence card above the list uses, so the
// card and the row cannot look like two different licences.
const LICENCE_PROSE = {'CC-BY-4.0': 'CC BY 4.0'};
const licenceText = id => LICENCE_PROSE[id] || id;

const COPY = {
  en: {
    parametric: 'Parametric', parametric_note: 'A shape generated from the published crown and root dimensions, not a scan. No cusp pattern or root curvature is modelled.',
    search: 'Search by name, id or FDI', listLabel: 'Structures', region: 'Region', all: 'Every region',
    count: (n, total) => `${n} of ${total} structures`,
    id: 'Library id', regionLabel: 'Region', side: 'Side', fma: 'FMA id',
    extent: 'Mesh extent, mm',
  extentAligned: 'Extent along its own axes, mm', triangles: 'Triangles', licence: 'Licence',
    download: 'Open the mesh file', empty: 'Nothing matches that search.',
    loading: 'Loading the mesh…', ready: 'Mesh loaded.', failed: 'Could not load this mesh.',
    dental: 'Crown', root: 'Root', canals: 'Canals', md: 'Mesiodistal', bl: 'Buccolingual',
    note: 'Sizes are the atlas mesh’s own bounding box, and the dental figures are published means, not measurements of a patient. Reference only, not for clinical use.',
    teeth: 'teeth', bones: 'bones', cartilage: 'cartilages',
  },
  ar: {
    parametric: 'مُولَّد', parametric_note: 'شكل مُولَّد من أبعاد التاج والجذر المنشورة، وليس مسحًا. لا يُنمذج نمط الحدبات ولا انحناء الجذر.',
    search: 'ابحث بالاسم أو المعرّف أو رقم FDI', listLabel: 'البنى', region: 'المنطقة', all: 'كل المناطق',
    count: (n, total) => `${n} من ${total} تركيبًا`,
    id: 'معرّف المكتبة', regionLabel: 'المنطقة', side: 'الجانب', fma: 'معرّف FMA',
    extent: 'أبعاد المجسم، مم',
  extentAligned: 'الأبعاد على محاوره، مم', triangles: 'المثلثات', licence: 'الترخيص',
    download: 'افتح ملف المجسم', empty: 'لا شيء يطابق هذا البحث.',
    loading: 'جارٍ تحميل المجسم…', ready: 'تم تحميل المجسم.', failed: 'تعذّر تحميل هذا المجسم.',
    dental: 'التاج', root: 'الجذر', canals: 'القنوات', md: 'إنسي-وحشي', bl: 'دهليزي-لساني',
    note: 'المقاسات هي حدود مجسم الأطلس نفسه، وأرقام الأسنان متوسطات منشورة وليست قياسات مريض. مرجع فقط، وليست للاستخدام السريري.',
    teeth: 'أسنان', bones: 'عظام', cartilage: 'غضاريف',
  },
  es: {
    parametric: 'Paramétrico', parametric_note: 'Una forma generada a partir de las dimensiones publicadas de corona y raíz, no un escaneo. No modela cúspides ni curvatura radicular.',
    search: 'Buscar por nombre, id o FDI', listLabel: 'Estructuras', region: 'Región', all: 'Todas las regiones',
    count: (n, total) => `${n} de ${total} estructuras`,
    id: 'Id de biblioteca', regionLabel: 'Región', side: 'Lado', fma: 'Id FMA',
    extent: 'Extensión de la malla, mm',
  extentAligned: 'Extensión en sus propios ejes, mm', triangles: 'Triángulos', licence: 'Licencia',
    download: 'Abrir el archivo de malla', empty: 'Nada coincide con esa búsqueda.',
    loading: 'Cargando la malla…', ready: 'Malla cargada.', failed: 'No se pudo cargar esta malla.',
    dental: 'Corona', root: 'Raíz', canals: 'Conductos', md: 'Mesiodistal', bl: 'Bucolingual',
    note: 'Las medidas son la caja del propio modelo del atlas, y las cifras dentales son medias publicadas, no medidas de un paciente. Solo referencia, no para uso clínico.',
    teeth: 'dientes', bones: 'huesos', cartilage: 'cartílagos',
  },
  de: {
    parametric: 'Parametrisch', parametric_note: 'Eine aus den veröffentlichten Kronen- und Wurzelmaßen erzeugte Form, kein Scan. Höckerform und Wurzelkrümmung sind nicht modelliert.',
    search: 'Suche nach Name, Id oder FDI', listLabel: 'Strukturen', region: 'Region', all: 'Alle Regionen',
    count: (n, total) => `${n} von ${total} Strukturen`,
    id: 'Bibliotheks-Id', regionLabel: 'Region', side: 'Seite', fma: 'FMA-Id',
    extent: 'Ausdehnung des Netzes, mm',
  extentAligned: 'Ausdehnung entlang eigener Achsen, mm', triangles: 'Dreiecke', licence: 'Lizenz',
    download: 'Netzdatei öffnen', empty: 'Dazu passt nichts.',
    loading: 'Netz wird geladen…', ready: 'Netz geladen.', failed: 'Dieses Netz konnte nicht geladen werden.',
    dental: 'Krone', root: 'Wurzel', canals: 'Kanäle', md: 'Mesiodistal', bl: 'Bukkolingual',
    note: 'Die Maße sind die Bounding-Box des Atlas-Netzes selbst; die Zahnwerte sind veröffentlichte Mittelwerte, keine Messungen an einem Patienten. Nur Referenz, nicht für den klinischen Gebrauch.',
    teeth: 'Zähne', bones: 'Knochen', cartilage: 'Knorpel',
  },
  fr: {
    parametric: 'Paramétrique', parametric_note: 'Une forme générée à partir des dimensions publiées de la couronne et de la racine, pas un scan. Ni cuspides ni courbure radiculaire ne sont modélisées.',
    search: 'Chercher par nom, id ou FDI', listLabel: 'Structures', region: 'Région', all: 'Toutes les régions',
    count: (n, total) => `${n} sur ${total} structures`,
    id: 'Id de bibliothèque', regionLabel: 'Région', side: 'Côté', fma: 'Id FMA',
    extent: 'Étendue du maillage, mm',
  extentAligned: 'Étendue selon ses propres axes, mm', triangles: 'Triangles', licence: 'Licence',
    download: 'Ouvrir le fichier de maillage', empty: 'Aucun résultat.',
    loading: 'Chargement du maillage…', ready: 'Maillage chargé.', failed: 'Ce maillage n’a pas pu être chargé.',
    dental: 'Couronne', root: 'Racine', canals: 'Canaux', md: 'Mésiodistal', bl: 'Bucco-lingual',
    note: 'Les dimensions sont la boîte englobante du maillage de l’atlas, et les chiffres dentaires sont des moyennes publiées, pas des mesures d’un patient. Référence seulement, pas d’usage clinique.',
    teeth: 'dents', bones: 'os', cartilage: 'cartilages',
  },
  ru: {
    parametric: 'Параметрическая', parametric_note: 'Форма, построенная по опубликованным размерам коронки и корня, а не снимок. Бугорковый рисунок и кривизна корня не моделируются.',
    search: 'Поиск по названию, id или FDI', listLabel: 'Структуры', region: 'Область', all: 'Все области',
    count: (n, total) => `${n} из ${total} структур`,
    id: 'Id библиотеки', regionLabel: 'Область', side: 'Сторона', fma: 'Id FMA',
    extent: 'Размер сетки, мм',
  extentAligned: 'Размер по собственным осям, мм', triangles: 'Треугольники', licence: 'Лицензия',
    download: 'Открыть файл сетки', empty: 'Ничего не найдено.',
    loading: 'Загрузка сетки…', ready: 'Сетка загружена.', failed: 'Не удалось загрузить эту сетку.',
    dental: 'Коронка', root: 'Корень', canals: 'Каналы', md: 'Медиодистальный', bl: 'Букколингвальный',
    note: 'Размеры — это ограничивающий параллелепипед самой сетки атласа, а зубные цифры — опубликованные средние, не измерения пациента. Только справочно, не для клинического применения.',
    teeth: 'зубы', bones: 'кости', cartilage: 'хрящи',
  },
  hi: {
    parametric: 'पैरामीट्रिक', parametric_note: 'प्रकाशित क्राउन और जड़ के माप से बनाई गई आकृति, स्कैन नहीं। कस्प पैटर्न या जड़ की वक्रता का मॉडल नहीं है।',
    search: 'नाम, id या FDI से खोजें', listLabel: 'संरचनाएँ', region: 'क्षेत्र', all: 'सभी क्षेत्र',
    count: (n, total) => `${total} में से ${n} संरचनाएँ`,
    id: 'लाइब्रेरी id', regionLabel: 'क्षेत्र', side: 'ओर', fma: 'FMA id',
    extent: 'मेश का आकार, मिमी',
  extentAligned: 'मेश का आकार उसके अक्षों पर, मिमी', triangles: 'त्रिभुज', licence: 'लाइसेंस',
    download: 'मेश फ़ाइल खोलें', empty: 'इस खोज से कुछ नहीं मिला।',
    loading: 'मेश लोड हो रहा है…', ready: 'मेश लोड हो गया।', failed: 'यह मेश लोड नहीं हो सका।',
    dental: 'क्राउन', root: 'जड़', canals: 'नलिकाएँ', md: 'मेसियोडिस्टल', bl: 'बक्कोलिंगुअल',
    note: 'माप एटलस मेश का अपना बाउंडिंग बॉक्स हैं, और दंत संख्याएँ प्रकाशित औसत हैं, किसी मरीज़ की माप नहीं। केवल संदर्भ, नैदानिक उपयोग के लिए नहीं।',
    teeth: 'दाँत', bones: 'हड्डियाँ', cartilage: 'उपास्थि',
  },
  'zh-hans': {
    parametric: '参数生成', parametric_note: '按已发表的牙冠与牙根尺寸生成的形状，不是扫描。未建模牙尖形态或牙根弯曲。',
    search: '按名称、id 或 FDI 搜索', listLabel: '结构', region: '区域', all: '全部区域',
    count: (n, total) => `${total} 个结构中的 ${n} 个`,
    id: '库 id', regionLabel: '区域', side: '侧', fma: 'FMA id',
    extent: '网格尺寸，毫米',
  extentAligned: '沿自身轴的网格尺寸，毫米', triangles: '三角面', licence: '许可',
    download: '打开网格文件', empty: '没有匹配的结果。',
    loading: '正在加载网格…', ready: '网格已加载。', failed: '无法加载此网格。',
    dental: '牙冠', root: '牙根', canals: '根管', md: '近远中', bl: '颊舌向',
    note: '尺寸为图谱网格自身的包围盒，牙科数值是已发表的平均值，不是患者的测量。仅供参考，不用于临床。',
    teeth: '颗牙', bones: '块骨', cartilage: '块软骨',
  },
};


// When WebGL is not there, the library still has to be usable: the record is the useful
// half of this page, so the 3D box is replaced by a message that says so, and nothing the
// reader came for is hidden. The reference-anatomy gallery above does the same with
// data-state="error" and a still; the library has no per-structure still to show, so it
// says the record is readable instead of inventing a picture.
const FALLBACK = {
  en: {
    no3dTitle: '3D view unavailable on this device',
    no3d: 'WebGL is off or blocked, so the mesh cannot be drawn. The record above is complete and readable: the name, region, identifiers, measurements and licence all stand, and the mesh file opens on its own.',
    meshTitle: 'This mesh could not be loaded',
    meshBody: 'The record above is still complete and readable, and the mesh file opens on its own.',
  },
  ar: {
    no3dTitle: 'العرض ثلاثي الأبعاد غير متاح على هذا الجهاز',
    no3d: 'WebGL متوقف أو محجوب، فلا يمكن رسم المجسم. السجل أعلاه كامل ومقروء: الاسم والمنطقة والمعرّفات والقياسات والترخيص كلها قائمة، وملف المجسم يُفتح وحده.',
    meshTitle: 'تعذّر تحميل هذا المجسم',
    meshBody: 'السجل أعلاه ما زال كاملًا ومقروءًا، وملف المجسم يُفتح وحده.',
  },
  es: {
    no3dTitle: 'Vista 3D no disponible en este dispositivo',
    no3d: 'WebGL está desactivado o bloqueado, así que la malla no se puede dibujar. El registro de arriba está completo y se puede leer: el nombre, la región, los identificadores, las medidas y la licencia siguen en pie, y el archivo de malla se abre por separado.',
    meshTitle: 'No se pudo cargar esta malla',
    meshBody: 'El registro de arriba sigue completo y legible, y el archivo de malla se abre por separado.',
  },
  de: {
    no3dTitle: '3D-Ansicht auf diesem Gerät nicht verfügbar',
    no3d: 'WebGL ist aus oder blockiert, deshalb lässt sich das Mesh nicht zeichnen. Der Datensatz oben ist vollständig und lesbar: Name, Region, Kennungen, Maße und Lizenz gelten weiter, und die Mesh-Datei lässt sich einzeln öffnen.',
    meshTitle: 'Diese Mesh-Datei konnte nicht geladen werden',
    meshBody: 'Der Datensatz oben bleibt vollständig und lesbar, und die Mesh-Datei lässt sich einzeln öffnen.',
  },
  fr: {
    no3dTitle: 'Vue 3D indisponible sur cet appareil',
    no3d: "WebGL est désactivé ou bloqué, le maillage ne peut donc pas être dessiné. La fiche ci-dessus est complète et lisible : le nom, la région, les identifiants, les mesures et la licence restent valables, et le fichier de maillage s'ouvre séparément.",
    meshTitle: "Ce maillage n'a pas pu être chargé",
    meshBody: "La fiche ci-dessus reste complète et lisible, et le fichier de maillage s'ouvre séparément.",
  },
  ru: {
    no3dTitle: 'Трёхмерный вид на этом устройстве недоступен',
    no3d: 'WebGL отключён или заблокирован, поэтому сетку нельзя нарисовать. Запись выше полная и доступна для чтения: название, область, идентификаторы, размеры и лицензия в силе, а файл сетки открывается отдельно.',
    meshTitle: 'Не удалось загрузить эту сетку',
    meshBody: 'Запись выше по-прежнему полная и доступная, а файл сетки открывается отдельно.',
  },
  hi: {
    no3dTitle: 'इस डिवाइस पर 3D दृश्य उपलब्ध नहीं',
    no3d: 'WebGL बंद या अवरुद्ध है, इसलिए मेश नहीं बनाया जा सकता। ऊपर का रिकॉर्ड पूरा और पठनीय है: नाम, क्षेत्र, पहचानकर्ता, माप और लाइसेंस सब मान्य हैं, और मेश फ़ाइल अलग से खुलती है।',
    meshTitle: 'यह मेश लोड नहीं हो सकी',
    meshBody: 'ऊपर का रिकॉर्ड अब भी पूरा और पठनीय है, और मेश फ़ाइल अलग से खुलती है।',
  },
  'zh-hans': {
    no3dTitle: '此设备无法显示 3D 视图',
    no3d: 'WebGL 已关闭或被阻止，因此无法绘制网格。上方记录完整可读：名称、区域、标识、尺寸和许可全部有效，网格文件可单独打开。',
    meshTitle: '无法加载此网格',
    meshBody: '上方记录仍然完整可读，网格文件可单独打开。',
  },
};
const fallback = FALLBACK[lang] || FALLBACK.en;
// A way to see the fallback on a device that does have WebGL: append ?nogl=1.
const FORCE_FALLBACK = /[?&]nogl=1(?:&|$)/.test(location.search);

const lang = (document.documentElement.lang || 'en').toLowerCase();
const t = COPY[lang] || COPY.en;

let indexPromise = null;
let teethPromise = null;

export function loadIndex() {
  if (!indexPromise) {
    indexPromise = fetch(BASE + 'index.json', {credentials: 'same-origin'})
      .then(r => { if (!r.ok) throw Error('library index'); return r.json(); });
  }
  return indexPromise;
}

export function loadTeeth() {
  if (!teethPromise) {
    teethPromise = fetch(BASE + 'teeth.json', {credentials: 'same-origin'})
      .then(r => { if (!r.ok) throw Error('teeth'); return r.json(); });
  }
  return teethPromise;
}

const name = s => (lang === 'ar' ? (s.name_ar || s.name_en || s.name) : (s.name_en || s.name));
const mm = v => (typeof v === 'number' ? (Math.round(v * 10) / 10).toFixed(1) : '—');

function extentText(extent) {
  if (!Array.isArray(extent) || extent.length !== 3) return '—';
  return extent.map(mm).join(' × ');
}

function toothDims(tooth) {
  const d = (tooth && tooth.dimensions_mm) || {};
  const bits = [];
  const pick = (...keys) => {
    for (const k of keys) if (typeof d[k] === 'number') return d[k];
    return null;
  };
  const crown = pick('crown_length');
  const root = pick('root_length');
  const md = pick('mesiodistal_at_contact', 'mesiodistal_at_cervix');
  const bl = pick('buccolingual_at_crest', 'labiolingual_at_crest', 'buccolingual_at_cervix', 'labiolingual_at_cervix');
  if (crown != null) bits.push(`${t.dental} ${mm(crown)} mm`);
  if (root != null) bits.push(`${t.root} ${mm(root)} mm`);
  if (md != null) bits.push(`${t.md} ${mm(md)} mm`);
  if (bl != null) bits.push(`${t.bl} ${mm(bl)} mm`);
  const canals = tooth.canals && tooth.canals.typical;
  if (canals != null) bits.push(`${t.canals} ${canals}`);
  return bits.join(' · ');
}

export function mountLibrary(root) {
  const toolbar = document.createElement('div');
  toolbar.className = 'al-toolbar';
  toolbar.innerHTML = `
    <label class="al-field"><span></span><input type="search" autocomplete="off" dir="auto"></label>
    <label class="al-field"><span></span><select></select></label>`;
  const searchLabel = toolbar.querySelector('.al-field span');
  const regionLabel = toolbar.querySelectorAll('.al-field span')[1];
  const search = toolbar.querySelector('input');
  const region = toolbar.querySelector('select');
  searchLabel.textContent = t.search;
  regionLabel.textContent = t.region;
  search.placeholder = t.search;

  const count = document.createElement('p');
  count.className = 'al-count';
  count.setAttribute('role', 'status');

  const body = document.createElement('div');
  body.className = 'al-body';
  // A plain list of buttons, not an invented listbox: the browser knows what a list
  // of buttons is, every item is reachable with Tab, and the selected one carries
  // aria-current so it is announced as current rather than as a widget state the
  // markup cannot actually maintain.
  const list = document.createElement('ul');
  list.className = 'al-list';
  list.setAttribute('aria-label', t.listLabel);
  const detail = document.createElement('div');
  detail.className = 'al-detail';
  detail.innerHTML = `<p class="al-sub">${t.loading}</p>`;
  body.append(list, detail);

  const note = document.createElement('p');
  note.className = 'al-note';
  note.textContent = t.note;

  // The selection is announced: the list itself is a list of buttons, so nothing
  // tells a screen reader that the detail panel changed unless we say so.
  const live = document.createElement('p');
  live.className = 'visually-hidden';
  live.setAttribute('role', 'status');
  live.setAttribute('aria-live', 'polite');
  const announce = message => { live.textContent = message; };

  root.append(toolbar, count, body, note, live);

  let index = null;
  let teeth = null;
  let selected = null;

  const defaultRegion = root.dataset.defaultRegion || '';

  function matches(s, q) {
    if (!q) return true;
    const hay = [s.id, s.name_en, s.name_ar, s.fdi, s.region, s.subregion, s.tooth_type]
      .filter(Boolean).join(' ').toLowerCase();
    return hay.includes(q);
  }

  function rows() {
    const q = search.value.trim().toLowerCase();
    const regionName = region.value;
    return index.structures.filter(s =>
      (regionName === '*' || s.region === regionName) && matches(s, q));
  }

  function drawList() {
    const items = rows();
    list.textContent = '';
    if (!items.length) {
      const li = document.createElement('li');
      li.className = 'al-empty';
      li.textContent = t.empty;
      list.append(li);
    }
    for (const s of items) {
      const li = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'al-pick';
      button.dataset.structureId = s.id;
      if (selected === s.id) button.setAttribute('aria-current', 'true');
      const label = document.createElement('span');
      label.textContent = name(s);
      const id = document.createElement('span');
      id.className = 'al-id';
      id.textContent = s.fdi ? `FDI ${s.fdi}` : s.id;
      button.append(label, id);
      button.addEventListener('click', () => select(s.id, true));
      li.append(button);
      list.append(li);
    }
    count.textContent = t.count(items.length, index.structures.length);
  }

  function fact(dl, label, value) {
    if (!value) return;
    const dt = document.createElement('dt');
    dt.textContent = label;
    const dd = document.createElement('dd');
    dd.textContent = value;
    dl.append(dt, dd);
  }

  async function select(id, scroll) {
    const s = index.structures.find(x => x.id === id);
    if (!s) return;
    selected = s.id;
    list.querySelectorAll('.al-pick').forEach(b => {
      if (b.dataset.structureId === s.id) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
    });
    announce(`${name(s)} · ${[s.region, s.subregion].filter(Boolean).join(' · ')}`);
    history.replaceState(null, '', '#' + s.id);

    detail.textContent = '';
    const h = document.createElement('h3');
    h.textContent = name(s);
    const sub = document.createElement('p');
    sub.className = 'al-sub';
    sub.textContent = [s.region, s.subregion].filter(Boolean).join(' · ');
    const dl = document.createElement('dl');
    dl.className = 'al-facts';
    fact(dl, t.id, s.id);
    fact(dl, t.regionLabel, [s.region, s.subregion].filter(Boolean).join(' · '));
    fact(dl, t.side, s.side || '');
    fact(dl, t.fma, s.fma || '');
    fact(dl, t.extent, extentText(s.extent_mm));
    fact(dl, t.triangles, s.triangles ? String(s.triangles) : '');
    fact(dl, t.licence, s.licence ? licenceText(s.licence) : '');
    detail.append(h, sub, dl);

    if (s.parametric) {
      const p = document.createElement('p');
      p.className = 'al-parametric';
      p.textContent = `${t.parametric} · ${t.parametric_note}`;
      detail.append(p);
    }

    if (s.kind === 'tooth') {
      try {
        teeth = teeth || await loadTeeth();
        const tooth = teeth.teeth.find(x => x.fdi === s.fdi);
        if (tooth) {
          const p = document.createElement('p');
          p.className = 'al-dims';
          const own = tooth.extent_aligned_mm
            ? ` · ${t.extentAligned} ${extentText(tooth.extent_aligned_mm)}`
            : '';
          p.textContent = toothDims(tooth) + own;
          detail.append(p);
        }
      } catch { /* the measurements are an addition, the record above stands */ }
    }

    const stage = document.createElement('div');
    stage.className = 'al-stage';
    const canvas = document.createElement('canvas');
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', name(s));
    stage.append(canvas);
    const actions = document.createElement('div');
    actions.className = 'al-actions';
    const link = document.createElement('a');
    link.className = 'textlink';
    link.href = BASE + s.mesh;
    link.textContent = t.download;
    const status = document.createElement('span');
    status.className = 'al-status';
    status.setAttribute('role', 'status');
    actions.append(link, status);
    detail.append(stage, actions);

    if (scroll && list.scrollIntoView) {
      const active = list.querySelector('[aria-current="true"]');
      if (active) active.scrollIntoView({block: 'nearest'});
    }

    openMesh(canvas, status, BASE + s.mesh);
  }

  function showFallback(canvas, status, title, body) {
    const stage = canvas.parentNode;
    if (!stage || stage.dataset.state === 'error') return;
    stage.dataset.state = 'error';
    canvas.hidden = true;
    const box = document.createElement('div');
    box.className = 'al-fallback';
    const head = document.createElement('p');
    head.className = 'al-fallback-title';
    head.textContent = title;
    const text = document.createElement('p');
    text.textContent = body;
    box.append(head, text);
    stage.append(box);
    status.textContent = title;
  }

  function openMesh(canvas, status, url) {
    let renderer;
    if (FORCE_FALLBACK) { showFallback(canvas, status, fallback.no3dTitle, fallback.no3d); return; }
    try { renderer = initRenderer(canvas); }
    catch { showFallback(canvas, status, fallback.no3dTitle, fallback.no3d); return; }
    let yaw = 0.35, pitch = 0.14, zoom = 1, frame = null, mesh = null;
    const draw = () => {
      if (frame != null) return;
      frame = requestAnimationFrame(() => { frame = null; renderer.render(yaw, pitch, zoom); });
    };
    status.textContent = t.loading;
    fetch(url, {credentials: 'same-origin'})
      .then(r => { if (!r.ok) throw Error('mesh'); return r.text(); })
      .then(text => {
        mesh = parseStaticOBJ(text, {orient: isToothMesh(url)});
        renderer.setMesh(mesh);
        status.textContent = t.ready;
        draw();
      })
      .catch(() => showFallback(canvas, status, fallback.meshTitle, fallback.meshBody));

    let drag = null;
    canvas.addEventListener('pointerdown', e => {
      drag = {id: e.pointerId, x: e.clientX, y: e.clientY, yaw, pitch};
      canvas.setPointerCapture(e.pointerId);
      canvas.classList.add('dragging');
    });
    canvas.addEventListener('pointermove', e => {
      if (!drag || drag.id !== e.pointerId) return;
      yaw = drag.yaw + (e.clientX - drag.x) * 0.011;
      pitch = drag.pitch + (e.clientY - drag.y) * 0.011;
      draw();
    });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      canvas.addEventListener(ev, e => {
        if (!drag || drag.id !== e.pointerId) return;
        drag = null;
        canvas.classList.remove('dragging');
      });
    }
    canvas.addEventListener('keydown', e => {
      if (e.key === 'ArrowLeft') yaw -= 0.15;
      else if (e.key === 'ArrowRight') yaw += 0.15;
      else if (e.key === 'ArrowUp') pitch -= 0.15;
      else if (e.key === 'ArrowDown') pitch += 0.15;
      else if (e.key === '+' || e.key === '=') zoom = Math.min(2.3, zoom + 0.1);
      else if (e.key === '-') zoom = Math.max(0.65, zoom - 0.1);
      else return;
      e.preventDefault();
      draw();
    });
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(draw).observe(canvas);
  }

  loadIndex().then(data => {
    index = data;
    region.textContent = '';
    const all = document.createElement('option');
    all.value = '*';
    all.textContent = t.all;
    region.append(all);
    for (const r of data.regions) {
      const option = document.createElement('option');
      option.value = r.name;
      option.textContent = `${lang === 'ar' ? (r.name_ar || r.name) : r.name} (${r.structures})`;
      region.append(option);
    }
    region.value = data.regions.some(r => r.name === defaultRegion) ? defaultRegion : '*';
    region.addEventListener('change', drawList);
    search.addEventListener('input', drawList);
    drawList();
    const wanted = location.hash ? location.hash.slice(1) : '';
    const first = data.structures.find(s => s.id === wanted) ||
      data.structures.find(s => s.region === region.value) || data.structures[0];
    if (first) select(first.id, false);
    window.AtlasAnatomyLibrary = {index: data, byId: id => data.structures.find(s => s.id === id),
      byFdi: fdi => data.structures.find(s => s.fdi === String(fdi))};
  }).catch(() => {
    detail.innerHTML = `<p class="al-sub">${t.failed}</p>`;
  });
}

if (typeof document !== 'undefined') {
  const mount = () => document.querySelectorAll('[data-anatomy-library]').forEach(mountLibrary);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
}
