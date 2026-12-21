/* DentaLoop case file: the clinic exports a case, the lab imports it.
 *
 * Drop-in for /dentaloop/lab/. It adds two buttons. Export writes a JSON document with the case as
 * the page holds it, the scan file's name, size and SHA-256, and a SHA-256 over the document itself.
 * Import verifies that digest before it touches the page: a file that does not verify is refused,
 * not imported with a warning, because a case that half-lands is worse than one that does not land.
 *
 * No server, no account, no upload: the file is the transfer.
 */
(function () {
  'use strict';
  var FORMAT = 'dentaloop.case';
  var VERSION = 1;
  var T = {
    en: { export: 'Export the case file', import: 'Import a case file', exported: 'Case file written.', imported: 'Case imported and verified.', badFormat: 'That file is not a DentaLoop case file.', badVersion: 'That case file is a version this page does not read.', badDigest: 'That case file does not verify: its digest does not match its contents, so nothing was imported.', badShape: 'That case file is missing the case it claims to hold.', empty: 'There is no case here to export yet.', label: 'Case file' , limits: 'The digest proves this file was not changed after export. It does not prove who wrote it, and it is not a signature. The file holds only what is typed on this page.' },
    ar: { export: 'صدّر ملف الحالة', import: 'استورد ملف حالة', exported: 'ملف الحالة اتكتب.', imported: 'الحالة اتستوردت واتأكدت.', badFormat: 'الملف ده مش ملف حالة DentaLoop.', badVersion: 'نسخة الملف دي الصفحة مش بتقراها.', badDigest: 'الملف ده مش متأكد: البصمة مش مطابقة لمحتواه، فمفيش حاجة اتستوردت.', badShape: 'الملف ناقص الحالة اللي بيقول عليها.', empty: 'مفيش حالة هنا تتصدّر لسه.', label: 'ملف الحالة' , limits: 'البصمة بتثبت إن الملف ما اتغيّرش بعد التصدير. مش بتثبت مين كتبه، ومش توقيع. الملف بيحمل اللي مكتوب في الصفحة دي بس.' },
    de: { export: 'Fallakte exportieren', import: 'Fallakte importieren', exported: 'Fallakte geschrieben.', imported: 'Fall importiert und geprüft.', badFormat: 'Diese Datei ist keine DentaLoop-Fallakte.', badVersion: 'Diese Version der Fallakte liest die Seite nicht.', badDigest: 'Diese Fallakte prüft nicht: ihr Digest passt nicht zum Inhalt, es wurde nichts importiert.', badShape: 'Dieser Fallakte fehlt der Fall, den sie angibt.', empty: 'Hier gibt es noch keinen Fall zum Exportieren.', label: 'Fallakte' , limits: 'Der Digest belegt, dass diese Datei nach dem Export nicht verändert wurde. Er belegt nicht, wer sie erstellt hat, und er ist keine Signatur. Die Datei enthält nur, was auf dieser Seite eingetragen ist.' },
    fr: { export: 'Exporter le dossier', import: 'Importer un dossier', exported: 'Dossier écrit.', imported: 'Dossier importé et vérifié.', badFormat: "Ce fichier n'est pas un dossier DentaLoop.", badVersion: 'Cette version de dossier n\'est pas lue par cette page.', badDigest: "Ce dossier ne se vérifie pas : son empreinte ne correspond pas à son contenu, rien n'a été importé.", badShape: 'Ce dossier n\'a pas le cas qu\'il annonce.', empty: "Il n'y a pas encore de cas à exporter.", label: 'Dossier' , limits: 'L’empreinte prouve que ce fichier n’a pas été modifié après l’export. Elle ne prouve pas qui l’a écrit et ce n’est pas une signature. Le fichier ne contient que ce qui est saisi sur cette page.' },
    es: { export: 'Exportar el expediente', import: 'Importar un expediente', exported: 'Expediente escrito.', imported: 'Expediente importado y verificado.', badFormat: 'Ese archivo no es un expediente DentaLoop.', badVersion: 'Esta página no lee esa versión del expediente.', badDigest: 'Ese expediente no se verifica: su huella no coincide con su contenido, así que no se importó nada.', badShape: 'A ese expediente le falta el caso que dice tener.', empty: 'Todavía no hay ningún caso que exportar.', label: 'Expediente' , limits: 'La huella demuestra que este archivo no cambió después de exportarlo. No demuestra quién lo escribió y no es una firma. El archivo solo contiene lo que se escribe en esta página.' },
    ru: { export: 'Экспортировать дело', import: 'Импортировать дело', exported: 'Файл дела записан.', imported: 'Дело импортировано и проверено.', badFormat: 'Это не файл дела DentaLoop.', badVersion: 'Эта версия файла дела страницей не читается.', badDigest: 'Файл не проверяется: отпечаток не совпадает с содержимым, поэтому ничего не импортировано.', badShape: 'В файле нет дела, о котором он заявляет.', empty: 'Здесь пока нет дела для экспорта.', label: 'Файл дела' , limits: 'Отпечаток доказывает, что файл не изменён после экспорта. Он не доказывает, кто его создал, и это не подпись. В файле только то, что введено на этой странице.' },
    hi: { export: 'केस फ़ाइल निर्यात करें', import: 'केस फ़ाइल आयात करें', exported: 'केस फ़ाइल लिखी गई।', imported: 'केस आयात और सत्यापित हुआ।', badFormat: 'यह DentaLoop केस फ़ाइल नहीं है।', badVersion: 'केस फ़ाइल का यह संस्करण यह पेज नहीं पढ़ता।', badDigest: 'यह केस फ़ाइल सत्यापित नहीं होती: इसका डाइजेस्ट सामग्री से मेल नहीं खाता, इसलिए कुछ आयात नहीं हुआ।', badShape: 'इस केस फ़ाइल में वह केस नहीं है जिसका दावा है।', empty: 'यहाँ निर्यात करने के लिए अभी कोई केस नहीं है।', label: 'केस फ़ाइल' , limits: 'डाइजेस्ट साबित करता है कि निर्यात के बाद यह फ़ाइल बदली नहीं गई। यह नहीं बताता कि इसे किसने बनाया, और यह हस्ताक्षर नहीं है। फ़ाइल में केवल वही है जो इस पेज पर लिखा गया है।' },
    'zh-hans': { export: '导出病例文件', import: '导入病例文件', exported: '病例文件已写入。', imported: '病例已导入并通过校验。', badFormat: '这不是 DentaLoop 病例文件。', badVersion: '此页面无法读取该版本的病例文件。', badDigest: '该病例文件未通过校验：摘要与内容不符，因此没有导入任何内容。', badShape: '该病例文件缺少它声称包含的病例。', empty: '这里还没有可导出的病例。', label: '病例文件' , limits: '摘要证明该文件在导出后未被改动。它不证明由谁创建，也不是签名。文件中只包含本页填写的内容。' }
  };
  var lang = document.documentElement.lang || 'en';
  if (!T[lang]) lang = lang.indexOf('zh') === 0 ? 'zh-hans' : 'en';
  var t = T[lang];

  var FIELDS = ['lo_lab_slug', 'lo_lab_email', 'lo_lab_city', 'lo_dentist', 'lo_practice', 'lo_contact', 'lo_lab', 'lo_sent', 'lo_due', 'lo_appointment',
    'lo_urgency', 'lo_indication', 'lo_stage', 'lo_material', 'lo_shade_system', 'lo_shade', 'lo_delivery',
    'lo_delivery_address', 'lo_c_margin', 'lo_c_thickness', 'lo_c_contacts', 'lo_c_occlusion', 'lo_allergies',
    'lo_notes', 'lo_substitution'];

  function $(id) { return document.getElementById(id); }

  function stable(v) {
    if (v === null || typeof v !== 'object') return JSON.stringify(v);
    if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
    return '{' + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ':' + stable(v[k]); }).join(',') + '}';
  }

  function sha256(text) {
    var bytes = new TextEncoder().encode(text);
    return crypto.subtle.digest('SHA-256', bytes).then(function (buf) {
      return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
    });
  }

  function collect() {
    var fields = {};
    FIELDS.forEach(function (id) { var e = $(id); if (e) fields[id] = e.value; });
    var teeth = [];
    document.querySelectorAll('.d-t[aria-pressed="true"]').forEach(function (b) { teeth.push(b.getAttribute('data-f')); });
    var scan = null;
    var input = $('stl');
    if (input && input.files && input.files[0]) {
      scan = { name: input.files[0].name, bytes: input.files[0].size };
    }
    var selects = {};
    ['sys', 'role', 'ind'].forEach(function (id) { var e = $(id); if (e) selects[id] = e.value; });
    // The units are data the case carries, not a verdict about it: which tooth is a crown,
    // which is a pontic. Without them an imported case comes back with its teeth and is
    // refused until the technician re-adds the unit.
    var units = [];
    Array.prototype.forEach.call(document.querySelectorAll('.lo-role'), function (el) {
      units.push({ i: Number(el.getAttribute('data-i')), role: el.value });
    });
    return { fields: fields, teeth: teeth.sort(), scan: scan, selects: selects, units: units };
  }

  function apply(doc) {
    var s = doc.selects || {};
    ['sys', 'role', 'ind'].forEach(function (id) {
      var e = $(id);
      if (e && s[id] !== undefined) { e.value = s[id]; e.dispatchEvent(new Event('change', { bubbles: true })); }
    });
    document.querySelectorAll('.d-t').forEach(function (b) {
      var want = (doc.teeth || []).indexOf(b.getAttribute('data-f')) >= 0;
      if ((b.getAttribute('aria-pressed') === 'true') !== want) b.click();
    });
    Object.keys(doc.fields || {}).forEach(function (id) {
      var e = $(id);
      if (e) { e.value = doc.fields[id]; e.dispatchEvent(new Event('change', { bubbles: true })); }
    });
    /* A file written before the lab became a choice carries the lab's name and no slug.
       Restoring it as "no lab chosen" would show a case that names a lab while the page
       says it has none, so the name is put back into the chooser as a lab that is not in
       the list. What the page then says about the case is computed from the case as it is
       now, not from what the file said about it when it was written. */
    if (Array.isArray(doc.units)) {
      doc.units.forEach(function (u) {
        var el = document.querySelector('.lo-role[data-i="' + Number(u.i) + '"]');
        if (el && u.role) { el.value = u.role; el.dispatchEvent(new Event('change', { bubbles: true })); }
      });
    }
    var named = (doc.fields && doc.fields.lo_lab || '').trim();
    var slug = (doc.fields && doc.fields.lo_lab_slug || '').trim();
    var pick = $('lo_lab_pick');
    if (pick) {
      var want = slug && slug !== '__other' ? slug : (named ? '__other' : '');
      if (pick.value !== want) { pick.value = want; pick.dispatchEvent(new Event('change', { bubbles: true })); }
      if (want === '__other') {
        var f = $('lo_lab');
        if (f && named) { f.value = named; f.dispatchEvent(new Event('change', { bubbles: true })); }
      }
    }
  }

  var lastStatus = { msg: '', bad: false };

  function status(msg, bad) {
    lastStatus = { msg: msg, bad: !!bad };
    var el = $('dl-case-status');
    if (!el) return;
    el.textContent = msg;
    el.style.color = bad ? '#8a1c1c' : '';
  }

  function exportCase() {
    var c = collect();
    if (!c.teeth.length && !(c.fields.lo_dentist || '').trim()) return status(t.empty, true);
    var body = { format: FORMAT, version: VERSION, created_at: new Date().toISOString(), case: c };
    var digest = null;
    sha256(stable(body)).then(function (d) {
      body.digest = d;
      var text = JSON.stringify(body, null, 1);
      var url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      var a = document.createElement('a');
      a.href = url;
      a.download = 'dentaloop-case.json';
      a.click();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      status(t.exported, false);
    });
  }

  function importCase(file) {
    var reader = new FileReader();
    reader.onload = function () {
      var doc;
      try { doc = JSON.parse(String(reader.result)); } catch (e) { return status(t.badFormat, true); }
      if (!doc || doc.format !== FORMAT) return status(t.badFormat, true);
      if (doc.version !== VERSION) return status(t.badVersion, true);
      if (!doc.case) return status(t.badShape, true);
      var given = doc.digest;
      var copy = JSON.parse(JSON.stringify(doc));
      delete copy.digest;
      sha256(stable(copy)).then(function (d) {
        if (d !== given) return status(t.badDigest, true);
        apply(doc.case);
        status(t.imported, false);
      });
    };
    reader.readAsText(file);
  }

  function labels(tt) {
    var box = $('dl-case-file');
    if (!box) return;
    var h = box.querySelector('h2'); if (h) h.textContent = tt.label;
    var ex = $('dl-case-export'); if (ex) ex.textContent = tt.export;
    var lb = box.querySelector('label.btn'); if (lb && lb.firstChild) lb.firstChild.nodeValue = tt.import;
    var lm = $('dl-case-limits'); if (lm) lm.textContent = tt.limits;
    var st = $('dl-case-status');
    if (st && lastStatus.msg) { st.textContent = lastStatus.msg; st.style.color = lastStatus.bad ? '#8a1c1c' : ''; }
  }

  function mount() {
    if ($('dl-case-file')) return false;
    var host = $('stl') ? $('stl').closest('section, div') : null;
    if (!host) return false;
    var box = document.createElement('section');
    box.id = 'dl-case-file';
    box.style.cssText = 'margin-top:14px;padding:14px;border:1px solid rgba(0,0,0,.12);border-radius:10px';
    box.innerHTML = '<h2 style="margin:0 0 8px;font-size:15px">' + t.label + '</h2>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">' +
      '<button class="btn ghost small" id="dl-case-export" type="button">' + t.export + '</button>' +
      '<label class="btn ghost small" style="cursor:pointer">' + t.import +
      '<input id="dl-case-input" type="file" accept="application/json,.json" style="display:none"></label>' +
      '<span id="dl-case-status" class="hint" style="font-size:12px" aria-live="polite"></span></div>' +
      '<p class="fine" id="dl-case-limits" style="font-size:12px;margin:8px 0 0">' + t.limits + '</p>';
    host.parentNode.insertBefore(box, host.nextSibling);
    $('dl-case-export').addEventListener('click', exportCase);
    $('dl-case-input').addEventListener('change', function (e) {
      if (e.target.files && e.target.files[0]) importCase(e.target.files[0]);
    });
    // A re-mounted block comes back in the reader's language, with the last message still showing.
    var l = document.documentElement.lang || 'en';
    if (!T[l]) l = l.indexOf('zh') === 0 ? 'zh-hans' : 'en';
    labels(T[l]);
    return true;
  }

  var tries = 0;
  var timer = setInterval(function () {
    tries++;
    if (mount() || tries > 40) clearInterval(timer);
  }, 250);

  // The lab form re-renders when a case is imported: the block is rebuilt into place rather
  // than left missing, and the import message goes back up with it.
  if (window.MutationObserver) {
    var queued = false;
    new MutationObserver(function () {
      if (queued) return;
      queued = true;
      setTimeout(function () {
        queued = false;
        if (!$('dl-case-file') && $('stl')) mount();
      }, 60);
    }).observe(document.body, { childList: true, subtree: true });
    new MutationObserver(function () {
      var l = document.documentElement.lang || 'en';
      if (!T[l]) l = l.indexOf('zh') === 0 ? 'zh-hans' : 'en';
      labels(T[l]);
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  }
})();
