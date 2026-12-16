'use strict';
(function () {
  var t = window.atlasI18n(), fmt = window.atlasFmt;
  var LANG = document.documentElement.lang === 'ar' ? 'ar' : 'en';
  /* Rates read from the Egyptian Customs Authority tariff. Each line keeps the
     gazette it came from and the page it sits on, so any figure can be checked. */
  var GAZETTE = { 2022: 'd772d67c-ffad-4b8c-b89e-fcdd188d2064', 2023: 'd74c21ef-7441-499f-9a00-928533ad0c4a' };
  var ROWS = [
 {
  "code": "0101.21",
  "en": "Purebred breeding horses",
  "ar": "خيول أصيلة للتناسل",
  "rate": 5,
  "year": 2022,
  "page": 24,
  "eff": "2022-06-07"
 },
 {
  "code": "0805.10",
  "en": "Fresh or dried oranges",
  "ar": "برتقال طازج أو مجفف",
  "rate": 60,
  "year": 2022,
  "page": 57,
  "eff": "2022-06-07"
 },
 {
  "code": "0901.11",
  "en": "Unroasted, non-decaffeinated coffee",
  "ar": "بن غير محمص بالكافيين",
  "rate": 0,
  "year": 2022,
  "page": 59,
  "eff": "2022-06-07"
 },
 {
  "code": "0901.12",
  "en": "Unroasted, decaffeinated coffee",
  "ar": "بن غير محمص منزوع الكافيين",
  "rate": 0,
  "year": 2022,
  "page": 59,
  "eff": "2022-06-07"
 },
 {
  "code": "0901.21",
  "en": "Roasted, non-decaffeinated coffee",
  "ar": "بن محمص بالكافيين",
  "rate": 10,
  "year": 2022,
  "page": 59,
  "eff": "2022-06-07"
 },
 {
  "code": "0901.22",
  "en": "Roasted, decaffeinated coffee",
  "ar": "بن محمص منزوع الكافيين",
  "rate": 10,
  "year": 2022,
  "page": 59,
  "eff": "2022-06-07"
 },
 {
  "code": "0901.90",
  "en": "Unroasted coffee husks and skins",
  "ar": "قشور بن غير محمص",
  "rate": 5,
  "year": 2022,
  "page": 59,
  "eff": "2022-06-07"
 },
 {
  "code": "0901.90",
  "en": "Other products within heading 09.01",
  "ar": "بن ومنتجات بن أخرى ضمن البند",
  "rate": 20,
  "year": 2022,
  "page": 59,
  "eff": "2022-06-07"
 },
 {
  "code": "4202.12",
  "en": "Cases in this group with a plastics or textile outer surface",
  "ar": "حقائب وعلب نقل بسطح من اللدائن أو النسيج",
  "rate": 60,
  "year": 2022,
  "page": 204,
  "eff": "2022-06-07"
 },
 {
  "code": "4819.10",
  "en": "Cartons and boxes of corrugated paper or paperboard",
  "ar": "صناديق من ورق أو ورق مقوى مموج",
  "rate": 20,
  "year": 2022,
  "page": 230,
  "eff": "2022-06-07"
 },
 {
  "code": "6109.10",
  "en": "Cotton T-shirts, singlets and similar knitted articles",
  "ar": "قمصان تي شيرت قطنية محبوكة",
  "rate": 40,
  "year": 2022,
  "page": 281,
  "eff": "2022-06-07"
 },
 {
  "code": "6912.00",
  "en": "Ceramic household ware other than porcelain",
  "ar": "أدوات مائدة ومطبخ منزلية خزفية غير البورسلين",
  "rate": 60,
  "year": 2022,
  "page": 309,
  "eff": "2022-06-07"
 },
 {
  "code": "8471.30",
  "en": "Portable computers up to 10 kg with CPU, keyboard and display",
  "ar": "حاسوب محمول حتى 10 كجم بوحدة معالجة ولوحة مفاتيح وشاشة",
  "rate": 0,
  "year": 2022,
  "page": 400,
  "eff": "2022-06-07"
 },
 {
  "code": "8517.13",
  "en": "Smartphones",
  "ar": "هواتف ذكية",
  "rate": 10,
  "year": 2022,
  "page": 416,
  "eff": "2022-06-07"
 },
 {
  "code": "8517.62",
  "en": "Data reception, conversion and transmission equipment",
  "ar": "أجهزة استقبال وتحويل وإرسال البيانات",
  "rate": 0,
  "year": 2022,
  "page": 417,
  "eff": "2022-06-07"
 },
 {
  "code": "8712.00",
  "en": "Non-motorized bicycles and other cycles",
  "ar": "دراجات غير مزودة بمحرك",
  "rate": 20,
  "year": 2022,
  "page": 440,
  "eff": "2022-06-07"
 },
 {
  "code": "9403.60",
  "en": "Other wooden furniture",
  "ar": "أثاث خشبي آخر",
  "rate": 60,
  "year": 2022,
  "page": 467,
  "eff": "2022-06-07"
 },
 {
  "code": "9503.00",
  "en": "Toys, puzzles and dolls in heading 95.03",
  "ar": "لعب وألغاز ودمى ضمن البند",
  "rate": 20,
  "year": 2022,
  "page": 472,
  "eff": "2022-06-07"
 },
 {
  "code": "9701.21",
  "en": "Qualifying paintings and drawings over 100 years old",
  "ar": "لوحات ورسومات يدوية يزيد عمرها على 100 سنة ضمن البند",
  "rate": 30,
  "year": 2022,
  "page": 480,
  "eff": "2022-06-07"
 },
 {
  "code": "8524.91.20.00",
  "en": "LCD display modules, other than open cells, for goods of heading 85.28",
  "ar": "وحدات عرض LCD، غير الألواح المفتوحة، لأصناف البند 85.28",
  "rate": 20,
  "year": 2023,
  "page": 5,
  "eff": "2023-02-28",
  "hash": "a8dacfc213a331d0e932f9f766e0f94e537819f9d6acdeab47019d429d444df2"
 },
 {
  "code": "8524.92.20.00",
  "en": "OLED display modules, other than open cells, for goods of heading 85.28",
  "ar": "وحدات عرض OLED، غير الألواح المفتوحة، لأصناف البند 85.28",
  "rate": 20,
  "year": 2023,
  "page": 5,
  "eff": "2023-02-28",
  "hash": "741986cd256f3cff5e679e21333e7af638cbd7cacb8c502bc6a6952146fcda9c"
 }
];
  var search = document.getElementById('cc-search');
  if (!search) return;
  var list = document.getElementById('cc-list'), status = document.getElementById('cc-status');
  var rateBox = document.getElementById('cc-rate'), valueBox = document.getElementById('cc-value');
  var inv = document.getElementById('cc-inv'), frt = document.getElementById('cc-frt'), ins = document.getElementById('cc-ins');
  var missing = document.getElementById('cc-missing'), mcount = document.getElementById('cc-missing-count');
  var actions = document.getElementById('cc-actions'), download = document.getElementById('cc-download');
  var sheetBox = document.getElementById('cc-sheet'), sheetList = document.getElementById('cc-sheet-body');
  var sheetTotal = document.getElementById('cc-sheet-total'), sheetCount = document.getElementById('cc-sheet-count');
  var addBtn = document.getElementById('cc-add'), csvBtn = document.getElementById('cc-sheet-csv'), clearBtn = document.getElementById('cc-sheet-clear');
  var SHEET = 'atlas.customs.sheet.v1';
  var selected = null;
  var sheet = (function () {
    try { var v = JSON.parse(localStorage.getItem(SHEET) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; }
  })();
  function saveSheet() { try { localStorage.setItem(SHEET, JSON.stringify(sheet)); } catch (e) {} }

  function L(k, d) { return (t[k] == null || t[k] === '') ? d : t[k]; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function label(r) { return LANG === 'ar' ? r.ar : r.en; }
  function money(n) { return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function num(el) { var v = parseFloat(String(el.value).replace(/,/g, '')); return isFinite(v) && v > 0 ? v : 0; }
  function tariffUrl(r) {
    var chapter = Number(r.code.slice(0, 2));
    return 'https://customs.gov.eg/Services/Tarif?type=1&chapterId=' + chapter + '&textSearch=' + encodeURIComponent(r.code);
  }
  function gazetteUrl(r) { return 'https://customs.gov.eg/Upload/ECAAdminace/' + GAZETTE[r.year] + '.pdf#page=' + r.page; }

  /* Search aids, not classification advice. Fold Arabic letter variants and
     Arabic-Indic digits so typing looks like typing, and map the everyday words
     people actually use onto the words these recorded lines are written in
     ("قهوة" finds the coffee lines, "٠٩٠١" finds heading 09.01). */
  var ALIAS = {
    'قهوه': 'بن', 'برتقان': 'برتقال', 'موبايل': 'هواتف', 'موبيل': 'هواتف',
    'تليفون': 'هواتف', 'موبايلات': 'هواتف', 'لابتوب': 'حاسوب', 'لاب توب': 'حاسوب',
    'كمبيوتر': 'حاسوب', 'شنطه': 'حقائب', 'كارتون': 'صناديق', 'كرتون': 'صناديق',
    'موبيليا': 'اثاث', 'عجله': 'دراجات', 'بسكليته': 'دراجات', 'شاشه': 'عرض',
    'mobile': 'smartphones', 'phone': 'smartphones', 'laptop': 'portable computers',
    'bag': 'cases', 'bags': 'cases', 'carton': 'boxes', 'screen': 'display'
  };
  function fold(v) {
    return String(v == null ? '' : v).toLowerCase()
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[\u06f0-\u06f9]/g, function (d) { return String(d.charCodeAt(0) - 0x06f0); })
      .replace(/[\u064b-\u0652\u0670\u0640]/g, '')
      .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')
      .replace(/\u0629/g, '\u0647')
      .replace(/[\u0649\u064a]/g, '\u064a');
  }
  function needles(q) {
    var out = [q];
    Object.keys(ALIAS).forEach(function (k) {
      if (q.indexOf(fold(k)) > -1) out.push(q.split(fold(k)).join(fold(ALIAS[k])));
    });
    return out;
  }
  /* Whole-word match for words, so "بن" does not fire on "البند". */
  function hit(hay, n) {
    if (!n) return false;
    var safe = n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    /* Arabic words carry clitics ("وشاشة", "البن"), so allow a short prefix there. */
    var arabic = /[\u0600-\u06FF]/.test(n);
    var lead = arabic ? '(?:[\u0648\u0641\u0628\u0644\u0643\u0627]{0,2})' : '';
    var tail = arabic ? '' : 's?';
    return new RegExp('(^|[^\\p{L}\\p{N}])' + lead + safe + tail + '([^\\p{L}\\p{N}]|$)', 'u').test(hay);
  }
  var showAll = false;
  function drawList() {
    var term = fold((search.value || '').trim());
    var digits = term.replace(/[^0-9]/g, '');
    var want = term ? needles(term) : [];
    var hits = ROWS.filter(function (r) {
      if (!term) return true;
      var code = r.code.replace(/[^0-9]/g, '');
      var hay = fold(r.en + ' ' + r.ar);
      return (digits && code.indexOf(digits) !== -1) ||
        want.some(function (n) { return hit(hay, n); });
    });
    list.innerHTML = '';
    if (!hits.length) { status.textContent = t.nomatch; status.setAttribute('data-state', 'error'); return; }
    /* Before you type, five lines are enough to show the shape of the set;
       the rest is one tap away instead of a wall of codes. */
    var shown = (term || showAll) ? hits.length : Math.min(5, hits.length);
    hits.slice(0, shown).forEach(function (r) {
      var li = document.createElement('li');
      li.className = 'pick-row';
      li.innerHTML = '<button type="button" class="pick">' +
        '<span class="pick-code mono">' + esc(r.code) + '</span>' +
        '<span class="pick-desc">' + esc(label(r)) + '</span>' +
        '<span class="pick-rate">' + r.rate + '%</span></button>';
      li.querySelector('button').addEventListener('click', function () { pick(r); });
      list.appendChild(li);
    });
    if (!term && !showAll && hits.length > shown) {
      var more = document.createElement('li');
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'showall';
      b.textContent = fmt(t.show_all || 'Show all {n}', { n: hits.length });
      b.addEventListener('click', function () { showAll = true; drawList(); });
      more.appendChild(b); list.appendChild(more);
    }
    status.textContent = term
      ? fmt(t.matches || '{n} matching lines', { n: hits.length })
      : fmt(t.count, { n: ROWS.length });
    status.setAttribute('data-state', term ? 'ok' : '');
  }

  function pick(r) {
    selected = r;
    rateBox.hidden = false;
    document.getElementById('cc-r-code').textContent = r.code;
    document.getElementById('cc-r-desc').textContent = label(r);
    document.getElementById('cc-r-rate').textContent = r.rate + '%';
    document.getElementById('cc-r-eff').textContent = r.eff;
    document.getElementById('cc-r-seen').textContent = '2026-12-12';
    document.getElementById('cc-r-links').innerHTML =
      '<a class="textlink" href="' + tariffUrl(r) + '" rel="noopener">' +
      (LANG === 'ar' ? 'خدمة التعريفة على customs.gov.eg' : 'The tariff service on customs.gov.eg') + ' ↗</a> · ' +
      '<a class="textlink" href="' + gazetteUrl(r) + '" rel="noopener">' +
      (LANG === 'ar' ? 'الجريدة الرسمية، صفحة ' + r.page : 'Official gazette, page ' + r.page) + ' ↗</a>' +
      '<br><span class="mono" style="font-size:11.5px;color:var(--muted)">' + (r.year === 2022
        ? (LANG === 'ar' ? 'جريدة ٢٠٢٢ — راجع التعريفة السارية' : '2022 gazette — check the current tariff')
        : (LANG === 'ar' ? 'جريدة ٢٠٢٣' : '2023 gazette')) + '</span>';
    actions.hidden = false;
    status.textContent = fmt(t.picked, { code: r.code });
    status.setAttribute('data-state', 'ok');
    search.value = r.code;
    drawList();
    paintValue();
  }

  function paintValue() {
    var a = num(inv), b = num(frt), c = num(ins);
    if (!a && !b && !c) { valueBox.hidden = true; return; }
    valueBox.hidden = false;
    document.getElementById('cc-v-inv').textContent = money(a);
    document.getElementById('cc-v-frt').textContent = money(b);
    document.getElementById('cc-v-ins').textContent = money(c);
    document.getElementById('cc-v-cif').textContent = money(a + b + c);
    document.getElementById('cc-formula').textContent = a ? fmt(t.cif, { v: money(a + b + c) }) : t.partial;
  }

  function paintMissing() {
    var open = 0;
    Array.prototype.forEach.call(missing.querySelectorAll('input'), function (b) { if (!b.checked) open++; });
    mcount.textContent = open ? fmt(t.missing, { n: open }) : t.allset;
  }

  function sheetTotalNow() {
    var total = sheet.reduce(function (a, r) { return a + (Number(r.cif) || 0); }, 0);
    sheetTotal.textContent = money(total);
    sheetCount.textContent = String(sheet.length);
  }
  function sheetRows() {
    sheetList.innerHTML = '';
    sheetBox.hidden = !sheet.length;
    sheet.forEach(function (row, i) {
      var li = document.createElement('li');
      li.innerHTML = '<div class="sline"><span class="mono">' + esc(row.code) + '</span>' +
        '<span class="srate">' + row.rate + '%</span>' +
        '<input class="sval" type="number" inputmode="decimal" min="0" step="0.01" value="' + Number(row.cif || 0).toFixed(2) +
        '" aria-label="' + esc(L('s_cif', 'Customs value')) + '"></div>' +
        '<div class="sdesc">' + esc(LANG === 'ar' ? row.ar : row.en) + '</div>';
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'btn ghost small'; b.textContent = L('remove', 'Remove');
      b.addEventListener('click', function () {
        sheet = JSON.parse(localStorage.getItem(SHEET) || '[]'); sheet.splice(i, 1); saveSheet(); sheetRows();
        status.textContent = L('removed', 'Line removed.'); status.setAttribute('data-state', '');
      });
      li.appendChild(b);
      sheetList.appendChild(li);
      var field = li.querySelector('input.sval');
      if (field) field.addEventListener('input', function () {
        var v = Number(field.value);
        sheet[i].cif = isFinite(v) && v > 0 ? v : 0;
        saveSheet(); sheetTotalNow();
      });
    });
    sheetTotalNow();
  }
  function sheetCsv() {
    var rows = [['code', 'description', 'published_rate_percent', 'customs_value_egp', 'gazette_year', 'gazette_page', 'effective_from']];
    sheet.forEach(function (row) {
      rows.push([row.code, row.en, String(row.rate), row.cif.toFixed(2), String(row.year), String(row.page), row.eff]);
    });
    var total = sheet.reduce(function (a, r) { return a + r.cif; }, 0);
    rows.push(['', 'TOTAL customs value (duty not calculated)', '', total.toFixed(2), '', '', '']);
    return rows.map(function (r) {
      return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(',');
    }).join('\r\n') + '\r\n';
  }
  function worksheet() {
    var a = num(inv), b = num(frt), c = num(ins);
    var lines = ['Atlas Workbench · Customs Compass worksheet · ' + new Date().toISOString().slice(0, 10), ''];
    if (selected) {
      lines.push('Commodity code: ' + selected.code + ' — ' + label(selected));
      lines.push('Published ordinary import rate: ' + selected.rate + '%');
      lines.push('Gazette: ' + selected.year + ', page ' + selected.page + ', effective ' + selected.eff);
      lines.push('Rate read on: 2026-12-12');
      lines.push('Tariff record: ' + tariffUrl(selected));
      lines.push('Gazette page: ' + gazetteUrl(selected));
    } else {
      lines.push('Commodity code: not selected');
    }
    lines.push('');
    lines.push('Invoice: ' + money(a) + ' EGP');
    lines.push('Freight: ' + money(b) + ' EGP');
    lines.push('Insurance: ' + money(c) + ' EGP');
    lines.push('Customs value (invoice + freight + insurance): ' + money(a + b + c) + ' EGP');
    lines.push('');
    lines.push('The duty amount is not calculated here. It depends on the declaration and the assessment.');
    lines.push('This is not a classification opinion and not affiliated with any authority.');
    lines.push('');
    lines.push('Still needed for a declaration:');
    Array.prototype.forEach.call(missing.querySelectorAll('input'), function (box) {
      lines.push((box.checked ? '  [x] ' : '  [ ] ') + box.parentNode.textContent.trim());
    });
    return lines.join('\n');
  }

  if (addBtn) addBtn.addEventListener('click', function () {
    if (sheetBox) sheetBox.open = true;
    if (!selected) { status.textContent = L('pick', 'Choose a code to read its published rate.'); status.setAttribute('data-state', 'error'); return; }
    var cif = num(inv) + num(frt) + num(ins);
    sheet = (function () { try { var v = JSON.parse(localStorage.getItem(SHEET) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } })();
    sheet.push({ code: selected.code, en: selected.en, ar: selected.ar, rate: selected.rate,
                 year: selected.year, page: selected.page, eff: selected.eff, cif: cif });
    saveSheet(); sheetRows();
    status.textContent = L('added', 'Line added to the worksheet.'); status.setAttribute('data-state', 'ok');
  });
  if (csvBtn) csvBtn.addEventListener('click', function () {
    var blob = new Blob(['\ufeff' + sheetCsv()], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = L('csvname', 'atlas-tariff-worksheet.csv');
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    status.textContent = L('csvdone', 'Worksheet downloaded as CSV.'); status.setAttribute('data-state', 'ok');
  });
  if (clearBtn) clearBtn.addEventListener('click', function () {
    sheet = []; saveSheet(); sheetRows();
    status.textContent = L('removed', 'Worksheet cleared.'); status.setAttribute('data-state', '');
  });
  search.addEventListener('input', drawList);
  [inv, frt, ins].forEach(function (el) { el.addEventListener('input', paintValue); });
  missing.addEventListener('change', paintMissing);
  if (download) download.addEventListener('click', function () {
    var blob = new Blob([worksheet()], { type: 'text/plain;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = t.downloadname || 'worksheet.txt';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    status.textContent = t.download; status.setAttribute('data-state', 'ok');
  });
  drawList(); paintValue(); paintMissing(); sheetRows();
})();
