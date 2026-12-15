'use strict';
(function () {
  var t = window.atlasI18n(), fmt = window.atlasFmt;
  var LANGS = document.documentElement.lang === 'ar' ? 'ar' : 'en';
  /* Rates read from the Egyptian Customs Authority tariff on 12 Dec 2026.
     Each row keeps the gazette page it came from, its effective date and a hash of the response. */
  var GAZETTE = { 2022: 'd772d67c-ffad-4b8c-b89e-fcdd188d2064', 2023: 'd74c21ef-7441-499f-9a00-928533ad0c4a' };
  var ROWS = [
    { code: '0101210000', en: 'Purebred breeding horses', ar: 'خيول أصيلة للتناسل', rate: 5, year: 2022, page: 25,
      hash: 'a59cb32c4941cbace18707926d61dfe5f988912cdc98ffad55457453664ba71b', eff: '2022-06-07' },
    { code: '0901110000', en: 'Unroasted, non-decaffeinated coffee', ar: 'بن غير محمص بالكافيين', rate: 0, year: 2022, page: 60,
      hash: 'c2a3c6bfb3e9c349f512916ee2cd09e51bf8289a4f6a9eb80424c332d27e1456', eff: '2022-06-07' },
    { code: '0901210000', en: 'Roasted, non-decaffeinated coffee', ar: 'بن محمص بالكافيين', rate: 10, year: 2022, page: 60,
      hash: '4405a354b91926b3fe6883e7a3044a001419fbe0bd80683e827ed2f4ab48c62f', eff: '2022-06-07' },
    { code: '8524912000', en: 'LCD display modules, other than open cells, for goods of heading 85.28', ar: 'وحدات عرض LCD، غير الألواح المفتوحة، لأصناف البند 85.28', rate: 20, year: 2023, page: 5,
      hash: 'a8dacfc213a331d0e932f9f766e0f94e537819f9d6acdeab47019d429d444df2', eff: '2023-02-28' },
    { code: '8524922000', en: 'OLED display modules, other than open cells, for goods of heading 85.28', ar: 'وحدات عرض OLED، غير الألواح المفتوحة، لأصناف البند 85.28', rate: 20, year: 2023, page: 5,
      hash: '741986cd256f3cff5e679e21333e7af638cbd7cacb8c502bc6a6952146fcda9c', eff: '2023-02-28' }
  ];
  function printed(code) { return code.match(/../g).join('/'); }
  function tariffUrl(row) {
    return 'https://customs.gov.eg/Services/Tarif?type=1&chapterId=' + Number(row.code.slice(0, 2)) + '&textSearch=' + printed(row.code);
  }
  function gazetteUrl(row) { return 'https://customs.gov.eg/Upload/ECAAdminace/' + GAZETTE[row.year] + '.pdf#page=' + row.page; }

  var sel = document.getElementById('cc-code');
  if (!sel) return;
  ROWS.forEach(function (r) {
    var o = document.createElement('option');
    o.value = r.code;
    o.textContent = printed(r.code) + ' — ' + (LANGS === 'ar' ? r.ar : r.en);
    sel.appendChild(o);
  });

  var inv = document.getElementById('cc-inv'), frt = document.getElementById('cc-frt'), ins = document.getElementById('cc-ins');
  var rateBox = document.getElementById('cc-rate'), valueBox = document.getElementById('cc-value');
  var status = document.getElementById('cc-status');
  var missing = document.getElementById('cc-missing'), mcount = document.getElementById('cc-missing-count');
  var money = function (n) { return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };

  function row() { return ROWS.filter(function (r) { return r.code === sel.value; })[0]; }

  function paintRate() {
    var r = row();
    if (!r) { rateBox.hidden = true; status.textContent = t.pick; status.setAttribute('data-state', ''); return; }
    rateBox.hidden = false;
    document.getElementById('cc-r-code').textContent = printed(r.code);
    document.getElementById('cc-r-desc').textContent = LANGS === 'ar' ? r.ar : r.en;
    document.getElementById('cc-r-rate').textContent = r.rate + '%';
    document.getElementById('cc-r-eff').textContent = r.eff;
    document.getElementById('cc-r-seen').textContent = '2026-12-12';
    var links = document.getElementById('cc-r-links');
    links.innerHTML = '<a class="textlink" href="' + tariffUrl(r) + '" rel="noopener">' +
      (LANGS === 'ar' ? 'سجل التعريفة على customs.gov.eg' : 'Tariff record on customs.gov.eg') + ' ↗</a> · ' +
      '<a class="textlink" href="' + gazetteUrl(r) + '" rel="noopener">' +
      (LANGS === 'ar' ? 'الجريدة الرسمية، صفحة ' + r.page : 'Official gazette, page ' + r.page) + ' ↗</a>' +
      '<br><span class="mono" style="font-size:11.5px;color:var(--muted)">sha256 ' + r.hash.slice(0, 32) + '…</span>';
    status.textContent = ''; status.setAttribute('data-state', '');
  }

  function num(el) { var v = parseFloat(String(el.value).replace(/,/g, '')); return isFinite(v) && v > 0 ? v : 0; }

  function paintValue() {
    var a = num(inv), b = num(frt), c = num(ins);
    if (!a && !b && !c) { valueBox.hidden = true; return; }
    valueBox.hidden = false;
    document.getElementById('cc-v-inv').textContent = money(a);
    document.getElementById('cc-v-frt').textContent = money(b);
    document.getElementById('cc-v-ins').textContent = money(c);
    document.getElementById('cc-v-cif').textContent = money(a + b + c);
    document.getElementById('cc-formula').textContent = a
      ? fmt(t.cif, { v: money(a + b + c) })
      : t.partial;
  }

  function paintMissing() {
    var boxes = missing.querySelectorAll('input');
    var open = 0;
    Array.prototype.forEach.call(boxes, function (b) { if (!b.checked) open++; });
    mcount.textContent = open ? fmt(t.missing, { n: open }) : t.allset;
  }

  sel.addEventListener('change', paintRate);
  [inv, frt, ins].forEach(function (el) { el.addEventListener('input', paintValue); });
  missing.addEventListener('change', paintMissing);
  paintRate(); paintValue(); paintMissing();
})();
