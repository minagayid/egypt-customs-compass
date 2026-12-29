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
  /* One key per market. A worksheet that mixed Egypt and the United States under
     one key could not say afterwards which country a row was priced against, and
     that is the first thing a broker asks. Rows saved before this change keep
     their numbers and are marked as an unknown market: the page never guesses a
     country for a row it did not record. */
  var SHEET_PREFIX = 'atlas.customs.sheet.v2.';
  var SHEET_LEGACY = 'atlas.customs.sheet.v1';
  /* The worksheet opt-in. One key, one answer: yes or nothing. */
  var SHEET_CONSENT = 'atlas.customs.sheet.consent.v1';
  /* Every market the page can price, and it has to be every one: this list is what the
     worksheet is read and saved under, so a market missing here loses its saved rows on the
     next load. It was four markets while six were live, and a Canadian or British line was
     written nowhere and read back as nothing. The manifest's own list is merged in below,
     so a market added to the data cannot be missing here. */
  var MARKETS = ['EG', 'US', 'AU', 'EU', 'GB', 'CA', 'unknown'];
  var sheetSaved = true;
  var selected = null;
  // Server answers are bound to their request, never to values typed afterwards.
  var quoteBindings = new WeakMap();
  function marketKey(j) { return SHEET_PREFIX + String(j || 'unknown'); }
  function readKey(key) {
    try { var v = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; }
  }
  function readSheet() {
    var rows = [];
    MARKETS.forEach(function (j) {
      readKey(marketKey(j)).forEach(function (r) {
        r.jurisdiction = r.jurisdiction || j;
        rows.push(r);
      });
    });
    readKey(SHEET_LEGACY).forEach(function (r) {
      /* Saved before markets were recorded. Kept, and marked unknown. */
      r.jurisdiction = 'unknown';
      r.legacy = true;
      rows.push(r);
    });
    return rows;
  }
  var sheet = readSheet();
  /* Whether the reader arrived with rows already stored. It decides which sentence the
     refusal uses: a stored row on screen is not the same state as a row just refused. */
  var sheetLoadedRows = sheet.length > 0;
  /* A refused write is a failure the page must report, so the save says whether
     it worked instead of swallowing the error. */
  /* The answer is a record, not a flag: granted with a date, or withdrawn with a date.
     A consent that never expires is not consent to a reader who ticked a box once, and a
     withdrawal has to survive the next save or the reader is silently re-opted. */
  var CONSENT_DAYS = 30;
  function consentRecord() {
    try {
      var raw = localStorage.getItem(SHEET_CONSENT);
      if (!raw) return null;
      /* An undated 'yes' predates the dated record. It is keep-prior, not an expiry
         stamp: a rule written after it must not be able to read it as expired. */
      if (raw === 'yes') return { state: 'granted', keepPrior: true };
      var rec = JSON.parse(raw);
      return rec && typeof rec === 'object' ? rec : null;
    } catch (e) { return null; }
  }
  /* A save can fail after some keys were written: the browser throws part way through
     the market loop. Before the page says a change was not saved, it reads the row's own
     market back and says what actually happened. */
  function rowPersisted(row) {
    if (!row) return false;
    var stored = readKey(marketKey(row.jurisdiction || 'unknown'));
    return stored.some(function (r) { return r && r.code === row.code && Number(r.cif) === Number(row.cif); });
  }
  function sheetConsent() {
    var rec = consentRecord();
    if (!rec || rec.state !== 'granted') return false;
    if (rec.keepPrior || !rec.at) return true;
    return (Date.now() - rec.at) < CONSENT_DAYS * 86400000;
  }
  function writeConsentRecord(state) {
    try { localStorage.setItem(SHEET_CONSENT, JSON.stringify({ state: state, at: Date.now() })); return true; }
    catch (e) { return false; }
  }
  function grantSheetConsent() { return writeConsentRecord('granted'); }
  function withdrawSheetConsent() { return writeConsentRecord('withdrawn'); }
  /* Nothing is written before the person has agreed to keep it here. The gate is in
     the save, not in the button: a control that only appears after the first write is
     not an opt-in, and a row that is already on screen is still only on screen. */
  var sheetNeedsConsent = false;
  function saveSheet() {
    if (!sheetConsent()) { sheetSaved = false; sheetNeedsConsent = true; return false; }
    sheetNeedsConsent = false;
    var byMarket = {};
    sheet.forEach(function (r) {
      var j = r.jurisdiction || 'unknown';
      (byMarket[j] = byMarket[j] || []).push(r);
    });
    try {
      MARKETS.forEach(function (j) { localStorage.setItem(marketKey(j), JSON.stringify(byMarket[j] || [])); });
      /* The legacy rows now live under the unknown market, so the old key goes,
         or a removed row would come back on the next load. */
      localStorage.removeItem(SHEET_LEGACY);
      sheetSaved = true;
      return true;
    } catch (e) {
      sheetSaved = false;
      return false;
    }
  }

  function L(k, d) { return (t[k] == null || t[k] === '') ? d : t[k]; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  /* A description is text, whatever the publisher sent. The UK schedule prints its
     own line breaks as <br> inside the wording, so a description arrived reading
     "more than 0,365 mm, and<br> <br><br><br> coated with a gold layer", with four
     literal tags in the middle of a sentence a reader is using to decide what their
     goods are. Tags are dropped, the breaks they stood for become a space, the
     entities the tariff uses are decoded, and anything left that looks like markup
     is dropped again - so a description can never inject markup into the page, and
     it is escaped wherever it is rendered as markup. The same function collapses the
     doubled spaces and stray nbsp that stripping leaves behind. */
  function tariffText(s) {
    var t = String(s == null ? '' : s);
    var stripTags = function (x) { return x.replace(/<\s*br\s*\/?\s*>/gi, ' ').replace(/<[^>]*>/g, ' '); };
    var decode = function (x) {
      return x.replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&#0*39;|&apos;/gi, "'")
        .replace(/&#x([0-9a-f]+);/gi, function (m, h) { return String.fromCharCode(parseInt(h, 16)); })
        .replace(/&#(\d+);/g, function (m, d) { return String.fromCharCode(Number(d)); });
    };
    t = stripTags(t);
    t = decode(t);
    /* A second pass: an entity that decoded into a tag is dropped like the rest. */
    t = stripTags(t);
    return t.replace(/[ \t\u00a0]+/g, ' ').replace(/ *\n */g, ' ').replace(/\s{2,}/g, ' ').trim();
  }
  function label(r) { return tariffText(LANG === 'ar' ? r.ar : r.en); }
  /* The Egyptian authority publishes its line descriptions in Arabic, and the
     store keeps them word for word. Printing them under a bare "Description"
     reads as if this page had translated them, so the label says whose words
     they are whenever the text is the publisher's Arabic. */
  function isArabic(s) { return /[\u0600-\u06FF]/.test(String(s == null ? '' : s)); }
  function descLabel(text) {
    var el = document.getElementById('cc-l-desc');
    if (!el) return;
    el.textContent = isArabic(text) ? L('r_desc_store', 'Description (as published by the Egyptian Customs Authority, in Arabic)')
                                    : L('r_desc', 'Description');
  }
  function money(n) { return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  /* One parser for every number the page reads. Junk, a negative or an amount
     past a trillion is refused with a message instead of quietly becoming zero,
     Arabic-Indic digits and thousands separators are read the way the person
     typed them, and every amount in the page is rounded the same way: half up,
     two decimals. */
  /* The API refuses an amount above 1,000,000,000 (MAX_AMOUNT in lib/customs/handler.mjs).
     The page used to allow 1e12, so it priced values the API would reject: a page that
     accepts 999,999,999,999 and then fails at the API is the worse half of that pair. */
  var MAX_AMOUNT = 1e9;
  /* Money rounds half up on the decimal that was typed, not on the binary float
     that represents it. 10.075 is 10.074999999999999289 in binary, so
     Math.round(v * 100) printed 10.07 while this page's rule, and the sentence
     above, says 10.08. Six decimals are enough to see the third one, and the
     third decimal decides. */
  function round2(v) {
    var n = Number(v);
    if (!isFinite(n)) return n;
    var m = /^([0-9]+)(?:\.([0-9]+))?$/.exec(Math.abs(n).toFixed(6));
    var cents = Number(m[1]) * 100 + Number(((m[2] || '') + '00').slice(0, 2));
    if ((m[2] || '').length > 2 && Number((m[2] || '').charAt(2)) >= 5) cents += 1;
    return (n < 0 ? -cents : cents) / 100;
  }
  /* How each language writes a number. One bundle serves eight languages, so the
     parser has to read the reader's own convention and refuse the other one rather
     than guess: 1.234,56 is one thousand two hundred and thirty-four in German and
     an ambiguous string in English, and a silently misread customs value is worse
     than a refusal. */
  var NUMBER_FORMAT = {
    'en': { group: ',', dec: '.', example: '1,234.56' },
    'hi': { group: ',', dec: '.', example: '1,234.56' },
    'zh-hans': { group: ',', dec: '.', example: '1,234.56' },
    'de': { group: '.', dec: ',', example: '1.234,56' },
    'es': { group: '.', dec: ',', example: '1.234,56' },
    'ru': { group: ' ', dec: ',', example: '1 234,56' },
    'fr': { group: '\u202f', dec: ',', example: '1\u202f234,56' },
    'ar': { group: ',', dec: '.', example: '1,234.56' }
  };
  function amountShape(text, shape) {
    var group = shape.group, dec = shape.dec;
    /* A French thousands separator is a narrow no-break space, and readers paste a
       plain space or a no-break space just as often: all three are the same group. */
    var groupClass = group === '.' ? '\\.' : (group === ' ' || group === '\u202f') ? '[ \\u00A0\\u202F]' : ',';
    var grouped = new RegExp('^[0-9]{1,3}(' + groupClass + '[0-9]{3})+(' + (dec === '.' ? '\\.' : dec) + '[0-9]+)?$');
    var plain = new RegExp('^[0-9]+(' + (dec === '.' ? '\\.' : dec) + '[0-9]+)?$');
    var body = null;
    if (grouped.test(text)) body = text.split(group === ' ' || group === '\u202f' ? /[ \u00A0\u202F]/ : group).join('');
    else if (plain.test(text)) body = text;
    // Correctly space-grouped whole numbers are unambiguous in every locale.
    else if (/^[0-9]{1,3}([ \u00A0\u202F][0-9]{3})+$/.test(text))
      body = text.replace(/[ \u00A0\u202F]/g, '');
    else if (dec === '.') {
      /* Preserve correctly space-grouped whole numbers and dot-decimal inputs
         accepted on this page before the locale-specific parser. */
      var spaced = /^[0-9]{1,3}([ \u00A0\u202F][0-9]{3})+(\.[0-9]+)?$/;
      if (spaced.test(text)) body = text.replace(/[ \u00A0\u202F]/g, '');
    }
    if (body == null) return null;
    var parts = body.split(dec);
    return { whole: parts[0], fraction: parts[1] || '' };
  }
  function parseAmount(raw) {
    var text = String(raw == null ? '' : raw).trim();
    if (!text) return { ok: true, value: 0, empty: true };
    text = text.replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
               .replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); })
               .replace(/\u066B/g, '.').replace(/\u066C/g, ',');
    var own = NUMBER_FORMAT[LANG] || NUMBER_FORMAT.en;
    var other = own.dec === '.' ? { group: '.', dec: ',' } : { group: ',', dec: '.' };
    var shaped = amountShape(text, own);
    if (shaped == null) {
      // Written the other way round: valid for the other convention, not this one.
      if (amountShape(text, other) != null) return { ok: false, code: 'other_locale', example: own.example };
      if (text.indexOf(',') !== -1 || text.indexOf('.') !== -1 || /[ \u00A0\u202F]/.test(text)) return { ok: false, code: 'ambiguous' };
      return { ok: false, code: 'invalid' };
    }
    // Do not round an input that could also be a grouped whole number in
    // the other convention. The existing invalid-amount message requests two decimals.
    if (shaped.fraction.length > 2 && amountShape(text, other) != null)
      return { ok: false, code: 'too_many_decimals' };
    var whole = Number(shaped.whole), fraction = shaped.fraction;
    if (whole > MAX_AMOUNT || (whole === MAX_AMOUNT && /[1-9]/.test(fraction))) return { ok: false, code: 'too_large' };
    var cents = whole * 100 + Number((fraction + '00').slice(0, 2));
    if (fraction.length > 2 && fraction.charAt(2) >= '5') cents += 1;
    return { ok: true, value: cents / 100 };
  }

  function num(el) {
    var p = parseAmount(el ? el.value : '');
    if (el) el.setAttribute('aria-invalid', p.ok ? 'false' : 'true');
    if (!p.ok) setStatus(p.code === 'too_large'
      ? L('too_large', 'That amount is larger than this page will price: the limit is 1,000,000,000.')
      : p.code === 'other_locale'
        ? fmt(L('other_format', 'That amount is written in another country\u2019s number format. On this page write it like {example}.'), { example: p.example })
        : L('bad_number', 'That is not a number I can use: enter an amount in digits, up to two decimals, not negative.'), 'error');
    return p.ok ? p.value : 0;
  }
  function tariffUrl(r) {
    var chapter = Number(r.code.slice(0, 2));
    return 'https://customs.gov.eg/Services/Tarif?type=1&chapterId=' + chapter + '&textSearch=' + encodeURIComponent(r.code);
  }
  /* The gazette link is only ever built from a year and a page that the source
     actually printed. The description index carries neither, so the link is
     empty there and nothing is rendered, instead of an "undefined.pdf" that
     looks like a citation and is not one. */
  function gazetteUrl(r) {
    var file = r && GAZETTE[r.year];
    if (!file || !r.page) return '';
    return 'https://customs.gov.eg/Upload/ECAAdminace/' + file + '.pdf#page=' + r.page;
  }

  /* Search aids, not classification advice. Fold Arabic letter variants and
     Arabic-Indic digits so typing looks like typing, and map the everyday words
     people actually use onto the words these recorded lines are written in
     ("قهوة" finds the coffee lines, "0901" finds heading 09.01). */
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
    if (!legacySample) return;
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
      b.textContent = fmt(L('show_all', ''), { n: counted(hits.length, 'line_one', 'lines_many', 'line', 'lines') });
      b.addEventListener('click', function () { showAll = true; drawList(); });
      more.appendChild(b); list.appendChild(more);
    }
    status.textContent = term
      ? fmt(L('matches', ''), { n: counted(hits.length, 'matches') })
      : fmt(L('count', ''), { n: counted(ROWS.length, 'lines') });
    status.setAttribute('data-state', term ? 'ok' : '');
  }

  function pick(r) {
    cancelPendingAdd();
    selected = r;
    rateBox.hidden = false;
    document.getElementById('cc-r-code').textContent = r.code;
    document.getElementById('cc-r-desc').textContent = label(r);
    descLabel(label(r));
    document.getElementById('cc-r-rate').textContent = r.rate + '%';
    document.getElementById('cc-r-eff').textContent = r.eff;
    document.getElementById('cc-r-seen').textContent = '2026-12-12';
    document.getElementById('cc-r-links').innerHTML =
      '<a class="textlink" href="' + tariffUrl(r) + '" rel="noopener">' +
      (LANG === 'ar' ? 'خدمة التعريفة على customs.gov.eg' : 'The tariff service on customs.gov.eg') + ' ↗</a>' +
      (gazetteUrl(r)
        ? ' · <a class="textlink" href="' + gazetteUrl(r) + '" rel="noopener">' +
          (LANG === 'ar' ? 'الجريدة الرسمية، صفحة ' + r.page : 'Official gazette, page ' + r.page) + ' ↗</a>' +
          '<br><span class="mono" style="font-size:11.5px;color:var(--muted)">' + (r.year === 2022
            ? (LANG === 'ar' ? 'جريدة 2022 — راجع التعريفة السارية' : '2022 gazette — check the current tariff')
            : (LANG === 'ar' ? 'جريدة 2023' : '2023 gazette')) + '</span>'
        : '');
    actions.hidden = false;
    status.textContent = fmt(t.picked, { code: r.code });
    status.setAttribute('data-state', 'ok');
    search.value = r.code;
    drawList();
    paintValue();
  }

  /* ---- the money, in the currency the invoice is written in -------------
     Mina's ask at 17:52: the rate is read at the moment the order is worked
     out, not typed in once and left to go stale. /api/customs/fx reads a
     key-free source and caches it for an hour at the edge, and the line under
     the inputs prints the rate, the date the publisher gives it, the publisher
     and the time we read it, so the figure can be checked rather than trusted.
     When no rate comes back nothing is converted and the page says so: a
     foreign amount with an invented rate is worse than no answer. */
  var curEl = document.getElementById('cc-cur');
  var fxLine = document.getElementById('cc-fx');
  var FX_CODES = ['EGP', 'USD', 'EUR', 'GBP', 'AUD', 'CAD', 'CNY', 'AED', 'SAR'];
  var fx = { base: 'EGP', rate: null, as_of: '', source: null, read_at: '', state: 'idle' };

  function fxStamp() {
    var d = new Date();
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  function fxRateText() {
    var n = Number(fx.rate);
    if (!(n > 0)) return '';
    return String(Number(n.toFixed(4)));
  }
  function fxPaint() {
    if (!fxLine) return;
    if (fx.base === 'EGP') { fxLine.hidden = true; fxLine.innerHTML = ''; return; }
    fxLine.hidden = false;
    if (fx.state === 'reading') { fxLine.textContent = L('fx_reading', 'Reading the rate\u2026'); return; }
    if (fx.state === 'error' || !(fx.rate > 0)) {
      fxLine.textContent = L('fx_fail', 'The live rate could not be read, so the value was not converted. Try again, or enter the value in EGP.');
      fxLine.setAttribute('data-state', 'warn');
      return;
    }
    fxLine.setAttribute('data-state', 'ok');
    /* Three lines, not one run of bdi fragments: in an Arabic paragraph a row of
       Latin runs separated by " · " reorders around the Arabic and the
       publisher's name ends up on both sides of the rate. Each line is its own
       block, and the Latin ones are marked dir="ltr" so the rate and the
       publisher read in the order they were written. */
    var rows = [
      '<span dir="ltr" style="display:block;font-weight:600">1 ' + esc(fx.base) + ' = ' + esc(fxRateText()) + ' EGP</span>',
    ];
    if (fx.source && fx.source.name) {
      rows.push('<span dir="ltr" style="display:block">' + esc(fx.source.name) +
        (fx.as_of ? ' \u00b7 <span style="white-space:nowrap">' + esc(fx.as_of) + '</span>' : '') + '</span>');
    } else if (fx.as_of) {
      rows.push('<span dir="ltr" style="display:block">' + esc(fx.as_of) + '</span>');
    }
    rows.push('<span style="display:block">' + (fx.read_at ? esc(fmt(L('fx_read', 'read {time}'), { time: fx.read_at })) + ' \u00b7 ' : '') +
      esc(L('fx_caveat', 'A reference rate. A declaration uses the rate the authority sets on the day you declare, so the declared value can differ.')) + '</span>');
    fxLine.innerHTML = rows.join('');
  }
  function fxLoad(base, then) {
    fx.base = base;
    /* A currency change is a new read: the one in flight is aborted, and an
       answer for another base or another market is refused on arrival. The card
       was bound to the old currency, so the buttons shut the moment it changes. */
    if (fxCtl) { try { fxCtl.abort(); } catch (e) {} fxCtl = null; }
    if (base === 'EGP') {
      fx.rate = null; fx.as_of = ''; fx.source = null; fx.read_at = ''; fx.state = 'idle';
      fxPaint(); paintValue();
      if (cardSrc && selected) bindCard(cardSrc.row, cardSrc.store); else syncActions();
      if (then) then(); return;
    }
    fx.state = 'reading'; fx.rate = null; fxPaint(); paintValue(); syncActions();
    var gen = marketGen;
    var asked = base;
    fxCtl = typeof AbortController === 'function' ? new AbortController() : null;
    fetch('/api/customs/fx?base=' + encodeURIComponent(base) + '&quote=EGP', {
      credentials: 'omit',
      signal: fxCtl ? fxCtl.signal : undefined
    })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (gen !== marketGen || asked !== fx.base) return;
        if (j && j.ok && Number(j.rate) > 0) {
          fx.rate = Number(j.rate);
          fx.as_of = j.as_of || '';
          fx.source = j.source || null;
          fx.read_at = fxStamp();
          fx.state = 'ready';
        } else {
          fx.state = 'error';
        }
        fxPaint(); paintValue();
        /* A new rate is a new binding for the card on screen; if no rate came
           back the card stays unbound and the buttons stay shut. */
        if (cardSrc && selected) bindCard(cardSrc.row, cardSrc.store); else syncActions();
        if (then) then();
      })
      .catch(function (err) {
        if (err && err.name === 'AbortError') return;
        if (gen !== marketGen || asked !== fx.base) return;
        fx.state = 'error'; fxPaint(); paintValue(); syncActions(); if (then) then();
      });
  }
  /* The customs value is EGP because every published rate is a percentage of
     it. A foreign amount becomes EGP here, and stays null when there is no rate
     to convert it with. */
  function toEgp(v) {
    if (fx.base === 'EGP') return v;
    if (!(fx.rate > 0)) return null;
    /* The page states one rounding rule, half up on the decimal that was typed,
       and round2 is it: Math.round(v * 100) rounds the binary float, so a value
       that lands on a half piastre can print a piastre less than the rule says. */
    return round2(v * fx.rate);
  }
  var valueInputWarning = '';
  function paintValue() {
    var fields = [inv, frt, ins], ids = ['cc-inv', 'cc-frt', 'cc-ins'];
    var invalid = [];
    var parsed = fields.map(function (el, i) {
      var p = parseAmount(el ? el.value : '');
      if (el) el.setAttribute('aria-invalid', p.ok ? 'false' : 'true');
      if (!p.ok) invalid.push(ids[i]);
      return p;
    });
    if (invalid.length) {
      valueInputWarning = badAmountMessage(invalid);
      setStatus(valueInputWarning, 'error');
      valueBox.hidden = true;
      return;
    }
    var genericWarning = L('bad_number', 'That is not a number I can use: enter an amount in digits, up to two decimals, not negative.');
    // Clear only amount-validation errors, never a source/search/FX warning.
    if (status.getAttribute('data-state') === 'error' &&
        (status.textContent === valueInputWarning || status.textContent === genericWarning)) {
      setStatus('', '');
    }
    valueInputWarning = '';
    var a = parsed[0].value, b = parsed[1].value, c = parsed[2].value;
    if (!a && !b && !c) { valueBox.hidden = true; return; }
    valueBox.hidden = false;
    var ea = toEgp(a), eb = toEgp(b), ec = toEgp(c);
    var unit = fx.base === 'EGP' ? '' : ' ' + fx.base;
    document.getElementById('cc-v-inv').textContent = ea == null ? money(a) + unit : money(ea);
    document.getElementById('cc-v-frt').textContent = eb == null ? money(b) + unit : money(eb);
    document.getElementById('cc-v-ins').textContent = ec == null ? money(c) + unit : money(ec);
    document.getElementById('cc-v-cif').textContent = (ea == null || eb == null || ec == null) ? '\u2014' : money(ea + eb + ec);
    var formula = document.getElementById('cc-formula');
    if (ea == null || eb == null || ec == null) {
      formula.textContent = L('fx_fail', 'The live rate could not be read, so the value was not converted. Try again, or enter the value in EGP.');
    } else if (!a) {
      formula.textContent = t.partial;
    } else if (fx.base === 'EGP') {
      formula.textContent = fmt(t.cif, { v: money(ea + eb + ec) });
    } else {
      formula.textContent = fmt(L('fx_cif', 'Customs value = {v} EGP, converted at 1 {base} = {rate} EGP.'),
        { v: money(ea + eb + ec), base: fx.base, rate: fxRateText() });
    }
  }

  function paintMissing() {
    var open = 0;
    Array.prototype.forEach.call(missing.querySelectorAll('input'), function (b) { if (!b.checked) open++; });
    mcount.textContent = open ? fmt(t.missing, { n: open }) : t.allset;
  }

  // A stored monetary receipt is usable only for the value and currency it
  // actually priced. No generic scaling of duties or mixed tax bases.
  function validReceiptMoney(n) {
    return typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= Number.MAX_SAFE_INTEGER / 100;
  }
  function fxReceipt(v) {
    if (!v) return null;
    var source = v.source && typeof v.source === 'object' ? v.source.name : v.source;
    var url = v.source && typeof v.source === 'object' ? v.source.url : v.source_url;
    if (typeof v.base !== 'string' || !/^[A-Z]{3}$/.test(v.base) || v.base === 'EGP' ||
        typeof v.rate !== 'number' || !Number.isFinite(v.rate) || v.rate <= 0 ||
        typeof v.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v.as_of) ||
        typeof source !== 'string' || !source.trim() || typeof url !== 'string' || !/^https?:\/\//i.test(url)) return null;
    return {base:v.base, rate:v.rate, as_of:v.as_of, source:source, source_url:url};
  }
  function sameReceiptFx(a,b) {
    if (a == null || b == null) return a == null && b == null;
    var aa = fxReceipt(a), bb = fxReceipt(b);
    return !!aa && !!bb && ['base','rate','as_of','source','source_url'].every(function(k){return aa[k] === bb[k];});
  }
  function receiptMatches(shown, cif, currency, expectedFx) {
    if (!shown || currency !== 'EGP' || shown.currency !== currency || !validReceiptMoney(cif) || cif > MAX_AMOUNT ||
        !validReceiptMoney(shown.customs_value) || shown.customs_value > MAX_AMOUNT ||
        round2(shown.customs_value) !== round2(cif) || !Array.isArray(shown.charges) ||
        !sameReceiptFx(shown.fx, expectedFx) ||
        ![shown.total, shown.landed].every(function(n){return n == null || validReceiptMoney(n);}) ||
        !shown.charges.every(function(c){return c && [c.base,c.amount].every(function(n){return n == null || validReceiptMoney(n);});})) return false;
    var sum = shown.charges.reduce(function(n,c){return n + (c.amount == null ? 0 : c.amount);},0);
    if (!validReceiptMoney(sum) || (shown.total != null && round2(sum) !== round2(shown.total))) return false;
    if (shown.landed != null && (shown.total == null || !validReceiptMoney(cif + shown.total) ||
        round2(cif + shown.total) !== round2(shown.landed))) return false;
    return true;
  }
  function worksheetRowIssue(row) {
    if (row.needs_value || typeof row.cif !== 'number' || !Number.isFinite(row.cif) ||
        row.cif < 0 || row.cif > MAX_AMOUNT) return 'value';
    if (row.reprice_required || (row.shown && (row.receipt_version !== 1 || !receiptMatches(row.shown, row.cif, row.currency, row.fx)))) return 'price';
    return '';
  }
  function worksheetBlocked() {
    return sheet.some(function (row) { return !!worksheetRowIssue(row); });
  }
  function editWorksheetRow(row, raw) {
    var p = parseAmount(raw);
    var valid = p.ok && !p.empty;
    // An invalid edit is persisted as unresolved, not silently reverted to a
    // previous exported value. A new handwritten EGP value is not an FX receipt.
    if (!valid || worksheetRowIssue(row) || row.cif !== p.value) {
      if (row.shown || row.reprice_required) row.reprice_required = true;
      row.shown = null;
      row.receipt_version = null;
      row.fx = null;
    }
    row.needs_value = !valid;
    if (valid) row.cif = p.value;
    return valid;
  }
  function sheetIssueCopy(issue) {
    var copies = {
      en: ['Enter a valid non-empty value; export is paused.', 'The old estimate is invalid. Reprice this same line from the invoice, freight and insurance, then Add to replace it, or remove the row.'],
      ar: ['أدخل قيمة صحيحة غير فارغة؛ التصدير متوقف.', 'التقدير القديم غير صالح. أعد تسعير نفس البند من الفاتورة والشحن والتأمين ثم اضغط إضافة لاستبداله، أو احذف الصف.'],
      de: ['Gültigen, nicht leeren Betrag eingeben; Export pausiert.', 'Alte Schätzung ungültig. Rechnungswert, Fracht und Versicherung für dieselbe Position neu berechnen, dann hinzufügen oder Zeile entfernen.'],
      es: ['Introduzca un valor válido y no vacío; exportación en pausa.', 'Estimación anterior inválida. Recalcule la misma partida con factura, flete y seguro, añádala para sustituirla o elimine la fila.'],
      fr: ['Saisissez un montant valide non vide ; export suspendu.', 'Ancienne estimation invalide. Recalculez la même ligne avec facture, fret et assurance, puis ajoutez-la pour la remplacer ou supprimez la ligne.'],
      hi: ['मान्य गैर-रिक्त राशि दर्ज करें; निर्यात रुका है।', 'पुराना अनुमान मान्य नहीं है। उसी मद को चालान, माल ढुलाई और बीमा से फिर गणना करें, जोड़कर बदलें या पंक्ति हटाएँ।'],
      ru: ['Введите допустимую непустую сумму; экспорт остановлен.', 'Старая оценка недействительна. Пересчитайте ту же позицию по счёту, перевозке и страховке, добавьте для замены или удалите строку.'],
      'zh-hans': ['请输入有效且非空的金额；导出已暂停。', '旧估算无效。按发票、运费和保险重新计算同一税目，然后添加以替换，或删除该行。']
    };
    var locale = (document.documentElement && document.documentElement.lang) || LANG;
    var copy = copies[locale] || copies.en;
    return issue === 'value' ? copy[0] : issue === 'price' ? copy[1] : '';
  }
  function currentQuoteInput() {
    var values = [inv, frt, ins].map(function (el) { return parseAmount(el ? el.value : ''); });
    if (values.some(function (p) { return !p.ok; })) return null;
    return { invoice: values[0].value, freight: values[1].value, insurance: values[2].value, currency: fx.base };
  }
  function currentCif() {
    var v = currentQuoteInput();
    if (!v) return null;
    if (fx.base !== 'EGP' && (fx.state !== 'ready' || !fxReceipt(fx))) return null;
    var rate = fx.base === 'EGP' ? 1 : Number(fx.rate);
    if ([v.invoice,v.freight,v.insurance].some(function(n){return n*rate > MAX_AMOUNT || !Number.isFinite(n*rate);})) return null;
    var converted = [toEgp(v.invoice), toEgp(v.freight), toEgp(v.insurance)];
    if (converted.some(function (n) { return n == null || !Number.isFinite(n); })) return null;
    var total = round2(converted.reduce(function (a,b) { return a+b; }, 0));
    return total >= 0 && total <= MAX_AMOUNT ? total : null;
  }
  function quoteInputMatches(binding) {
    var cur = currentQuoteInput();
    return !!binding && !!cur && binding.gen === marketGen && binding.market === mode &&
      binding.treatment === String(chosenTreatment || '') && binding.value.currency === cur.currency &&
      ['invoice','freight','insurance'].every(function (k) { return binding.value[k] === cur[k]; });
  }
  function cardReceipt(cif) {
    var answer = answerForRow();
    if (answer && ((answer.estimate && answer.estimate.minimum_rule_unresolved) ||
        (answer.rates && answer.rates.minimum_rule_unresolved))) return {ok:false, shown:null};
    // A displayed estimate must be from the exact request and complete input
    // tuple, not just a matching CIF. Never use a pending confirmation.
    if (pendingMoney && pendingMoney.needed) return {ok:false, shown:null};
    if (!answer) {
      // If money is visible but it belongs to a different card, do not export
      // a rate-only summary pretending the visible answer was not there.
      var stale = moneyOnScreen && cardAnswer && chargesShown(cardAnswer);
      return {ok:!(stale && (stale.charges.length || stale.total != null || stale.landed != null)), shown:null};
    }
    var shown = chargesShown(answer);
    if (!shown || (!shown.charges.length && shown.total == null && shown.landed == null)) return {ok:true, shown:null};
    var expectedFx = fx.base === 'EGP' ? null : fxReceipt(fx);
    if (fx.base === 'EGP' && answer.fx != null) return {ok:false, shown:null};
    if (fx.base !== 'EGP' && (!expectedFx || !fxReceipt(answer.fx))) return {ok:false, shown:null};
    if (!quoteInputMatches(quoteBindings.get(answer)) || !receiptMatches(shown, cif, 'EGP', expectedFx)) return {ok:false, shown:null};
    return {ok:true, shown:shown};
  }
  function cardExportReady() {
    if (repriceGate || !boundCurrent()) return false;
    var cif = currentCif();
    return cif != null && cardReceipt(cif).ok;
  }
  function canReplaceWorksheetRow(row, entry) {
    return worksheetRowIssue(row) === 'price' && !row.needs_value &&
      row.jurisdiction === entry.jurisdiction && String(row.code) === String(entry.code) &&
      (row.component || 'duty') === (entry.component || 'duty') &&
      (row.regime || '') === (entry.regime || '') && row.cif === entry.cif &&
      entry.receipt_version === 1 && receiptMatches(entry.shown, entry.cif, entry.currency, entry.fx);
  }
  function rateOnlyWorksheetRow(row) {
    return !!row && !!row.jurisdiction && row.jurisdiction !== 'EG' && row.jurisdiction !== 'unknown' &&
      !row.shown && !row.reprice_required && !row.needs_value;
  }
  function rateOnlyValueLabel(total) {
    var copy = {
      en: ['Published rate only; no value or currency calculated.', 'rate-only rows excluded'],
      ar: ['المعدل المنشور فقط؛ لم تُحسب قيمة أو عملة.', 'صفوف المعدل فقط مستبعدة'],
      de: ['Nur veröffentlichter Satz; kein Wert und keine Währung berechnet.', 'Zeilen ohne Wertberechnung ausgeschlossen'],
      es: ['Solo tipo publicado; no se calculó valor ni moneda.', 'filas de solo tipo excluidas'],
      fr: ['Taux publié uniquement ; aucune valeur ni devise calculée.', 'lignes de taux seuls exclues'],
      hi: ['केवल प्रकाशित दर; कोई मूल्य या मुद्रा नहीं गणना की गई।', 'केवल दर वाली पंक्तियाँ शामिल नहीं हैं'],
      ru: ['Только опубликованная ставка; стоимость и валюта не рассчитаны.', 'строки только со ставкой исключены'],
      'zh-hans': ['仅为公布税率；未计算金额或币种。', '仅税率行未计入']
    };
    var locale = (document.documentElement && document.documentElement.lang) || LANG;
    var c = copy[locale] || copy.en;
    return c[total ? 1 : 0];
  }
  function marketSubtotal(market) {
    var rows = sheet.filter(function(r){return (r.jurisdiction || 'unknown') === market && !rateOnlyWorksheetRow(r);});
    return rows.length ? rows.reduce(function(a,r){return a + (Number(r.cif) || 0);},0) : null;
  }
  function marketSubtotalLabel(market) {
    if (worksheetBlocked()) return '—';
    var sub = marketSubtotal(market);
    return sub == null ? '—' : money(sub) + ' EGP';
  }
  /* A row with no market was priced against no schedule we can name, so it is
     not added to a total that says what the sheet is worth. It stays in the
     sheet, counted and named, and the label says it is out. */
  function knownRows() {
    return sheet.filter(function (r) { return r.jurisdiction && r.jurisdiction !== 'unknown' && !rateOnlyWorksheetRow(r); });
  }
  function sheetMarkets() {
    var seen = [];
    knownRows().forEach(function (r) {
      if (seen.indexOf(r.jurisdiction) === -1) seen.push(r.jurisdiction);
    });
    return seen;
  }
  function sheetTotalNow() {
    if (worksheetBlocked()) {
      sheetTotal.textContent = '— ' + sheetIssueCopy(sheet.some(function(r){return worksheetRowIssue(r)==='value';}) ? 'value' : 'price');
      sheetCount.textContent = String(sheet.length);
      return;
    }
    var known = knownRows();
    var markets = sheetMarkets();
    var references = sheet.filter(rateOnlyWorksheetRow).length;
    var out = sheet.length - known.length - references;
    /* Two markets are two currencies and two schedules. Adding a United States
       line's value to an Egyptian one produced a number in EGP that neither
       market had quoted, so the sum is not printed at all: each market's own
       subtotal is in its heading, and the total line says why there is no grand
       total. One market keeps a plain total, because that sum is real. */
    if (markets.length > 1) {
      sheetTotal.textContent = '\u2014 ' + fmt(L('total_not_added',
        'not added up: {list} are priced in different currencies. Each market\u2019s subtotal is above its rows.'),
        { list: markets.join(' + ') });
    } else {
      var total = known.reduce(function (a, r) { return a + (Number(r.cif) || 0); }, 0);
      sheetTotal.textContent = (known.length ? money(total) : '—') +
        (out ? ' ' + fmt(L('total_excl_unknown', '\u00b7 {n} with no market, not counted'), { n: counted(out, 'rows') }) : '');
    }
    if (references) sheetTotal.textContent += ' · ' + references + ' ' + rateOnlyValueLabel(true);
    sheetCount.textContent = String(sheet.length);
  }
  /* Each market's heading carries its own subtotal. Editing a value changed the
     total and left the subtotal at the number it had when the row was added. */
  function paintSubtotals() {
    if (!sheetList) return;
    Array.prototype.forEach.call(sheetList.querySelectorAll('.smarket'), function (head) {
      var market = head.getAttribute('data-market');
      if (!market) return;
      var span = head.querySelector('.mono');
      if (span) span.textContent = marketSubtotalLabel(market);
    });
  }
  function sheetRows() {
    sheetList.innerHTML = '';
    /* Kept open while the opt-in is unanswered, so the ask is on screen before
       the first save rather than after it. */
    sheetBox.hidden = !sheet.length && sheetConsent();
    /* The export follows the rows, not the card, and pauses when a row's
       amount or receipt becomes unresolved. */
    syncActions();
    var lastMarket = null;
    sheet.forEach(function (row, i) {
      var li = document.createElement('li');
      var market = row.jurisdiction || 'unknown';
      var head = '';
      if (market !== lastMarket) {
        lastMarket = market;
        var headLabel = market === 'unknown'
          ? L('sheet_unknown', 'Market unknown (saved before the sheet recorded markets)') + ' \u2014 ' + L('not_in_total', 'not in the total')
          : market;
        head = '<div class="smarket" data-market="' + esc(market) + '"><b>' + esc(headLabel) + '</b> <span class="mono">' + esc(marketSubtotalLabel(market)) + '</span></div>';
      }
      /* Every row says which market, which column of that schedule and which
         date it came from: two rows priced against two countries are not the
         same row. */
      var meta = [row.regime ? regimeWord(row) : '', row.read_on || ''].filter(Boolean).join(' · ');
      var referenceOnly = rateOnlyWorksheetRow(row);
      li.innerHTML = head + '<div class="sline"><span class="mono">' + esc(row.code) + '</span>' +
        '<span class="srate">' + esc(row.rateLabel != null ? row.rateLabel : row.rate + '%') + '</span>' +
        '<input class="sval" type="text" inputmode="decimal" dir="ltr" value="' + (referenceOnly || row.needs_value ? '' : Number(row.cif || 0).toFixed(2)) +
        '"' + (referenceOnly ? ' readonly' : '') + ' aria-label="' + esc(L('s_cif', 'Customs value')) + '"></div>' +
        '<div class="sdesc">' + esc(LANG === 'ar' ? row.ar : row.en) + '</div>' +
        (meta ? '<div class="sdesc mono" style="font-size:11.5px;opacity:.8">' + esc(meta) + '</div>' : '') +
        '<div class="sprice sdesc" role="status">' + esc(referenceOnly ? rateOnlyValueLabel(false) : sheetIssueCopy(worksheetRowIssue(row))) + '</div>';
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'btn ghost small'; b.textContent = L('remove', 'Remove');
      b.addEventListener('click', function () {
        sheet.splice(i, 1);
        var okRemove = saveSheet();
        sheetRows();
        if (!okRemove) {
          status.textContent = L('save_failed', 'This browser refused to save the worksheet, so this change is not saved.');
          status.setAttribute('data-state', 'error');
          return;
        }
        status.textContent = L('removed', 'Line removed.'); status.setAttribute('data-state', '');
      });
      li.appendChild(b);
      sheetList.appendChild(li);
      var field = li.querySelector('input.sval');
      if (field && row.needs_value) field.setAttribute('aria-invalid','true');
      if (field && !referenceOnly) field.addEventListener('input', function () {
        var valid = editWorksheetRow(row, field.value);
        field.setAttribute('aria-invalid', valid ? 'false' : 'true');
        var issue = worksheetRowIssue(row);
        var note = li.querySelector('.sprice');
        if (note) note.textContent = sheetIssueCopy(issue);
        var okEdit = saveSheet();
        paintSubtotals();
        sheetTotalNow();
        syncActions();
        if (issue) setStatus(sheetIssueCopy(issue), 'warn');
        if (!okEdit) {
          /* The change is already in memory and on screen. No consent yet is not the
             same failure as a browser that will not store: the edit stays, unsaved,
             and the sentence names what is unsaved rather than undoing it. */
          setStatus(sheetNeedsConsent
            ? L('sheet_edit_unsaved', 'Your change is on screen but not saved yet: tick the box to allow saving this worksheet in this browser on this device. Rows saved earlier are not affected and stay until you clear the worksheet.')
            : rowPersisted(row)
              ? L('save_partial', 'This browser saved part of the worksheet and refused part of it: this row was saved, other rows may not be. Reload to see what was kept.')
              : L('save_failed', 'This browser refused to save the worksheet, so this change is not saved.'), 'error');
        }
      });
    });
    sheetTotalNow();
  }
  /* The columns are the same for every line, whatever it came from. A store line
     carries an effective date and a legal citation but no gazette page, so its
     gazette_year and gazette_page cells are empty. Empty means not known here,
     and never means the column was dropped for that row: a spreadsheet that
     reads the same file every week should not have to guess its shape. */
  /* A row saved before the sheet recorded markets can lack a field. A CSV cell
     that prints "undefined" is worse than an empty one: a spreadsheet reading it
     cannot tell a missing value from the word. */
  function csvCell(v) {
    return v == null ? '' : String(v);
  }
  // Reuse the same localized public scope notice in standalone documents.
  // The displayed page remains the source of translation for all eight locales.
  function declarationScopeNotice() {
    var note = document.getElementById('cc-declaration-scope');
    var copy = note && String(note.textContent || '').trim();
    if (copy) return copy;
    return LANG === 'ar'
      ? 'هذا الموقع العام لا يستقبل الإقرارات الجمركية ولا يقدّمها، وهو غير متصل بنظام حكومي لتقديم الإقرارات. هذا حد مقصود للأداة.'
      : 'This public site does not accept or file customs declarations and is not connected to a government declaration system. This is an intentional limit.';
  }
  function sheetCsv() {
    if (worksheetBlocked()) return null;
    /* The customs value and the duties are different numbers and sit in
       different columns: the value is what the declaration is built on, and a
       duty column that quietly summed two markets would be worse than none.
       Each row also carries the market, the column of the schedule, the
       currency, the publisher and the date the rate was read. */
    var rows = [['market', 'regime', 'component', 'code', 'description_as_published_in_source_language',
                 'published_rate_text', 'currency', 'customs_value', 'source', 'read_on', 'effective_from',
                 'charges', 'total_charges', 'landed_total', 'fx_as_of', 'fx_source', 'assumptions', 'excludes', 'citation']];
    sheet.forEach(function (row) {
      var rate = Number(row.rate) > 0 ? String(row.rate) : String(row.rateLabel == null ? row.rate : row.rateLabel);
      var sh = row.shown || null;
      var referenceOnly = rateOnlyWorksheetRow(row);
      var partialAu = row.jurisdiction === 'AU' && sh && sh.total_kind === 'partial_standard_electronic_subtotal';
      var charges = sh && sh.charges && sh.charges.length
        ? sh.charges.map(function (c) {
            return c.label + ': ' + c.rate + ' on ' + (c.base == null ? 'no stated base' : c.base.toFixed(2)) +
              (c.base == null ? '' : ' (' + (c.base_state || 'base not stated') + ')') +
              ' = ' + (c.amount == null ? 'not priced' : c.amount.toFixed(2));
          }).join(' | ')
        : '';
      // Keep the 19-column schema; an Australian conditional subtotal is
      // not a complete total and cannot populate the generic total columns.
      if (partialAu && sh.total != null) charges += (charges ? ' | ' : '') +
        (LANG === 'ar' ? 'المجموع الفرعي للرسوم المحسوبة فقط، وليس التكلفة النهائية الكاملة: ' :
          'Conditional priced-charge subtotal, not full landed cost: ') + sh.total.toFixed(2) + ' ' + sh.currency;
      rows.push([csvCell(row.jurisdiction) || 'unknown', csvCell(row.regime), csvCell(row.component) || 'duty',
                 csvCell(row.code), csvCell(tariffText(row.en)), csvCell(rate), referenceOnly ? '' : (csvCell(row.currency) || 'EGP'),
                 referenceOnly ? '' : Number(row.cif || 0).toFixed(2), csvCell(row.source), csvCell(row.read_on), csvCell(row.eff),
                 csvCell(charges),
                 sh && !partialAu && sh.total != null ? sh.total.toFixed(2) : '',
                 sh && !partialAu && sh.landed != null ? sh.landed.toFixed(2) : '',
                 csvCell(!referenceOnly && row.fx && row.fx.as_of ? row.fx.as_of : ''),
                 csvCell(!referenceOnly && row.fx && row.fx.source ? row.fx.source + (row.fx.source_url ? ' — ' + row.fx.source_url : '') : ''),
                 csvCell(sh ? sh.assumptions : ''),
                 csvCell(sh ? sh.excludes : ''),
                 csvCell(sh ? sh.citation : '')]);
    });
    /* A spreadsheet total has to say what it is a total of. One row per market
       first, then a total that names the markets it spans, so a reader who sorts
       or filters the file cannot read a two-market sum as one market's worth. */
    var known = knownRows();
    var markets = [];
    sheet.forEach(function (r) {
      var m = r.jurisdiction && r.jurisdiction !== 'unknown' ? r.jurisdiction : 'unknown';
      if (markets.indexOf(m) === -1) markets.push(m);
    });
    var priced = markets.filter(function (m) { return m !== 'unknown' && marketSubtotal(m) != null; });
    markets.filter(function(m){return m !== 'unknown';}).forEach(function (m) {
      var sub = marketSubtotal(m);
      rows.push(['', '', '', '', L('csv_subtotal', 'Subtotal') + ' \u2014 ' +
        fmt(L('csv_market_note', '{market} only'), { market: m }) + (sub == null ? ' · ' + rateOnlyValueLabel(false) : ''),
        '', sub == null ? '' : 'EGP', sub == null ? '' : sub.toFixed(2), '', '', '']);
    });
    if (markets.indexOf('unknown') !== -1) {
      var un = sheet.reduce(function (a, r) {
        return r.jurisdiction && r.jurisdiction !== 'unknown' ? a : a + (Number(r.cif) || 0);
      }, 0);
      rows.push(['', '', '', '', L('csv_nomarket', 'Rows with no market, not in any total'), '', 'EGP',
        un.toFixed(2), '', '', '']);
    }
    var total = known.reduce(function (a, r) { return a + (Number(r.cif) || 0); }, 0);
    if (priced.length > 1) {
      /* The subtotals above are each market's own sum. There is no grand total to
         put under them, because two currencies are not one number. */
      rows.push(['', '', '', '', fmt(L('csv_not_added',
        'No grand total: {list} are priced in different currencies. The subtotals above are per market.'),
        { list: priced.join(' + ') }), '', 'EGP', '', '', '', '']);
    } else {
      var totalLabel = L('csv_total', 'TOTAL customs value (duties are not summed here)') + ' \u2014 ' +
        fmt(L('csv_market_note', '{market} only'), { market: priced[0] || '\u2014' });
      rows.push(['', '', '', '', totalLabel, '', known.length ? 'EGP' : '', known.length ? total.toFixed(2) : '', '', '', '']);
    }
    var references = sheet.filter(rateOnlyWorksheetRow).length;
    if (references) rows.push(['', '', '', '', references + ' ' + rateOnlyValueLabel(true)]);
    // Like the subtotal/total notes above, this is a non-data row: no code or amount.
    rows.push(['', '', '', '', declarationScopeNotice()]);
    return rows.map(function (r) {
      // Keep subtotal/total rows aligned with the same 19-column export schema.
      while (r.length < rows[0].length) r.push('');
      return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(',');
    }).join('\r\n') + '\r\n';
  }
  /* What the card is showing, in the form both exports print. The screen's
     charges, bases and totals used to stop at the screen: the CSV carried the
     duty rate and the CIF, and the text file said the duty was not calculated
     at all, so an exported estimate was not the estimate the reader saw. */
  /* The charges the card is showing, whichever path drew it. A row used to carry only
     the answer that was waiting on the "is this the line" question, so a line priced
     by typing a code with amounts was added with no charges at all, and the text note
     printed "the duty amount is not calculated here" over a card that showed the duty,
     the levy and the VAT. */
  function answerForRow() {
    if (pendingMoney && pendingMoney.needed) return null;
    var answer = cardAnswer;
    if (moneyOnScreen && answer && answer.line && selected &&
        String(answer.jurisdiction || '').toUpperCase() === String(mode).toUpperCase() &&
        String(answer.line.code || '') === String(selected.code || '')) return answer;
    return null;
  }
  function chargesShown(answer) {
    var est = (answer && answer.estimate) || null;
    if (!est) return null;
    var partialAu = answer.jurisdiction === 'AU' && est.total_kind === 'partial_standard_electronic_subtotal';
    var comps = Array.isArray(est.components) ? est.components : [];
    var charges = comps.filter(function (c) { return c.status !== 'not_applied'; }).map(function (c) {
      return {
        component: c.component,
        label: c.label_ar || c.category_en || '',
        rate: c.rate_text != null ? c.rate_text : (c.percent != null ? c.percent + '%' : ''),
        base: c.base != null ? c.base : null,
        base_state: c.base_state || '',
        includes_duty: Boolean(c.base_includes_duty),
        amount: c.amount != null ? c.amount : null,
      };
    });
    return {
      charges: charges,
      total: est.total_charges != null ? est.total_charges : null,
      landed: !partialAu && est.landed_total != null ? est.landed_total : null,
      ...(partialAu ? { total_kind: est.total_kind } : {}),
      currency: est.currency,
      customs_value: est.customs_value != null ? est.customs_value : null,
      fx: answer.fx == null ? null : fxReceipt(answer.fx),
      assumptions: (answer.assumptions || []).join(' ') + (partialAu
        ? ' Conditional priced-charge subtotal only; documentary lodgement and applicable biosecurity charges are excluded. Not full landed cost.'
        : (charges.some(function(c){return c.amount == null;}) ? ' Subtotal includes priced charges only; unpriced charges are excluded.' : '')),
      excludes: (est.excludes || est.not_included || []).join('; '),
      citation: (answer.line && (answer.line.citation || answer.line.legal_citation)) || '',
      eff: (answer.line && answer.line.effective_from) || '',
      as_of: answer.as_of || '',
    };
  }

  function worksheet() {
    if (!cardExportReady()) return null;
    var a = num(inv), b = num(frt), c = num(ins);
    var ea = toEgp(a), eb = toEgp(b), ec = toEgp(c);
    var converted = ea != null && eb != null && ec != null;
    function noteLabel(en, ar) { return LANG === 'ar' ? ar : en; }
    var lines = [noteLabel('Atlas Workbench · Customs Compass selected-line note · ', 'Atlas Workbench · Customs Compass · مذكرة البند المحدد · ') + new Date().toISOString().slice(0, 10),
      noteLabel('This note uses the currently selected line and the amounts on this page, not saved worksheet rows. Download the worksheet CSV for saved rows.', 'تعرض هذه المذكرة البند المحدد حاليًا والمبالغ على هذه الصفحة، لا صفوف ورقة العمل المحفوظة. نزّل ملف CSV لورقة العمل للاطلاع على الصفوف المحفوظة.'),
      noteLabel('Published source text and recorded identifiers remain in their original language.', 'تبقى نصوص المصادر المنشورة والمعرّفات المسجلة بلغتها الأصلية.'), ''];
    if (selected) {
      lines.push(noteLabel('Commodity code: ', 'رمز السلعة: ') + selected.code + ' — ' + label(selected));
      lines.push(noteLabel('Published ordinary import rate: ', 'معدل الاستيراد العادي المنشور: ') + (selected.rateLabel != null ? selected.rateLabel : selected.rate + '%'));
      /* "Gazette: , page ," told a reader the fields were empty rather than
         absent, and the read date was typed in once and left behind by the next
         release. */
      if (selected.year || selected.page) {
        lines.push(noteLabel('Gazette: ', 'الجريدة الرسمية: ') + [selected.year,
          selected.page ? noteLabel('page ', 'صفحة ') + selected.page : '',
          selected.eff ? noteLabel('effective ', 'ساري من ') + selected.eff : ''].filter(Boolean).join(', '));
      }
      if (selected.read_on) lines.push(noteLabel('Rate read on: ', 'تاريخ الاطلاع على المعدل: ') + selected.read_on);
      lines.push(noteLabel('Tariff record: ', 'سجل التعريفة: ') + tariffUrl(selected));
      if (gazetteUrl(selected)) lines.push(noteLabel('Gazette page: ', 'صفحة الجريدة الرسمية: ') + gazetteUrl(selected));
    } else {
      lines.push(noteLabel('Commodity code: not selected', 'لم يُحدد رمز السلعة'));
    }
    lines.push('');
    var shown = cardReceipt(currentCif()).shown;
    var referenceOnly = typeof mode !== 'undefined' && rateOnlyWorksheetRow({jurisdiction:mode,shown:shown});
    if (referenceOnly) {
      lines.push(rateOnlyValueLabel(false));
    } else {
    if (fx.base !== 'EGP') {
      lines.push(noteLabel('Given in ', 'العملة المدخلة: ') + fx.base + ': ' + noteLabel('invoice ', 'الفاتورة ') + money(a) + noteLabel(', freight ', '، الشحن ') + money(b) + noteLabel(', insurance ', '، التأمين ') + money(c));
      lines.push(converted
        ? noteLabel('Exchange rate: 1 ', 'سعر الصرف: 1 ') + fx.base + ' = ' + String(fx.rate) + ' EGP, ' + (fx.source && fx.source.name ? fx.source.name : noteLabel('source not named', 'المصدر غير مسمى')) +
          (fx.source && fx.source.url ? ', ' + fx.source.url : '') + (fx.as_of ? ', ' + fx.as_of : '') + (fx.read_at ? noteLabel(', read ', '، تاريخ الاطلاع ') + fx.read_at : '') +
          noteLabel('. A reference rate: a declaration uses the rate the authority sets on the day you declare.', '. سعر مرجعي؛ يستخدم الإقرار السعر الذي تحدده الجهة المختصة في تاريخ تقديمه.')
        : noteLabel('Exchange rate: not read, so the value was not converted.', 'لم يُقرأ سعر الصرف؛ لذلك لم تُحوّل القيمة.'));
    }
    lines.push(noteLabel('Invoice: ', 'الفاتورة: ') + (converted ? money(ea) + ' EGP' : money(a) + ' ' + fx.base));
    lines.push(noteLabel('Freight: ', 'الشحن: ') + (converted ? money(eb) + ' EGP' : money(b) + ' ' + fx.base));
    lines.push(noteLabel('Insurance: ', 'التأمين: ') + (converted ? money(ec) + ' EGP' : money(c) + ' ' + fx.base));
    lines.push(noteLabel('Customs value (invoice + freight + insurance): ', 'القيمة الجمركية (الفاتورة + الشحن + التأمين): ') +
      (converted ? money(ea + eb + ec) + ' EGP' : noteLabel('not converted', 'لم تُحوّل')));
    }
    lines.push('');
    /* The text file used to say the duty was not calculated while the screen
       above it printed the duty, the levy and the VAT. It now carries the same
       charges, on the same bases, with the same total. */
    /* The note prints the money the card is showing, not the money the store card
       happened to carry. The row stores `shown` for the CSV, but the note is built
       from the line the card settled, which never had it: the note kept saying the
       duty was not calculated under a card that showed the duty. */
    if (shown && shown.charges && shown.charges.length) {
      lines.push(noteLabel('Charges shown on the page:', 'الرسوم المعروضة على الصفحة:'));
      var shownCurrency = shown.total_kind === 'partial_standard_electronic_subtotal' ? shown.currency : 'EGP';
      shown.charges.forEach(function (c) {
        lines.push('  ' + c.label + ': ' + c.rate +
          noteLabel(' on ', ' على ') + (c.base == null ? noteLabel('a base the line does not state', 'أساس غير مذكور في البند') : money(c.base) + ' ' + shownCurrency + ' (' + (c.base_state || noteLabel('base not stated', 'الأساس غير مذكور')) + ')') +
          ' = ' + (c.amount == null ? noteLabel('not priced', 'لم يُحسب مبلغها') : money(c.amount) + ' ' + shownCurrency));
      });
      var partialAu = shown.total_kind === 'partial_standard_electronic_subtotal';
      if (shown.total != null) lines.push((partialAu
        ? (LANG === 'ar' ? 'المجموع الفرعي للرسوم المحسوبة فقط، وليس التكلفة النهائية الكاملة: ' : 'Conditional priced-charge subtotal, not full landed cost: ')
        : (shown.charges.some(function(c){return c.amount == null;}) ? noteLabel('Subtotal of priced charges; unpriced charges excluded: ', 'مجموع فرعي للرسوم المحسوبة، دون الرسوم غير المحسوبة: ') : noteLabel('Total of the charges: ', 'إجمالي الرسوم المعروضة: '))) + money(shown.total) + ' ' + (shown.currency || 'EGP'));
      if (!partialAu && shown.landed != null) lines.push(noteLabel('Customs value plus the charges: ', 'القيمة الجمركية مضافًا إليها الرسوم: ') + money(shown.landed) + ' ' + (shown.currency || 'EGP'));
      if (shown.as_of) lines.push(noteLabel('Rates as of: ', 'تاريخ المعدلات: ') + shown.as_of);
      if (shown.citation) lines.push(noteLabel('Legal provenance: ', 'المصدر القانوني: ') + shown.citation);
      if (shown.eff) lines.push(noteLabel('Effective from: ', 'ساري من: ') + shown.eff);
      if (shown.excludes) lines.push(noteLabel('Not included: ', 'غير مشمول: ') + shown.excludes);
      if (shown.assumptions) lines.push(noteLabel('Assumptions: ', 'الافتراضات: ') + shown.assumptions);
    } else {
      lines.push(noteLabel('The duty amount is not calculated here. It depends on the declaration and the assessment.', 'لم يُحسب مبلغ الرسوم هنا؛ فهو يعتمد على الإقرار والتقييم.'));
    }
    lines.push(noteLabel('This is not a classification opinion and not affiliated with any authority.', 'هذه المذكرة ليست رأيًا في التصنيف ولا تتبع أي جهة رسمية.'));
    lines.push(declarationScopeNotice());
    lines.push('');
    lines.push(noteLabel('Still needed for a declaration:', 'معلومات لا تزال مطلوبة للإقرار:'));
    Array.prototype.forEach.call(missing.querySelectorAll('input'), function (box) {
      lines.push((box.checked ? '  [x] ' : '  [ ] ') + box.parentNode.textContent.trim());
    });
    return lines.join('\n');
  }

  /* A line already in the worksheet, whatever value it carries. Keyed on the
     market, the code and the component and never on the amount: a returning user
     adding the same line at a different value is exactly the duplicate that got
     through, because the stored row was at 10.08 and the new one came in at 0.00.
     `rows` is the list read back from storage at the moment of adding. */
  function duplicateOf(rows, market, code, component) {
    var wantMarket = market || 'unknown';
    var wantCode = String(code == null ? '' : code);
    var wantComponent = component || 'duty';
    var list = rows || [];
    for (var i = 0; i < list.length; i += 1) {
      var r = list[i];
      if ((r.jurisdiction || 'unknown') === wantMarket && String(r.code) === wantCode &&
          (r.component || 'duty') === wantComponent) return r;
    }
    return null;
  }
  /* A press that starts on Add must finish as a press on Add. While the price is
     arriving the card repaints and the page shifts under the pointer, so the release
     can land on another element and the browser composes no click at all - the press
     is then lost with nothing said. The press is remembered and, if no click arrives,
     honoured on release. Safe to do only because Add no longer carries the disabled
     attribute: a click on a disabled button would be discarded too. */
  var addPressedAt = 0, addClickSeen = false;
  if (addBtn) addBtn.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    addPressedAt = Date.now(); addClickSeen = false;
  });
  if (addBtn) addBtn.addEventListener('click', function () { addClickSeen = true; });
  window.addEventListener('pointerup', function () {
    if (!addPressedAt) return;
    var started = addPressedAt; addPressedAt = 0;
    if (Date.now() - started > 2000) return;
    setTimeout(function () {
      if (!addClickSeen && addBtn) addBtn.click();
    }, 0);
  }, true);
  window.addEventListener('pointercancel', function () { addPressedAt = 0; });
  var consentBox = document.getElementById('cc-sheet-consent'), priorNote = document.getElementById('cc-consent-note');
  function paintConsent() {
    if (!consentBox) return;
    consentBox.checked = sheetConsent();
    /* An undated 'yes' behaves differently from a dated grant and the reader is told so
       as a fact, in the same panel as the other states. */
    var rec = consentRecord();
    var prior = !!(rec && rec.state === 'granted' && rec.keepPrior);
    if (priorNote) {
      priorNote.hidden = !prior;
      priorNote.textContent = prior ? L('sheet_keep_prior', 'Your permission to save came from before the thirty-day rule, so it does not expire. Rows stay until you clear the worksheet.') : '';
    }
  }
  if (consentBox) consentBox.addEventListener('change', function () {
    if (consentBox.checked) {
      if (grantSheetConsent()) {
        sheetNeedsConsent = false;
        /* A row refused a moment ago is on screen and in memory, and the duplicate
           check would not write it again: the answer is given now, so the rows the
           reader can already see are written now rather than lost on reload. */
        var wrote = !sheet.length || saveSheet();
        if (!wrote) {
          setStatus(L('save_failed', 'This browser refused to save the worksheet, so this change is not saved.'), 'error');
        } else {
          setStatus(L('sheet_consent_ok', 'Saving is allowed for thirty days. Unticking stops future saves. Rows already saved stay until you clear the worksheet.'), 'ok');
        }
        sheetRows();
      } else {
        consentBox.checked = false;
        setStatus(L('save_failed', 'This browser refused to save the worksheet, so this change is not saved.'), 'error');
      }
    } else {
      /* Unticking is an answer too: consent is withdrawn, with the date it was withdrawn.
         The rows stay, because withdrawing consent to keep something is not an instruction
         to destroy it, and the next save asks again rather than quietly proceeding. */
      if (withdrawSheetConsent()) {
        sheetNeedsConsent = true;
        setStatus(L('sheet_withdrawn', 'Saving is off for this worksheet now. Rows saved earlier are still here and stay until you clear the worksheet. This change is not saved yet.'), 'warn');
      }
    }
    sheetBox.hidden = !sheet.length && sheetConsent();
    syncActions();
  });
  paintConsent();
  if (addBtn) addBtn.addEventListener('click', function () {
    if (sheetBox) sheetBox.open = true;
    if (!selected) { status.textContent = L('pick', 'Choose a code to read its published rate.'); status.setAttribute('data-state', 'error'); return; }
    /* The card on screen is the only thing a row may be added from. If it was
       read for another market or another currency, or a newer card replaced it,
       nothing is stored: the number would belong to a page that is no longer
       showing. */
    if (repriceGate && boundCurrent()) {
      /* Same line, same market, only a new amount being priced: this is the click
         the page is about to be ready for, so it is queued, not refused. */
      queuePendingAdd();
      status.textContent = L('add_after_reprice', 'Pricing this line with the new amounts, then adding it to the worksheet.');
      status.setAttribute('data-state', 'load');
      syncActions();
      return;
    }
    if (repriceGate || !boundCurrent()) {
      status.textContent = L('stale_card', 'This card was read for a different market or currency, so nothing is taken from it. Pick the line again.');
      status.setAttribute('data-state', 'warn');
      syncActions();
      return;
    }
    /* A conditional candidate is not a line the worksheet may take: its rate
       applies only to goods its own description names, and the page holds no
       evidence of that. The guard is on the record, not on the sentence, so a
       stale card or a redrawn button cannot get around it. A code the reader
       types themselves is their choice and is not blocked here. */
    if (specialUse && specialUse.code && String(selected.code) === String(specialUse.code)) {
      status.textContent = L('su_no_add', 'This line is a conditional candidate: its rate applies only to goods its description names, and this page has no evidence of that. It is not added to the worksheet. Take it to a customs broker.');
      status.setAttribute('data-state', 'warn');
      return;
    }
    /* The line's own amounts are checked before anything is stored. Adding a row
       from a negative invoice used to store the freight and insurance as if the
       invoice were zero, and report success. */
    var badField = ['cc-inv', 'cc-frt', 'cc-ins'].filter(function (id) {
      var el = document.getElementById(id);
      return el && !parseAmount(el.value).ok;
    });
    if (badField.length) {
      badField.forEach(function (id) {
        var el = document.getElementById(id);
        if (el) el.setAttribute('aria-invalid', 'true');
      });
      status.textContent = L('bad_number', 'That is not a number I can use: enter an amount in digits, up to two decimals, not negative.');
      status.setAttribute('data-state', 'error');
      return;
    }
    var cif = currentCif();
    if (cif == null) {
      status.textContent = L('fx_fail', 'The live rate could not be read, so the value was not converted. Try again, or enter the value in EGP.');
      status.setAttribute('data-state', 'error');
      return;
    }
    var receipt = cardReceipt(cif);
    if (!receipt.ok) {
      /* The price for this exact value is not on the card yet. Refusing here is what
         made the reader's first press do nothing while an answer was arriving; the
         press is remembered and runs when the answer lands, and only a card that does
         not belong to this line is refused outright. */
      if (boundCurrent() && askStatus && askStatus.getAttribute('data-state') === 'reading') {
        queuePendingAdd();
        status.textContent = L('add_after_reprice', 'Pricing this line with the new amounts, then adding it to the worksheet.');
        status.setAttribute('data-state', 'load');
        syncActions();
        return;
      }
      setStatus(sheetIssueCopy('price'), 'warn'); syncActions(); return;
    }
    if (sheetSaved) sheet = readSheet();
    var market = mode || 'EG';
    /* A line already in the worksheet is not added again, whatever value the new
       one carries. Keying this on the value too let a returning user add a second
       row for the same line at a different amount, which is exactly the silent
       duplicate the audit found: the stored row was at 10.08 and the new one came
       in at 0.00, so the comparison missed it and the page said it had added the
       line. The comparison runs on the list read back from storage at this
       moment, not on whatever was on screen before. */
    var same = duplicateOf(sheet, market, selected.code, selected.component);
    var store = storeFor(market);
    var entry = { jurisdiction: market,
                 regime: selected.regime || '',
                 component: selected.component || 'duty',
                 currency: 'EGP',
                 source: store && store.release ? store.release.attribution : '',
                 read_on: store && store.release ? store.release.as_of_date : '',
                 code: selected.code, en: selected.en, ar: selected.ar, rate: selected.rate,
                 rateLabel: selected.rateLabel, year: selected.year, page: selected.page,
                 eff: selected.eff, cif: cif,
                 shown: receipt.shown, receipt_version: receipt.shown ? 1 : null,
                 fx: receipt.shown ? receipt.shown.fx : (fx.base === 'EGP' ? null : fxReceipt(fx)) };
    if (same) {
      if (!canReplaceWorksheetRow(same, entry)) {
        setStatus(worksheetRowIssue(same) ? sheetIssueCopy(worksheetRowIssue(same)) :
          fmt(L('dup_line', 'That line is already in the worksheet at {v} EGP, so it was not added again. Change that row’s value, or remove it first.'), { v: money(same.cif) }), 'warn');
        return;
      }
      sheet[sheet.indexOf(same)] = entry;
    } else sheet.push(entry);
    var saved = saveSheet();
    sheetRows();
    if (!saved) {
      /* A refused write is a failure, and the page says so instead of claiming
         the line was added. Two refusals, two sentences: no consent yet is not the
         same as a browser that will not store anything. */
      status.textContent = sheetNeedsConsent
        ? (sheetLoadedRows
          ? L('sheet_consent_needed_kept', 'Rows saved earlier are still here and stay until you clear the worksheet. This change is not saved yet: tick the box to allow saving it in this browser on this device.')
          : L('sheet_consent_needed', 'The worksheet is not saved yet: tick the box to allow saving it in this browser on this device. Saving the worksheet does not send it to a server.'))
        : L('save_failed', 'This browser refused to save the worksheet, so this change is not saved.');
      status.setAttribute('data-state', 'error');
      return;
    }
    status.textContent = addAfterReprice
      ? fmt(L('added_after_reprice', 'Added at {v} EGP, the amount you last typed.'), { v: money(cif) })
      : L('added', 'Line added to the worksheet.');
    status.setAttribute('data-state', 'ok');
  });
  if (csvBtn) csvBtn.addEventListener('click', function () {
    /* The export carries each row's own market/currency. Dirty or invalid
       rows block the download independently of the selected card. */
    if (!sheet || !sheet.length) {
      status.textContent = L('csv_empty', 'There is nothing in the worksheet to export yet.');
      status.setAttribute('data-state', 'warn');
      syncActions();
      return;
    }
    var csv = sheetCsv();
    if (csv == null) { setStatus(sheetIssueCopy('price'), 'warn'); syncActions(); return; }
    var blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = L('csvname', 'atlas-tariff-worksheet.csv');
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    status.textContent = L('csvdone', 'Worksheet downloaded as CSV.'); status.setAttribute('data-state', 'ok');
  });
  if (clearBtn) clearBtn.addEventListener('click', function () {
    /* Clear every market and the pre-market key, so nothing of the worksheet is
       left in this browser on a shared machine. */
    sheet = [];
    try {
      MARKETS.forEach(function (j) { localStorage.removeItem(marketKey(j)); });
      localStorage.removeItem(SHEET_LEGACY);
      /* Clearing the whole worksheet clears the answer with it; removing one row does not. */
      localStorage.removeItem(SHEET_CONSENT);
      sheetSaved = true;
    } catch (e) { sheetSaved = false; }
    sheetRows();
    status.textContent = sheetSaved
      ? L('cleared_all', 'Worksheet cleared on this device.')
      : L('clear_failed', 'This browser would not remove the worksheet from this device: some saved rows may reappear on reload.');
    status.setAttribute('data-state', sheetSaved ? '' : 'error');
  });
  if (curEl) {
    FX_CODES.forEach(function (code) {
      var opt = document.createElement('option');
      opt.value = code; opt.textContent = code;
      curEl.appendChild(opt);
    });
    curEl.value = fx.base;
    curEl.addEventListener('change', function () { fxLoad(curEl.value); });
  }
  search.addEventListener('input', drawList);
  [inv, frt, ins].forEach(function (el) { el.addEventListener('input', paintValue); });
  missing.addEventListener('change', paintMissing);
  if (download) download.addEventListener('click', function () {
    var txt = worksheet();
    if (txt == null) { setStatus(sheetIssueCopy('price'), 'warn'); syncActions(); return; }
    var blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = t.downloadname || 'worksheet.txt';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    status.textContent = t.download; status.setAttribute('data-state', 'ok');
  });

  /* ---- other jurisdictions: the generated tariff stores ------------------
     The stores live at /data/tariffs/<jurisdiction>/ as an index plus one file
     per HS chapter, so a lookup downloads one chapter. A country with no store
     answers with that fact and no number: we do not publish an HS6 rate we may
     not redistribute. */
  var dest = document.getElementById('cc-dest');
  var attrib = document.getElementById('cc-attrib');
  var valueBlock = document.getElementById('cc-value-block');
  var manifest = { stores: [] };
  var mode = 'EG';
  /* ---- one generation per market, and a record of what the card was read from
     A slow Egypt chapter used to land after a switch to the United States and
     paint Egypt's line under the American flag, and a slow currency read did the
     same to the rate. Every market change starts a new generation; a response
     carries the generation and the market or the currency it was asked for, and
     one that no longer matches returns without painting. The requests are
     aborted as well, so the transfer stops instead of being ignored on arrival. */
  var marketGen = 0;
  var chapterCtl = null;
  var chapterLookupSeq = 0;
  var fxCtl = null;
  /* What the card on screen was painted from: market, code, currency, rate, the
     date the schedule was read, and the generation. Add and the worksheet export
     are live only while this still matches the page. */
  var bound = null;
  var repriceGate = null;
  /* An Add pressed while the page was still repricing the line for a new amount
     used to be refused, so the reader's first click looked like it did nothing and
     the second one worked. The click is remembered and run when the new answer is
     on the card. */
  var pendingAdd = null;
  // A queued intent belongs only to the settled line and quote context on which
  // Add was pressed. A new amount for this same line is allowed; a new line,
  // market, currency, component, regime or treatment is a new user decision.
  function pendingAddKey() {
    if (!selected || !boundCurrent()) return null;
    return JSON.stringify([marketGen, mode, String(selected.code),
      String(selected.component || 'duty'), String(selected.regime || ''),
      String(fx.base), String(chosenTreatment || '')]);
  }
  function queuePendingAdd() { pendingAdd = pendingAddKey(); }
  function cancelPendingAdd() { pendingAdd = null; addPressedAt = 0; addClickSeen = true; }
  function pendingAddMatches() { return !!pendingAdd && pendingAdd === pendingAddKey(); }
  /* Set for the length of the click a queued press makes, so the line can say which
     amount it added: a reader who pressed on 18000 and then typed 19000 gets the
     newer amount, and the page has to say so rather than leave them to check. */
  var addAfterReprice = false;
  var cardSrc = null;
  function abortInto() {
    if (chapterCtl) { try { chapterCtl.abort(); } catch (e) {} chapterCtl = null; }
    if (fxCtl) { try { fxCtl.abort(); } catch (e) {} fxCtl = null; }
  }
  function bumpMarket() {
    cancelPendingAdd();
    marketGen += 1;
    abortInto();
    /* A rate belongs to the country it was read for. When the reader changes country mid-answer
       the answer on screen is already stale, and leaving it there is worse than an empty box: a
       Canadian selector above a United Kingdom rate is a money error of exactly the kind this
       page exists to prevent. Empty it here, before the new request goes out, rather than relying
       on the sequence guard to refuse the old render and leave the old line visible. */
    if (typeof askClear === 'function') askClear();
    if (typeof clearLine === 'function') clearLine();
    if (typeof invalidateMoney === 'function') invalidateMoney('');
    if (typeof askSay === 'function') askSay('', '');
    return marketGen;
  }
  function bindCard(row, store) {
    bound = {
      gen: marketGen,
      market: mode,
      code: String((row && row.national_code) || ''),
      currency: fx.base,
      rate: fx.base === 'EGP' ? null : (Number(fx.rate) > 0 ? Number(fx.rate) : null),
      date: (store && store.release && store.release.as_of_date) || '',
      at: new Date().toISOString()
    };
    if (pendingAdd && !pendingAddMatches()) cancelPendingAdd();
    syncActions();
  }
  /* The one test the card's buttons use. It compares the record against the page
     as it is now, not against what was on screen when the card was painted. */
  function boundCurrent() {
    if (!bound || !selected) return false;
    if (bound.gen !== marketGen) return false;
    if (bound.market !== mode) return false;
    if (String(selected.code) !== bound.code) return false;
    /* A special-use line is never applied from this page, whether it was reached
       by a description or typed in the code box. */
    if (specialUse && specialUse.code && String(selected.code) === String(specialUse.code)) return false;
    if (String(bound.currency) !== String(fx.base)) return false;
    if (fx.base !== 'EGP') {
      if (!(Number(fx.rate) > 0)) return false;
      if (Number(fx.rate) !== Number(bound.rate)) return false;
    }
    return true;
  }
  /* One place decides whether the card's buttons are live, so the page cannot
     show an enabled Add under a card that belongs to another market. Add follows
     the card; the export follows the rows, because every row already carries the
     market, currency and rate it was added under. */
  /* This page repaints answers under the reader, and native scroll anchoring reacts to
     that repaint by scrolling the document (measured: scrollY 1769 -> 2220 across one
     press), and a scroll between a press and its release cancels the click outright.
     Anchoring is off on this page because its content changes under the reader by design. */
  try { document.documentElement.style.overflowAnchor = 'none'; } catch (e) {}
  function syncActions() {
    var ok = cardExportReady();
    if (addBtn) {
      /* aria-disabled, never the disabled attribute. A control carrying disabled
         cannot be clicked at all, so a press made while the price was still arriving
         was thrown away by the browser before any handler ran: measured at pointerdown
         disabled was already true, at pointerup it was still true, it became false
         500 ms later, and no click event was ever composed. The reader saw a dead
         button and got no explanation, and their second press worked. The press is now
         accepted and answered - queued while the price lands, or refused in words. */
      addBtn.disabled = false;
      addBtn.setAttribute('aria-disabled', ok ? 'false' : 'true');
    }
    if (download) {
      var canDownload = cardExportReady();
      download.disabled = !canDownload;
      download.setAttribute('aria-disabled', canDownload ? 'false' : 'true');
    }
    if (csvBtn) {
      var hasRows = !!(sheet && sheet.length) && !worksheetBlocked();
      csvBtn.disabled = !hasRows;
      csvBtn.setAttribute('aria-disabled', hasRows ? 'false' : 'true');
    }
  }
  /* Egypt used to be the one hand-checked sample set. Once its store exists, Egypt is a
     store like any other and only the sample mode keeps the old behaviour. */
  var legacySample = false;
  var KNOWN = [['US', 'United States', 'الولايات المتحدة'], ['GB', 'United Kingdom', 'المملكة المتحدة'],
               ['EU', 'European Union', 'الاتحاد الأوروبي'], ['CA', 'Canada', 'كندا']];

  function storeFor(code) {
    for (var i = 0; i < (manifest.stores || []).length; i += 1) {
      if (manifest.stores[i].jurisdiction === code) return manifest.stores[i];
    }
    return null;
  }
  function storeName(store) { return LANG === 'ar' ? (store.name_ar || store.name_en) : store.name_en; }
  /* A Latin run inside an Arabic sentence: a code, a rate, a date, an acronym. */
  function bdi(value) { return '<bdi dir="ltr">' + esc(value) + '</bdi>'; }
  /* Counts read as words, and agree in number: "1 line", "9 lines", "1 chapter", and in
     Arabic "154 بند" with فصول for three to ten. A grammar slip on a page about the customs
     tariff reads as carelessness even when the number is right. */
  var AR_PLURAL = { chapters: 'فصول', matches: 'بنود مطابقة' };
  var AR_SINGULAR = { chapters: 'فصل', matches: 'بند مطابق' };
  function counted(n, kind) {
    var value = Number(n) || 0;
    /* Plain text: every caller either writes it into textContent or wraps it in bdi itself,
       so markup here would surface as escaped tags on the page. */
    var digits = value.toLocaleString('en-US');
    if (LANG === 'ar') {
      if (kind === 'rows') return digits + ' ' + (value === 1 ? 'صف' : 'صفوف');
      if (kind === 'lines') return digits + ' بند';
      if (kind === 'rates') return digits + ' سعر منشور';
      if (kind === 'chapters') {
        var form = value === 1 ? 'فصل' : (value === 2 ? 'فصلين' : (value <= 10 ? 'فصول' : 'فصلاً'));
        return digits + ' ' + form;
      }
      return digits + ' ' + (value === 1 ? AR_SINGULAR.matches : AR_PLURAL.matches);
    }
    var one = { lines: 'line', chapters: 'chapter', matches: 'matching line', rates: 'published rate' }[kind] || '';
    var many = { lines: 'lines', chapters: 'chapters', matches: 'matching lines', rates: 'published rates' }[kind] || '';
    return digits + ' ' + (value === 1 ? L(kind + '_one', one) : L(kind + '_many', many));
  }

  /* Coverage comes out of the store as a machine tag ("daily-extract:2026-12-15 19:17",
     "headings:0101,0102"). A page for importers says the same thing in words; the raw tag
     stays visible in the licence line, where a reader does not have to parse it. */
  var MONTHS = {
    en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
      'September', 'October', 'November', 'December'],
    ar: ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس',
      'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر']
  };
  function coverageWords(raw, store) {
    raw = String(raw || '');
    var months = MONTHS[LANG === 'ar' ? 'ar' : 'en'];
    var m = /^daily-extract:(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})$/.exec(raw);
    if (m) {
      var date = Number(m[3]) + ' ' + months[Number(m[2]) - 1] + ' ' + m[1];
      return { words: fmt(L('extract_dated', ''), { date: bdi(date), time: bdi(m[4] + ':' + m[5]) }),
               tag: raw };
    }
    var h = /^headings:(.+)$/.exec(raw);
    /* The whole list is one left-to-right run, so a comma-separated set of numbers keeps the
       authority's order in Arabic instead of being mirrored by the bidi algorithm. */
    if (h) return { words: fmt(L('extract_headings', ''), { list: bdi(h[1].replace(/,/g, ', ')) }), tag: '' };
    var c = /^chapters:(.+)$/.exec(raw);
    if (c) return { words: fmt(L('extract_chapters', ''), { list: bdi(c[1].replace(/,/g, ', ')) }), tag: '' };
    /* A named extract is its title in words, and the raw tag would only repeat it. */
    var title = (store && store.release && store.release.title) || raw;
    return { words: fmt(L('extract_named', ''), { tag: title }), tag: '' };
  }

  var LTR_FIELDS = ['cc-r-code', 'cc-r-desc', 'cc-r-rate', 'cc-r-origin', 'cc-r-eff', 'cc-r-status', 'cc-r-seen', 'cc-r-links'];
  var today = new Date().toISOString().slice(0, 10);
  /* Scopes that mean "every origin" rather than one country or one agreement. */
  var GENERIC_SCOPES = { 'most-favoured-nation': 1, 'normal-trade-relations': 1, 'erga-omnes': 1,
    'general-tariff': 1, 'non-normal-trade-relations': 1, 'as-published': 1, 'standard-rate': 1,
    'excise-duty': 1, 'tariff-preference': 1, 'preferential-tariff-quota': 1 };
  /* These two values stay in English in both languages, because they are the publisher's
     own wording for a rate's scope and status, and a mixed-direction sentence is exactly
     where a customs rate gets misread. */
  /* The store prints five components, not two. The category name is ours and the
     label beside it is the authority's own Arabic, because a chamber levy or a
     ministry's charge is something an importer recognises in Arabic and a
     translation of it would be our word for their money. */
  function componentText(row) {
    if (row.component === 'duty') {
      return row.regime === 'preferential' ? L('comp_pref', 'Preferential duty') : L('comp_duty', 'Import duty');
    }
    if (row.component === 'vat') return L('comp_vat', 'VAT');
    if (row.component === 'table_tax') return L('comp_table', 'Schedule tax');
    if (row.component === 'fixed_charge') return L('comp_fixed', 'Fixed charge');
    if (row.component === 'safeguard') return L('comp_safeguard', 'Safeguard duty');
    return row.component || '';
  }
  var COMPONENT_ORDER = { duty: 0, table_tax: 1, fixed_charge: 2, safeguard: 3, vat: 4 };
  /* Every component the line prints, in the order the money is charged: duty,
     schedule tax, fixed charge, safeguard, then VAT last because it is charged
     on the rest. A line we cannot total says so instead of showing a number. */
  /* Same Arabic label, two spellings (قيمة / قيمه) is still the same label; the
     comparison folds the variants, the display keeps the authority's own text. */
  function arNorm(v) {
    return String(v || '')
      .replace(/[\u064B-\u0652\u0640]/g, '')
      .replace(/[\u0623\u0625\u0622]/g, '\u0627')
      .replace(/\u0629/g, '\u0647')
      .replace(/\u0649/g, '\u064A')
      .replace(/\u0627\u0644/g, '')
      .replace(/\s+/g, '')
      .trim();
  }

  /* The authority's lookup prints the VAT label as "ضريبة قيمه مضافه" and the
     correct Arabic is "ضريبة القيمة المضافة". The correction is made where the
     label is printed, so the stored row keeps the publisher's own text. */
  function arSpelling(text) {
    /* The label carries a final ta-marbuta in one word and a ha in another, and
       an Arabic reader types either: match both, or the correction silently does
       nothing on the row it was written for. */
    return String(text == null ? '' : text)
      .replace(/ضريب[ةه]?\s+قيم[ةه]?\s+مضاف[ةه]/g, 'ضريبة القيمة المضافة');
  }
  /* One numeral system in the interface: a sentence that prints "19,303" beside
     "17 ديسمبر" is read as two different numbers by everyone who stops to look.
     ISO dates stay Latin, and Arabic-Indic digits in a label we print become
     Latin ones. */
  function latinDigits(text) {
    return String(text == null ? '' : text)
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/\u066B/g, '.').replace(/\u066C/g, ',');
  }
  /* A store covers 96 chapters; listing them all put 700 characters in the
     status line. A range says the same thing. */
  function chapterSpan(list) {
    var nums = (list || []).map(String).sort();
    if (!nums.length) return '';
    var out = [], start = nums[0], prev = nums[0];
    for (var i = 1; i <= nums.length; i += 1) {
      var cur = nums[i];
      if (cur && Number(cur) === Number(prev) + 1) { prev = cur; continue; }
      out.push(start === prev ? start : start + '-' + prev);
      start = cur; prev = cur;
    }
    return out.join(', ');
  }
  function componentsHtml(rows, code, regime) {
    /* Only the duty of the column the card is showing. A United States line
       carries a General (MFN) duty and a Column 2 duty under one code, so
       listing both under a card that says 16.5% reads as a contradiction on
       one screen. VAT, levies and fixed charges are the same whichever column
       the duty comes from, so they stay. */
    /* One scope prints one rate here too. A schedule republishes a rate when it changes, so
       the same charge on the same scope can arrive twice - the UK's 8708939000 carries 4%
       from 2025-01-04 and 0% from 2021-01-01 - and listing both under a card that says 4%
       is two answers to one question. The row in force is the latest one on or before today;
       the one it replaced is the footnote under the card, not a second line here. */
    var today = new Date().toISOString().slice(0, 10);
    var inForce = {};
    rows.forEach(function (r) {
      if (r.national_code !== code) return;
      var key = [r.component, String(r.origin_scope || '').trim().toUpperCase()].join('|');
      var d = String(r.effective_from || '').slice(0, 10);
      var prev = inForce[key];
      if (!prev) { inForce[key] = { row: r, date: d }; return; }
      var prevDate = prev.date;
      var better = d && d <= today && (!prevDate || prevDate > today || d > prevDate);
      if (better) inForce[key] = { row: r, date: d };
    });
    var mine = rows.filter(function (r) {
      if (r.national_code !== code) return false;
      if (regime && r.component === 'duty' && r.regime && r.regime !== regime) return false;
      var key = [r.component, String(r.origin_scope || '').trim().toUpperCase()].join('|');
      var keeper = inForce[key];
      if (keeper && keeper.row !== r) return false;
      return true;
    });
    if (!mine.length) return null;
    mine.sort(function (a, b) {
      var oa = COMPONENT_ORDER[a.component], ob = COMPONENT_ORDER[b.component];
      return (oa === undefined ? 9 : oa) - (ob === undefined ? 9 : ob);
    });
    var excluded = [], needs = [], out = [], seen = {};
    mine.forEach(function (row) {
      (row.completeness_detail || []).forEach(function (d) {
        /* Duty and VAT rows of one line carry the same excluded charge, so name it once. */
        if (d && d.state === 'excluded' && !seen[d.code + '|' + (d.label_ar || '')]) {
          seen[d.code + '|' + (d.label_ar || '')] = 1;
          excluded.push(d);
        }
      });
      (row.requires_input || []).forEach(function (k) { if (needs.indexOf(k) === -1) needs.push(k); });
      /* Name, then the number, then the authority's Arabic: the rate stays where
         an LTR reader looks for it and the Arabic runs right-to-left at the end,
         so the two scripts never fight over the same line. */
      var label = '<b>' + esc(componentText(row)) + '</b>';
      /* One right-to-left run, label then agreement, so Arabic word order holds
         instead of two spans being reordered around a separator. */
      /* On the Arabic page the category name is already the authority's label;
         printing it twice reads as a stutter. */
      var arParts = [];
      var plainName = arNorm(String(componentText(row)).replace(/<[^>]*>/g, ''));
      if (row.component_label_ar && arNorm(row.component_label_ar) !== plainName) arParts.push(row.component_label_ar);
      if (row.regime === 'preferential' && row.origin_scope) arParts.push(row.origin_scope);
      var authority = arParts.length
        ? '<span dir="rtl" lang="ar">' + esc(arSpelling(arParts.join(' — '))) + '</span>' : '';
      /* A bracket schedule is not a rate. Printing "2.5% / 1.75% / 1% / 0.25%"
         invites a reader to pick one, so a line that needs an input says what it
         needs and keeps the brackets in the disclosure. */
      var wantsInput = !!(row.requires_input && row.requires_input.length);
      var rate = wantsInput
        ? '<span class="sub">' + esc(L('comp_needs_cc', 'depends on engine capacity (cc)')) + '</span>'
        : (row.rate_bps === null || row.rate_bps === undefined
          ? '<span dir="rtl" lang="ar">' + esc(row.raw_rate_text || '') + '</span>' : esc(rateText(row)));
      /* Inline only what changes the number. A charge outside the VAT base makes
         the total cover less than a reader assumes, so that clause stays on the
         row; the reasoning behind it goes behind a disclosure with the citation. */
      var inline = row.base_relation === 'outside-levy-and-vat-base'
        ? ' · <span class="sub">' + esc(L('comp_outside', 'outside the levy and VAT base')) + '</span>' : '';
      var detail = [];
      if (wantsInput && row.raw_rate_text) {
        /* The store words the brackets in English ("by engine capacity"). On the
           Arabic page that English would sit inside an Arabic card, so the
           numbers stay and the words around them are ours in Arabic. The levy
           names and conditions above are the authority's and are never touched. */
        var raw = String(row.raw_rate_text);
        var nums = (raw.match(/[0-9]+(?:\.[0-9]+)?\s*%(?:\s*\/\s*[0-9]+(?:\.[0-9]+)?\s*%)*/) || [raw])[0];
        detail.push('<p class="sub">' + (LANG === 'ar'
          ? fmt(L('comp_brackets', ''), { v: bdi(nums) })
          : esc(raw)) + '</p>');
      }
      if (row.condition_ar) detail.push('<p dir="rtl" lang="ar" class="sub">' + esc(row.condition_ar) + '</p>');
      if (row.base_note_ar) detail.push('<p dir="rtl" lang="ar" class="sub">' + esc(row.base_note_ar) + '</p>');
      /* Only this component's own citation: completeness_detail lists every
         charge the line excludes, and its citations belong to those rows. */
      /* The Arabic citation sits in the store beside the English one. It was
         the last English sentence under an Arabic card. */
      var cite = LANG === 'ar'
        ? (row.legal_citation_ar || row.legal_citation)
        : row.legal_citation;
      if (cite) detail.push('<p class="sub" style="font-size:11.5px">' + esc(latinDigits(cite)) + '</p>');
      var more = detail.length
        ? '<details style="margin-top:2px"><summary style="font-size:11.5px;cursor:pointer">' +
          esc(L('comp_why', 'Why this number')) + '</summary>' + detail.join('') + '</details>'
        : '';
      var tail = authority;
      out.push('<li>' + label + ' · ' + rate + (tail ? ' · ' + tail : '') + inline + more + '</li>');
    });
    return { list: out.join(''), excluded: excluded, needs: needs };
  }
  function originText(row) {
    var scope = String(row.origin_scope || '').trim();
    if (!scope) return 'All origins';
    if (GENERIC_SCOPES[scope]) {
      var words = L('scope_' + scope.replace(/-/g, '_'), '');
      return L('origin_all', 'All origins') + (words ? ' (' + words + ')' : '');
    }
    /* A preferential row's scope is the agreement the rate comes under, not a
       place the goods must come from, so "only" was wrong twice over: the
       agreement is not an origin, and "only" reads as a restriction on where
       the goods may come from. */
    if (row.regime === 'preferential') return L('origin_under', 'rate under') + ' ' + scope;
    return scope + ' only';
  }
  function originHtml(row) { return esc(originText(row)); }
  /* The publisher's own column names. A United States line carries a General
     (MFN) rate, a Special (preferential) rate and a Column 2 rate for
     non-normal trade relations; printing the store's internal word "mfn" or,
     worse, calling a Column 2 rate the ordinary one, misreads the schedule. */
  function regimeWord(row) {
    var r = String((row && row.regime) || '');
    if (r === 'mfn') return L('regime_mfn', 'General (MFN)');
    if (r === 'column-2') return L('regime_col2', 'Column 2 (non-normal trade relations)');
    if (r === 'preferential') return L('regime_pref', 'Preferential');
    if (r === 'additional-duty') return L('regime_add', 'Additional duty');
    return r;
  }
  /* The order a schedule prints its columns in, and the order a reader needs
     them: the ordinary rate first, the agreement rate next, the rate for
     non-normal trade relations last. Sorting by it means a typed code opens on
     the ordinary rate instead of whichever row the file happened to list first. */
  function regimeRank(row) {
    var r = String((row && row.regime) || '');
    if (r === 'mfn') return 0;
    if (r === 'preferential') return 1;
    if (r === 'additional-duty') return 2;
    if (r === 'column-2') return 3;
    return 4;
  }
  /* The date in a status sentence is one token: "2026-12-17" broken after the
     month reads as two numbers on a page about rates and dates. The sentence is
     localized too, so the Arabic card no longer prints an English status. */
  function snapshotCopy(key) {
    var phrases = {
      en: ['Read on {date}; effective date not stated','Loaded: {n} in {chapters}. Retrieved {eff}; not an effective date. {extract}.','Not stated','Published snapshot; check the current rate'],
      ar: ['اتقرا {date}؛ تاريخ السريان مش مذكور','محمّل: {n} في {chapters}. اتقرا {eff}؛ ده مش تاريخ السريان. {extract}.','مش مذكور','لقطة من المصلحة؛ راجع السعر الحالي'],
      de: ['Abgerufen am {date}; Gültigkeitsbeginn nicht angegeben','Geladen: {n} in {chapters}. Abruf: {eff}; kein Gültigkeitsbeginn. {extract}.','Nicht angegeben','Veröffentlichter Stand; aktuellen Satz prüfen'],
      es: ['Consultado el {date}; vigencia no indicada','Cargado: {n} en {chapters}. Consulta: {eff}; no es la fecha de vigencia. {extract}.','No indicada','Datos publicados; compruebe la tarifa actual'],
      fr: ['Consulté le {date} ; date d’effet non indiquée','Chargé : {n} dans {chapters}. Consultation : {eff}, pas une date d’effet. {extract}.','Non indiquée','Données publiées ; vérifiez le taux actuel'],
      ru: ['Получено {date}; дата вступления в силу не указана','Загружено: {n} в {chapters}. Получено {eff}; это не дата вступления в силу. {extract}.','Не указана','Опубликованный снимок; проверьте текущую ставку'],
      hi: ['{date} को प्राप्त; प्रभावी तिथि नहीं दी गई','लोड: {chapters} में {n}। {eff} को प्राप्त; यह प्रभावी तिथि नहीं है। {extract}।','नहीं दी गई','प्रकाशित प्रति; मौजूदा दर की पुष्टि करें'],
      'zh-Hans': ['获取于 {date}；未注明生效日期','已加载：{chapters}中的 {n}。获取日期 {eff}，不是生效日期。{extract}。','未注明','已发布快照；请核查当前税率']
    };
    return (phrases[LANG] || phrases[LANG.split('-')[0]] || (/^zh/i.test(LANG) ? phrases['zh-Hans'] : phrases.en))[key];
  }
  function lookupSnapshotRow(row) {
    return row.jurisdiction === 'EG' && /no per-line effective date/i.test(row.eligibility_note || '');
  }
  function whenText(row) {
    if (lookupSnapshotRow(row)) return fmt(snapshotCopy(0), { date: row.effective_from });
    return row.effective_from > today
      ? fmt(L('not_in_force', 'Not yet in force, from {date}'), { date: row.effective_from })
      : L('in_force', 'In force') + ', ' + row.effective_from;
  }
  /* Every date on this page is one token, wherever it is printed. "2026-12-17"
     broken after the month reads as two numbers, and on a page about rates and
     dates that is a wrong reading rather than a cosmetic one. Runs on text that
     has already been escaped: a date carries no markup of its own, so wrapping
     it afterwards cannot re-escape anything. */
  function keepDates(escapedText) {
    return String(escapedText == null ? '' : escapedText).replace(/(\d{4}-\d{2}-\d{2})/g,
      '<bdi dir="ltr" style="white-space:nowrap">$1</bdi>');
  }
  function whenHtml(row) {
    /* Isolated and left-to-right: inside an Arabic sentence a bare "2026-12-17"
       comes out reading 17-12-2026, which is a different date to anyone who
       does not stop to work out why. */
    return keepDates(esc(whenText(row)));
  }
  function setStatus(msg, state) { status.textContent = msg; status.setAttribute('data-state', state || ''); }
  /* The same line, for a message that carries a bdi run so a code stays left to right inside an
     Arabic sentence. Every value interpolated into it is escaped by the caller; the template is
     the page's own copy. Used only where setStatus would print the markup as text. */
  function setStatusHtml(html, state) {
    if (!status) return;
    status.innerHTML = html;
    status.setAttribute('data-state', state || '');
  }
  function rateText(row) {
    if (row.method === 'exempt') return LANG === 'ar' ? 'معفى' : 'Free';
    if (row.method === 'ad_valorem') return (row.rate_bps / 100).toFixed(2).replace(/\.?0+$/, '') + '%';
    if (row.method === 'per_unit') return (row.amount_minor / 100) + ' ' + row.currency + '/' + row.unit;
    return row.raw_rate_text || '';
  }
  /* A charge whose rate depends on a fact the reader has not given is not a rate
     yet. Printing "0.25% / 1% / 1.75% / 2.5% by engine capacity" invites a reader
     to pick one, so every surface says what the charge needs and carries no
     percentage; the bracket schedule stays in the disclosure. */
  function inputWords(k) {
    return k === 'engine_capacity_cc' ? L('comp_input_cc', 'engine capacity (cc)')
      : String(k || '').replace(/_/g, ' ');
  }
  function rowRateText(row) {
    if (row.requires_input && row.requires_input.length) {
      return L('comp_needs_cc', 'depends on engine capacity (cc)');
    }
    return rateText(row);
  }
  function buildDest() {
    var opts = storeFor('EG') ? [] : ['<option value="EG">' + esc(LANG === 'ar' ? 'مصر' : 'Egypt') + '</option>'];
    (manifest.stores || []).forEach(function (store) {
      opts.push('<option value="' + esc(store.jurisdiction) + '">' + esc(storeName(store)) + '</option>');
    });
    KNOWN.forEach(function (entry) {
      if (storeFor(entry[0])) return;
      var name = LANG === 'ar' ? entry[2] : entry[1];
      opts.push('<option value="' + entry[0] + '">' + esc(name + ' — ' +
        (LANG === 'ar' ? 'غير محمّلة' : 'not loaded')) + '</option>');
    });
    dest.innerHTML = opts.join('');
  }
  function enterMode(code) {
    /* A new market is a new generation: every request still in flight belongs to
       the market the reader left, so it is aborted here and refused on arrival. */
    bumpMarket();
    mode = code;
    repriceGate = null;
    /* One rule with no exceptions: the money on screen belongs to the country
       that was selected when it was worked out. A new country clears the answer
       rather than leaving Egypt's total under another flag, and the selector is
       set from the mode so the two can never disagree about which country is
       being priced. */
    if (dest && dest.value !== code) dest.value = code;
    if (typeof invalidateMoney === 'function') invalidateMoney();
    if (typeof askClear === 'function') askClear();
    if (askHead) askHead.hidden = true;
    if (askBox) askBox.hidden = true;
    rateBox.hidden = true; actions.hidden = true; list.innerHTML = ''; search.value = '';
    var prefBox = document.getElementById('cc-pref');
    if (prefBox) prefBox.hidden = true;
    /* The card and the worksheet controls belong to the market that was on
       screen. Leaving `selected` from the old market is how Egypt's line could be
       added under the United States. */
    selected = null; bound = null; cardSrc = null; syncActions();
    renderCardSpecial(null);
    var store = storeFor(code);
    /* The badge under the title names the publisher of the schedule on screen.
       It said customs.gov.eg over a United States HTS line. */
    var hostEl = document.getElementById('cc-host');
    if (hostEl) {
      hostEl.textContent = store && store.release && store.release.source_url
        ? String(store.release.source_url).replace(/^https?:\/\//, '').split('/')[0] : '';
    }
    /* A market whose schedule is printed in English cannot answer an Arabic or a
       free-word search, and silence there reads as a broken page. The note says
       which search works before the reader types, and it follows the market the
       same way the money does. */
    /* The paragraph under the box says what this page actually does with what the reader types.
       Every market but Egypt now reads the description in the browser - the words are scored
       against the published tariff without being sent anywhere - so every market but Egypt gets
       the sentence that says so. Egypt still posts its amounts for a priced answer, and keeps the
       sentence written for it in the markup. The old split, "a rate" versus "in your browser",
       described a page that posted the description to a Worker, which it no longer does. */
    var privacyEl = document.getElementById('cc-ask-privacy');
    if (privacyEl) {
      var marketName = store ? storeName(store) : code;
      if (code === 'EG') {
        privacyEl.textContent = privacyDefault;
      } else {
        privacyEl.textContent = fmt(L('privacy_local_note', ''), { country: marketName });
      }
    }
    var searchNote = document.getElementById('cc-market-search-note');
    if (searchNote) {
      /* The store's release block carries no jurisdiction of its own - the store
         entry does - so testing release.jurisdiction put this note on Egypt too,
         where the schedule is printed in Arabic and a word search does work. The
         market on screen is the only thing that decides it. */
      if (store && code !== 'EG') {
        searchNote.textContent = L('market_search_note', 'This market prints its schedule in English. A code search is exact. A word search reads only the English wording the schedule itself uses, so a word the tariff does not print finds nothing here.');
        searchNote.hidden = false;
      } else {
        searchNote.textContent = '';
        searchNote.hidden = true;
      }
    }
    legacySample = (code === 'EG' && !storeFor(code));
    if (legacySample) {
      if (valueBlock) valueBlock.hidden = false;
      if (sheetBox) sheetBox.hidden = false;
      attrib.textContent = L('eg_note', '');
      attrib.removeAttribute('dir');
      ['cc-l-origin', 'cc-r-origin', 'cc-l-status', 'cc-r-status'].forEach(function (id) {
        var el = document.getElementById(id); if (el) el.hidden = true;
      });
      var rateLabel = document.getElementById('cc-l-rate');
      if (rateLabel) rateLabel.textContent = L('r_rate', 'Ordinary import rate');
      var effLabel = document.getElementById('cc-l-eff');
      if (effLabel) effLabel.textContent = L('r_eff', 'Gazette effective from');
      setStatus('', '');
      drawList();
      return;
    }
    if (valueBlock) valueBlock.hidden = false;
    if (sheetBox) sheetBox.hidden = false;
    if (typeof paintValue === 'function') paintValue();
    if (typeof sheetRows === 'function') sheetRows();
    if (!store) {
      attrib.innerHTML = '<strong>' + esc(L('not_loaded_title', 'No schedule loaded for this country')) +
        '</strong><br>' + esc(L('not_loaded_body', '')).replace('{country}', bdi(code));
      setStatus('', '');
      return;
    }
    /* A store that carries its own label wins: that sentence is written where the data is
       known, and it is what keeps a set of published measures from being read as the tariff. */
    var ownLabel = LANG === 'ar' ? store.release.label_ar : store.release.label_en;
    var cover = ownLabel
      ? { words: esc(ownLabel.replace(/\.$/, '')), tag: '' }
      : coverageWords(store.release.coverage, store);
    /* The line count is only "the schedule" when the store holds the whole schedule. A store
       that is still being read says so in the same sentence as the number, so the number can
       never be read as the whole tariff. */
    var whole = String(store.release.coverage || '') === 'full-schedule';
    var lookup = store.release.jurisdiction === 'EG' && /^EG-egyptian-customs-authority-tariff-/.test(store.release.id || '');
    var snapshotTemplate = snapshotCopy(1);
    attrib.innerHTML = fmt(lookup ? L('lookup_snapshot', snapshotTemplate) : L(whole ? 'loaded_note' : 'loaded_partial_note', ''), {
      /* The number a store counts is published rates, one per row, not distinct
         tariff lines: a code can carry a duty rate, a VAT rate and a levy. Saying
         "lines" here contradicted the About page, which counts both. */
      n: bdi(counted(store.counts.lines, 'rates')),
      chapters: bdi(counted((store.chapters || []).length, 'chapters')),
      /* The date a store was read, not the earliest date any line in it carries. A store
         sets schedule_effective_from to the minimum over every row, so printing it here said
         "Release effective 2021-01-01" about a schedule read today, and a reader has no way to
         know the number means the oldest line rather than the whole schedule. Each card still
         carries its own line's effective date, which is where that belongs. */
      eff: bdi(store.release.as_of_date || ''),
      version: store.release.bulk_version || store.release.id || '',
      extract: cover.words
    }) + (cover.tag ? ' ' + fmt(L('source_tag', ''), { tag: bdi(cover.tag) }) : '');
    setStatus(L('store_hint', ''), '');
  }
  /* A schedule that prints a preference for every agreement prints one row per agreement per
     line: the United Kingdom's chapter 85 alone is 30 MB of them, Canada's 7 MB. They travel in
     their own file per chapter, and this fetches it only when a reader asks for it, for the one
     line on the card. Nothing is dropped from the store; it is only not downloaded until it is
     wanted. A failure says so and leaves the ordinary rate standing. */
  /* The headline above the card is painted from the engine's own sentence, which knows
     nothing about the agreement the reader named, so a reader saw the agreement rate in the
     card and the ordinary rate in the headline: two numbers for one question. The headline
     is built from the same row the card shows, so the page answers once. */
  /* The published-rate panel: the rate, the scope it applies to and the citation, all three
     from the row the card is showing. */
  function paintPanel(rowsForLine, code, restore) {
    var rateEl = document.getElementById('cc-r-rate');
    var originEl = document.getElementById('cc-r-origin');
    var labelEl = document.getElementById('cc-l-rate');
    if (!rateEl || !originEl || !labelEl) return;
    if (!cardOriginal) {
      cardOriginal = { rate: rateEl.textContent, origin: originEl.textContent, label: labelEl.textContent };
    }
    if (restore) {
      rateEl.textContent = cardOriginal.rate;
      originEl.textContent = cardOriginal.origin;
      labelEl.textContent = cardOriginal.label;
      return;
    }
    var duty = (rowsForLine || []).filter(function (r) {
      return r.national_code === code && r.component === 'duty';
    })[0];
    if (!duty) return;
    labelEl.textContent = componentText(duty);
    rateEl.textContent = rateText(duty);
    originEl.textContent = String(duty.origin_scope || '');
  }

  function paintPreferences(row, store, lineRows) {
    var box = document.getElementById('cc-pref');
    var button = document.getElementById('cc-pref-load');
    var status = document.getElementById('cc-pref-status');
    var list = document.getElementById('cc-pref-list');
    var picker = document.getElementById('cc-pref-agreement');
    if (!box || !button || !status || !list || !picker) return;
    var map = (store && store.preferential) || {};
    var byAgreement = map[String(row.national_code || '').slice(0, 2)] || {};
    var slugs = Object.keys(byAgreement);
    list.innerHTML = '';
    status.textContent = '';
    status.setAttribute('data-state', '');
    picker.innerHTML = '';
    /* The Egyptian store keeps an agreement rate inside the line itself: a second duty
       row with the agreement named in its origin scope, beside the ordinary one. The
       United Kingdom and Canada keep theirs in a chapter file fetched on demand. When
       the map has nothing for this chapter, the line's own rows are the agreements, and
       they are already here, so the block lists them instead of hiding behind an empty
       select. A line with a 4% agreement row and a zero ordinary row used to show
       nothing at all. */
    /* The chapter file holds the rows as the publisher printed them: an agreement row
       carries no selector, it carries regime 'preferential' and the agreement in its
       origin scope. The selector is added later by the store loader, so filtering on it
       here found nothing and the block stayed hidden. It is also this code's rows only:
       the chapter file is every line in the chapter. */
    var thisCode = String(row.national_code || '');
    var inline = (lineRows || []).filter(function (r) {
      if (!r || String(r.national_code || '') !== thisCode) return false;
      if (r.regime === 'preferential') return true;
      var scope = r.origin_scope || r.scope;
      return Boolean(scope) && String(scope) !== 'as-published';
    });
    if (!slugs.length && inline.length) {
      box.hidden = false;
      button.hidden = true;
      picker.innerHTML = '';
      inline.forEach(function (r) {
        var scope = String(r.origin_scope || r.scope);
        var option = document.createElement('option');
        option.value = scope;
        option.textContent = scope + ' \u2014 ' + rateText(r);
        picker.appendChild(option);
        var li = document.createElement('li');
        li.innerHTML = '<span dir="rtl" lang="ar">' + esc(arSpelling(scope)) + '</span> \u2014 <b>' + esc(rateText(r)) + '</b>';
        list.appendChild(li);
      });
      picker.hidden = false;
      /* One agreement reads as one rate, not "1 rates": the count is counted, not pasted. */
      status.textContent = fmt(L('pref_count', '{n} under an agreement for this line. A preferential rate applies only with evidence of origin; until then the ordinary rate is the one shown.'), { n: counted(inline.length, 'rates') });
      status.setAttribute('data-state', 'ok');
      return;
    }
    if (!slugs.length) { box.hidden = true; return; }
    box.hidden = false;
    button.hidden = false;
    button.textContent = L('pref_show', 'Rates by origin');
    /* One entry per agreement, because that is how the store holds them: a chapter's
       preferences for every agreement run to tens of megabytes, which a static host refuses,
       while one agreement's slice is small and is the only part a reader asking about one
       origin needs. */
    slugs.sort(function (a, b) {
      return String(byAgreement[a].origin_scope || a).localeCompare(String(byAgreement[b].origin_scope || b));
    });
    slugs.forEach(function (slug) {
      var option = document.createElement('option');
      option.value = slug;
      option.textContent = byAgreement[slug].origin_scope || slug;
      picker.appendChild(option);
    });
    /* Nothing chosen is a real choice: the ordinary rate, and it has to be possible to ask
       for it. Without this row the list started at the first agreement, so the control showed
       CCCT before the reader had chosen anything and looked as if it had named one for them. */
    var none = document.createElement('option');
    none.value = '';
    none.textContent = L('pref_ordinary', 'No agreement (ordinary rate)');
    picker.insertBefore(none, picker.firstChild);
    picker.hidden = false;
    /* The render rebuilds this picker, so the agreement the reader named has to be put back
       on it; without this the control snapped to the first agreement every time an answer
       landed and the reader's choice looked ignored. */
    picker.value = chosenTreatment || '';
    var asked = marketGen;
    button.onclick = function () {
      if (!picker.value) {
        /* Nothing named: price the ordinary rate and say so. The page never picks an
           agreement on the reader's behalf. */
        chosenTreatment = '';
        list.innerHTML = '';
        status.textContent = L('pref_ordinary_kept', 'No agreement named: the ordinary rate is the one priced.');
        status.setAttribute('data-state', 'ok');
        /* The card is drawn in the page from the chapter, so the ordinary rate is put
           back the same way: the same rows, the line's own regime. */
        paintComponents(lineRows, row.national_code, row.regime);
        paintPanel(lineRows, row.national_code, true);
        return;
      }
      var entry = byAgreement[picker.value];
      if (!entry) return;
      button.hidden = true;
      status.textContent = L('pref_loading', 'Reading the rates by origin\u2026');
      status.setAttribute('data-state', 'load');
      fetch('/data/tariffs/' + store.path + '/chapters/' + entry.file, { credentials: 'omit' })
        .then(function (response) {
          if (!response.ok) throw new Error('unavailable');
          return response.json();
        })
        .then(function (rows) {
          if (asked !== marketGen) return;
          var hits = rows.filter(function (r) { return r.national_code === row.national_code; });
          list.innerHTML = '';
          button.hidden = false;
          if (!hits.length) {
            status.textContent = L('pref_none', 'This line prints no rate under an agreement.');
            status.setAttribute('data-state', 'warn');
            return;
          }
          hits.forEach(function (r) {
            var li = document.createElement('li');
            li.innerHTML = '<span>' + esc(r.origin_scope || '') + '</span> \u2014 <b>' +
              esc(rateText(r)) + '</b>';
            list.appendChild(li);
          });
          status.textContent = fmt(L('pref_applied', '{n} under an agreement for this line. The {name} rate is applied to the quote below; it still needs evidence of origin at the border.'), { n: counted(hits.length, 'rates'), name: entry.origin_scope || picker.value });
          status.setAttribute('data-state', 'ok');
          /* The list is not the answer. Naming an agreement re-asks for the line with that
             agreement named, so the quote below is the rate the reader just read. */
          chosenTreatment = picker.value;
          /* The card is drawn in the page from the chapter, so the agreement's rate is
             drawn into it the same way: the chapter's rows for this line plus the row the
             shard just gave us, under the agreement's own regime. Asking the card again
             changed nothing because the card has no idea what an agreement is; asking the
             route drew a second answer somewhere else on the page. */
          paintComponents(lineRows.concat(hits), row.national_code, 'preferential');
          paintPanel(hits, row.national_code, false);
        })
        .catch(function () {
          if (asked !== marketGen) return;
          button.hidden = false;
          status.textContent = L('pref_failed', 'The rates by origin could not be read. The ordinary rate above stands.');
          status.setAttribute('data-state', 'error');
        });
    };
  }

  function paintComponents(rows, code, regime) {
    var box = document.getElementById('cc-components');
    var list = document.getElementById('cc-components-list');
    var note = document.getElementById('cc-components-note');
    if (!box || !list || !note) return;
    var built = rows ? componentsHtml(rows, code, regime) : null;
    if (!built) { box.hidden = true; return; }
    /* The card is painted after the answer, so the fold is decided here as well as in the
       answer: the answer's money is the copy that stays, and this list is the repeat. What
       the card can still say on its own - a fact the line needs, a rate we do not hold - is
       kept, and the card stays on the page for it. */
    var done = function () {
      foldCardCharges(moneyOnScreen);
      box.hidden = moneyOnScreen && !note.textContent;
    };
    box.hidden = false;
    list.innerHTML = built.list;
    note.textContent = '';
    note.setAttribute('data-state', '');
    /* Rule: a line that needs a fact refuses rather than assuming it. A car levy
       at the wrong engine bracket is the worst number this page could print. */
    if (built.needs.length) {
      /* The store names the fact it wants as a key; the reader gets words. A charge
         banded by engine capacity is the case where the words have to say where to
         put it, because this page has no field for it and the box takes a sentence. */
      /* This card is the code path: a code alone says nothing about an engine, so the
         ask belongs here. The sentence path decides for itself whether it already has
         the capacity (see the missing list in classifySheet). */
      var ccNeed = built.needs.indexOf('engine_capacity_cc') !== -1;
      var others = built.needs.filter(function (k) { return k !== 'engine_capacity_cc'; }).map(inputWords);
      note.textContent = ccNeed
        ? L('comp_needs_cc_how', 'Add the engine size to the box, for example 1600cc, and this charge can be worked out.') +
          (others.length ? ' ' + fmt(L('comp_needs', 'This line needs {v} before any number can be given.'), { v: others.join(', ') }) : '')
        : fmt(L('comp_needs', 'This line needs {v} before any number can be given.'), { v: others.join(', ') });
      note.setAttribute('data-state', 'warn');
      done();
      return;
    }
    /* Rule: a line whose rate we do not hold shows no total, and names what is
       missing instead of footnoting it. */
    if (built.excluded.length) {
      var named = built.excluded.map(function (d) {
        return (d.label_ar || '') + (d.code ? ' (' + d.code + ')' : '');
      }).join('، ');
      note.innerHTML = esc(L('comp_excluded', 'This line’s rate is not in the tariff we hold, so there is no total. Excluded: ')) +
        '<span dir="rtl" lang="ar">' + esc(named) + '</span>';
      note.setAttribute('data-state', 'warn');
    }
    done();
  }
  function paintStore(row, store, parent, rows) {
    rateBox.hidden = false;
    LTR_FIELDS.forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.setAttribute('dir', 'ltr');
    });
    document.getElementById('cc-r-code').textContent = row.national_code;
    var descText = tariffText(row.label_en || '') || L('no_desc', '');
    var descEl = document.getElementById('cc-r-desc');
    descEl.textContent = descText;
    /* A published description is the publisher's own words in the publisher's own
       language. On the Arabic page an English description is a quotation, not a
       sentence of ours, so it is set as a block in its own direction rather than
       left to the bidi algorithm to arrange inside an Arabic line. */
    /* The card is one grid whose first column is as wide as the longest label on
       it, so a published description lands in the narrow half and a long one
       turns into a tower at 390. A description spans both columns: it is the
       line's own text, not a value beside a label. */
    if (isArabic(descText)) {
      descEl.setAttribute('dir', 'rtl');
      descEl.setAttribute('lang', 'ar');
      descEl.style.cssText = 'display:block;grid-column:1/-1';
    } else if (LANG === 'ar') {
      descEl.setAttribute('dir', 'ltr');
      descEl.setAttribute('lang', 'en');
      descEl.style.cssText = 'display:block;grid-column:1/-1;text-align:left;padding-inline-start:10px;border-inline-start:3px solid rgba(15,107,82,.35)';
    } else {
      descEl.setAttribute('dir', 'ltr');
      descEl.removeAttribute('lang');
      descEl.style.cssText = 'display:block;grid-column:1/-1';
    }
    descLabel(descText);
    document.getElementById('cc-r-rate').textContent = rateText(row);
    var lookupSnapshot = lookupSnapshotRow(row);
    document.getElementById('cc-r-eff').textContent = lookupSnapshot ? snapshotCopy(2) : row.effective_from;
    document.getElementById('cc-r-seen').textContent = store.release.as_of_date;
    document.getElementById('cc-l-eff').textContent = L('r_eff_store', 'Effective from');
    document.getElementById('cc-l-rate').textContent = row.regime === 'preferential'
      ? L('r_rate_pref', 'Preferential rate')
      : row.regime === 'column-2'
        ? L('r_rate_col2', 'Column 2 rate (non-normal trade relations)')
        : L('r_rate', 'Ordinary import rate');
    document.getElementById('cc-l-origin').hidden = false;
    document.getElementById('cc-r-origin').hidden = false;
    document.getElementById('cc-r-origin').innerHTML = originHtml(row);
    document.getElementById('cc-l-status').hidden = false;
    document.getElementById('cc-r-status').hidden = false;
    /* The card already prints the effective date one row up, so the status says
       the state and not the same date a third time. */
    document.getElementById('cc-r-status').textContent = lookupSnapshot ? snapshotCopy(3) : row.effective_from > today
      ? L('in_force_short', 'Not yet in force') : L('in_force', 'In force');
    var html = esc(latinDigits(LANG === 'ar' ? (row.legal_citation_ar || row.legal_citation) : row.legal_citation));
    if (parent) html += '<br>' + esc(fmt(L('prefix_note', ''), { code: row.national_code }));
    /* The licence paragraph quotes the law's own words, so it stays in English on every
       locale. On the Arabic page that left a reader who does not read English facing a
       wall of it with nothing saying what it was. One Arabic sentence says what the
       paragraph means for them, and the citation under it is left exactly as worded. */
    if (LANG === 'ar') {
      html += '<br><span class="cc-licence-lead" dir="rtl" lang="ar">' +
        esc(L('licence_ar_lead', 'التعريفة هنا مستند رسمي منشور زي ما هو، مش نص من عندنا، والاقتباس اللي بعده سايب بالإنجليزي زي ما القانون صاغه.')) +
        '</span><br><span dir="ltr" lang="en">' + esc(store.release.attribution) + ' · ' + esc(store.release.licence) + '</span>';
    } else {
      html += '<br>' + esc(store.release.attribution) + ' · ' + esc(store.release.licence);
    }
    document.getElementById('cc-r-links').innerHTML = keepDates(html);
    paintHistory(row, rows);
    /* The coverage sentence belongs to the card, not to the confirmation: a
       reader who typed a code is an experienced reader and is not asked the
       novice's questions, but they still need to know what the page does not
       price. One line, always in the same place. */
    var coverEl = document.getElementById('cc-r-coverage');
    if (coverEl) {
      coverEl.innerHTML = '<b>' + esc(L('coverage_title', 'What this page prices, and what it does not')) + '</b> ' +
        esc(L('coverage_line', 'It prices the rates the line publishes and the customs value you enter. Not included: anti-dumping and countervailing duties, minimum fees, charges the line carries in its instruction codes but does not print, and clearance, storage and broker charges. These are unknown here, not zero.')); 
    }
    cardOriginal = null;
    paintComponents(rows, row.national_code, row.regime);
    /* The headline follows the card from the first read, not only once an agreement is
       named. On a line whose ordinary rate is Free it used to print "Import duty 35%,
       Import duty Free": the General Tariff is a real published rate but it is not the
       answer to what this will cost, and it must not lead. The other columns stay in the
       Rates by origin list and the Why this number disclosure. */
    paintPreferences(row, store, rows);
    /* The worksheet belongs to this mode too. The add button and the CSV work
       from the picked line, so picking one has to set the same record the
       sample path sets and show the controls that use it. Hiding them here is
       what left the worksheet on the page and out of reach. */
    selected = {
      code: row.national_code,
      en: row.label_en || '',
      ar: row.label_ar || '',
      rate: row.method === 'ad_valorem' ? row.rate_bps / 100 : 0,
      rateLabel: rateText(row),
      regime: row.regime || '',
      component: row.component || 'duty',
      year: '',
      page: '',
      eff: lookupSnapshot ? '' : (row.effective_from || ''),
      read_on: (store.release && store.release.as_of_date) || '',
      cif: 0
    };
    actions.hidden = false;
    /* The card is bound to the market, the code and the currency it was read
       under; Add and the export are live only while that binding still holds. */
    cardSrc = { row: row, store: store };
    bindCard(row, store);
    /* A card is on screen now, so the one tap to the charges is worth showing if no value
       has been entered yet. */
    paintSheetNote(false);
    /* A line typed in the code box can be a special-use line too. The guard
       follows the line, not the route into it: the card names the condition, the
       question is asked, and the line is never added from the page. */
    if (!searchFromAnswer) {
      specialUse = specialUseLine(row)
        ? { answer: null, code: String(row.national_code || ''), text: '', fromWords: false }
        : { answer: null, code: null, text: '', fromWords: false };
      renderCardSpecial(row);
      syncActions();
    }
  }
  /* The rate the card is showing replaced an earlier one on the same line, the same
     charge and the same scope. A reader comparing this against an older document
     needs to know the rate changed and when it changed; a reader pricing a shipment
     needs exactly one rate. So the earlier row is a footnote under the card and never
     a second rate: it carries no "applies to you" wording, and the card's own rate
     fields are filled from the row in force alone. */
  function supersededOn(row, rows) {
    if (!row || !Array.isArray(rows)) return null;
    var mine = String(row.effective_from || '');
    if (!mine) return null;
    var same = rows.filter(function (r) {
      return String(r.national_code || '') === String(row.national_code || '') &&
        String(r.component || '') === String(row.component || '') &&
        String(r.origin_scope || '') === String(row.origin_scope || '') &&
        String(r.effective_from || '') && String(r.effective_from) < mine;
    });
    if (!same.length) return null;
    var latest = same.reduce(function (a, b) {
      return String(a.effective_from) > String(b.effective_from) ? a : b;
    });
    return { rate: rowRateText(latest), from: latest.effective_from, until: mine };
  }
  function paintHistory(row, rows) {
    var card = document.getElementById('cc-rate');
    if (!card) return;
    var el = document.getElementById('cc-r-history');
    if (!el) {
      el = document.createElement('p');
      el.id = 'cc-r-history';
      el.className = 'cc-rate-history';
      var anchor = document.getElementById('cc-r-status');
      var dl = anchor && anchor.closest ? anchor.closest('dl') : null;
      if (dl && dl.parentNode) dl.parentNode.insertBefore(el, dl.nextSibling);
      else card.appendChild(el);
    }
    var h = supersededOn(row, rows);
    el.hidden = !h;
    el.textContent = h
      ? fmt(L('rate_history', 'An earlier rate of {rate} applied from {from} until {until}, and was replaced. It is not the rate in force.'),
            { rate: h.rate, from: h.from, until: h.until })
      : '';
  }
  // National codes may be printed as 0101.21.00 and entered in either
  // digit system. Reject mixed description text instead of scavenging digits.
  function lookupCode(raw) {
    var text = String(raw == null ? '' : raw).trim()
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); });
    return /^\d+(?:(?:\s*[.-]\s*|\s+)\d+)*$/.test(text) ? text.replace(/[.\s-]/g, '') : '';
  }
  function lookupStore(autoPick) {
    // A manual/new lookup replaces every earlier card, even without an input
    // event. The answer-rendering path deliberately keeps its own valid money.
    if (!searchFromAnswer) { clearLine(); invalidateMoney(); }
    if (chapterCtl) { try { chapterCtl.abort(); } catch (e) {} chapterCtl = null; }
    var readSeq = ++chapterLookupSeq;
    var store = storeFor(mode);
    if (!store) return;
    var code = lookupCode(search.value);
    if (!/^[0-9]{6,10}$/.test(code)) {
      list.innerHTML = '';
      if (String(search.value || '').trim()) setStatus(L('ask_invalid_code', 'That tariff code is not valid. Check its digits and try again.'), 'warn');
      else setStatus(L('store_hint', ''), '');
      return;
    }
    var chapter = code.slice(0, 2);
    if ((store.chapters || []).indexOf(chapter) === -1) {
      /* The chapter was never loaded. Saying "not found" here would read as a statement about
         the tariff, so say what this store covers and how big it is, and say plainly that the
         limit is ours. */
      list.innerHTML = '';
      setStatus(fmt(L('chapter_not_covered', ''), {
        chapter: chapter,
        n: Number(store.counts.lines).toLocaleString('en-US'),
        /* Plain text: fmt() escapes its values, so markup here would print literally. The
           list reads in RTL order for an Arabic reader, which is the order it was built in. */
        chapters: chapterSpan(store.chapters)
      }), 'warn');
      return;
    }
    /* Seven to ten seconds on a phone with nothing on screen reads as a page
       that did nothing. The status says what is happening before the request
       leaves. */
    list.innerHTML = '';
    setStatus(L('store_loading', 'Reading the chapter\u2026'), 'load');
    /* The answer belongs to the market and the generation it was asked for. A
       newer request or a market switch aborts this one and moves the generation,
       and a late answer returns here and paints nothing. */
    var gen = marketGen;
    var asked = mode;
    chapterCtl = typeof AbortController === 'function' ? new AbortController() : null;
    function stillCurrent() {
      return readSeq === chapterLookupSeq && gen === marketGen && asked === mode && lookupCode(search.value) === code;
    }
    return fetch('/data/tariffs/' + store.path + '/chapters/ch-' + chapter + '.json', {
      credentials: 'omit',
      signal: chapterCtl ? chapterCtl.signal : undefined
    })
      .then(function (response) {
        if (!stillCurrent()) return null;
        if (!response.ok) throw new Error('unavailable');
        return response.json();
      })
      .then(function (rows) {
        if (!rows || !stillCurrent()) return;
        var hits = rows.filter(function (row) { return row.national_code === code; });
        var parent = false;
        // A six-digit HS subheading can be browsed explicitly. Longer national
        // keys are exact: do not pad eight digits, truncate ten digits or
        // display another national code as the requested result.
        if (!hits.length && code.length === 6) {
          hits = rows.filter(function (row) { return row.national_code.indexOf(code) === 0; })
            .slice(0, 25);
          parent = true;
        }
        list.innerHTML = '';
        if (!hits.length) {
          setStatusHtml(fmt(L('not_found_market', 'No exact tariff line matches {code} in the loaded records for {country}. No rate was substituted.'),
            { code: bdi(code), country: esc(storeName(store)) }), 'error');
          return;
        }
        /* Stable sort: rows of one regime keep the order the publisher printed. */
        hits = hits.slice().sort(function (a, b) { return regimeRank(a) - regimeRank(b); });
        hits.forEach(function (row) {
          var li = document.createElement('li');
          var button = document.createElement('button');
          button.type = 'button';
          button.setAttribute('dir', 'ltr');
          /* The date stays in one piece: "2026-12-17" broken across two lines
             reads as two numbers on a page about rates and dates. */
          var when = whenHtml(row);
          /* Duty and VAT are two rows on one line, so each row says which one it is: two rates
             under one code with no labels reads as a contradiction. */
          button.innerHTML = '<span class="mono">' + esc(row.national_code) + '</span> · ' +
            esc(componentText(row)) + ' · ' + esc(rowRateText(row)) + ' · ' + esc(regimeWord(row)) +
            '<br><span style="font-size:11.5px;opacity:.85">' + originHtml(row) +
            ' · ' + when + '</span>';
          button.addEventListener('click', function () { paintStore(row, store, parent, rows); });
          li.appendChild(button); list.appendChild(li);
        });
        /* Opening the card on its own is only safe when the typed code names one
           line: a shorter code is a heading, and opening its first child would
           answer a question the reader did not ask. */
        var codes = {};
        hits.forEach(function (r) { codes[r.national_code] = 1; });
        if (autoPick && !parent && Object.keys(codes).length === 1) paintStore(hits[0], store, parent, rows);
        /* Duty and VAT are two rows of one code, so they are one tariff line:
           counting rows printed "2 matching lines" over a single line. */
        setStatus(fmt(L('matches', ''), { n: counted(Object.keys(codes).length, 'matches') }), 'ok');
      })
      .catch(function (err) {
        /* An aborted or superseded read is not a failure to report: the page has
           already moved to the market the reader chose. */
        if (err && err.name === 'AbortError') return;
        if (!stillCurrent()) return;
        setStatus(L('not_found', ''), 'warn');
      });
  }
  if (dest) {
    dest.addEventListener('change', function () { enterMode(dest.value); });
    search.addEventListener('keydown', function (event) {
      if (!legacySample && event.key === 'Enter') { event.preventDefault(); lookupStore(); }
    });
    var lookupTimer = null;
    search.addEventListener('input', function () {
      if (legacySample) return;
      /* A code typed here is the reader's own choice of line, not an answer
         about their product, so the words-reading guard does not follow it. */
      if (specialUse) specialUse.fromWords = false;
      /* Every change of the code box moves the same generation the market switch
         moves, and aborts the chapter request that is in flight. Without it,
         typing a code and clearing the box left the request running, and a late
         chapter painted "That code is not in the loaded chapter" over an empty
         field: a statement about a code the reader had already deleted. */
      bumpMarket();
      repriceGate = null; clearTimeout(repriceTimer);
      searchFromAnswer = false;
      list.innerHTML = '';
      // The previous code's card must not stay on screen as if it answered this query.
      rateBox.hidden = true; actions.hidden = true; selected = null;
      bound = null; cardSrc = null; syncActions();
      setStatus('', '');
      /* A complete code is not a half-typed query. Waiting for Enter here is a
         step the page never asks for out loud, and a reader who types a full
         code and sees nothing reads the tool as broken. Look it up once the
         typing stops; a partial code says what is still needed. */
      var digits = lookupCode(search.value);
      clearTimeout(lookupTimer);
      if (/^[0-9]{6,10}$/.test(digits)) {
        lookupTimer = setTimeout(function () { lookupStore(true); }, 300);
      } else if (String(search.value || '').trim()) {
        setStatus(L('store_hint', ''), '');
      }
    });
    fetch('/data/tariffs/index.json', { credentials: 'omit' })
      .then(function (response) { if (!response.ok) throw new Error('no manifest'); return response.json(); })
      .then(function (loaded) {
        manifest = loaded;
        /* One list, from the data: a market the manifest carries is a market the
           worksheet has to save under, or its rows vanish on reload. */
        (manifest.stores || []).forEach(function (store) {
          var j = String(store.jurisdiction || '').toUpperCase();
          if (j && MARKETS.indexOf(j) === -1) MARKETS.push(j);
        });
        sheet = readSheet();
        sheetRows();
      })
      .catch(function () { manifest = { stores: [] }; })
      .then(function () {
        buildDest();
        var params = new URLSearchParams(location.search);
        var wantDest = (params.get('dest') || '').toUpperCase();
        var wantCode = lookupCode(params.get('code'));
        if (wantDest && wantCode && dest.querySelector('option[value="' + wantDest + '"]')) {
          dest.value = wantDest;
          enterMode(wantDest);
          search.value = wantCode;
          lookupStore(true);
          return;
        }
        enterMode('EG');
      });
  }

  drawList(); paintValue(); paintMissing(); sheetRows();
  /* Nothing is bound at load: Add and the export wait for a card. */
  syncActions();

  /* ---- one box: a code, a link, or a description ------------------------
     Mina's brief at 17:39: do not make people find a code. One field, written
     normally, and the data comes out of what is written. The engine behind it
     answers with the line, the components and the money; the card below is the
     same card the code search fills, so the two can never disagree. */
  var askEl = document.getElementById('cc-ask');
  var askGo = document.getElementById('cc-ask-go');
  var askBox = document.getElementById('cc-answer');
  var askStatus = document.getElementById('cc-answer-status');
  var askHead = document.getElementById('cc-answer-head');
  var askList = document.getElementById('cc-answer-list');
  var askCovers = document.getElementById('cc-a-covers');
  var confirmBox = document.getElementById('cc-a-confirm');
  var confirmText = document.getElementById('cc-a-confirm-text');
  var confirmGo = document.getElementById('cc-a-confirm-go');
  var confirmNo = document.getElementById('cc-a-confirm-no');
  var exclBox = document.getElementById('cc-a-excludes');
  var exclList = document.getElementById('cc-a-excludes-list');
  var pendingMoney = null;
  if (confirmGo) confirmGo.addEventListener('click', function () {
    var answer = pendingMoney && pendingMoney.answer;
    if (answer) {
      showMoney(answer);
      /* The confirmation branch hides the answer head to hold the money back.
         Confirming brings it back, or the sentence carrying the total stays off
         screen after the reader has said yes. */
      if (askHead) askHead.hidden = false;
      var hlBack = document.getElementById('cc-a-headline');
      if (hlBack) hlBack.hidden = false;
      var fxBack = document.getElementById('cc-a-fx');
      if (fxBack) fxBack.hidden = false;
      /* Now that the line is agreed to, the card and the worksheet open on it. */
      var code = (answer.line && answer.line.code) || '';
      if (code && search) { search.value = code; searchFromAnswer = true; lookupStore(true); }
    }
    pendingMoney = null;
    syncActions();
  });
  /* A line matched from words is a guess, and until now the only button on the
     guess was "yes". Refusing it clears the match and asks for the code. */
  if (confirmNo) confirmNo.addEventListener('click', function () {
    pendingMoney = null;
    if (confirmBox) confirmBox.hidden = true;
    askClear();
    if (askBox) askBox.hidden = true;
    if (askHead) askHead.hidden = true;
    if (askEl) { askEl.value = ''; askEl.focus(); }
    askSay(L('confirm_no_done', 'Nothing was accepted. Type the code if you know it, or describe the product again in different words.'), 'warn');
  });

  function askSay(msg, state) {
    if (!askStatus) return;
    askStatus.textContent = msg || '';
    askStatus.setAttribute('data-state', state || '');
    /* #cc-answer-status lives inside #cc-answer. Every read starts by clearing the
       card, so the "Reading it" sentence was written into a hidden panel and the page
       looked dead for the seconds a chapter takes to arrive. The panel comes back for
       the sentence; the answer parts inside it are still hidden until there is one. */
    if (msg && state === 'reading' && askBox) askBox.hidden = false;
  }
  function moneyText(n, currency) {
    var v = Number(n);
    if (!isFinite(v)) return '\u2014';
    return v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ' + (currency || 'EGP');
  }
  /* The estimate path reads its amounts with the same parser as the rest of the
     page, so the two cannot disagree about what a number is. */
  function askAmounts() {
    var out = {};
    var bad = false;
    var badFields = [];
    ['cc-inv', 'cc-frt', 'cc-ins'].forEach(function (id) {
      var el = document.getElementById(id);
      var p = parseAmount(el ? el.value : '');
      if (el) el.setAttribute('aria-invalid', p.ok ? 'false' : 'true');
      if (!p.ok) { bad = true; badFields.push(id); }
      out[id === 'cc-inv' ? 'invoice' : id === 'cc-frt' ? 'freight' : 'insurance'] = p.ok ? p.value : 0;
    });
    /* The currency travels with the amounts. Without it the engine reads a dollar
       figure as pounds: the value box converted 1,000 USD to 53,820.80 EGP and the
       total was worked out on 1,000 EGP, two different numbers on one screen. The
       engine converts with a live rate and returns it, and the page prints that
       rate beside the total, so the value box and the money cannot disagree. */
    out.currency = fx.base;
    return { ok: !bad, bad: badFields, value: out };
  }
  /* The refusal names the field, in the page's own language: the label beside the
     box is already translated, so the sentence reads "Invoice value: that is not a
     number I can use" instead of a general complaint the reader has to map back to
     one of three boxes. */
  function badAmountMessage(badFields) {
    var names = (badFields || []).map(function (id) {
      var l = document.querySelector('label[for="' + id + '"]');
      return l ? l.textContent.trim() : id;
    }).filter(Boolean);
    var said = L('bad_number', 'That is not a number I can use: enter an amount in digits, up to two decimals, not negative.');
    return names.length ? names.join(' · ') + ': ' + said : said;
  }
  var candidateNoteGen = 0;
  function clearCandidateNote() {
    candidateNoteGen += 1;
    var note = document.getElementById('cc-answer-list-note');
    if (note) { note.hidden = true; note.textContent = ''; }
  }
  function confirmCandidateSource(candidates) {
    var note = document.getElementById('cc-answer-list-note');
    var store = storeFor('EG');
    if (!note || !candidates.length || candidates.length > 10 || mode !== 'EG' ||
        !store || store.path !== 'eg' ||
        !/^https:\/\/(?:www\.)?customs\.gov\.eg\/Services\/Tarif(?:$|[?#])/i.test(String((store.release || {}).source_url || ''))) return;
    var chapters = [];
    if (!candidates.every(function (row) {
      var code = row && String(row.code || '');
      var chapter = code && code.slice(0, 2);
      if (!/^\d{10}$/.test(code || '') || !row.description_ar || !isArabic(row.description_ar) ||
          (store.chapters || []).indexOf(chapter) < 0) return false;
      if (chapters.indexOf(chapter) < 0) chapters.push(chapter);
      return true;
    }) || chapters.length > 3) return;
    var gen = candidateNoteGen, market = marketGen;
    Promise.all(chapters.map(function (ch) {
      return fetch('/data/tariffs/eg/chapters/ch-' + ch + '.json', { credentials: 'omit' })
        .then(function (r) { if (!r.ok) throw new Error('catalogue unavailable'); return r.json(); });
    })).then(function (groups) {
      if (candidateNoteGen !== gen || marketGen !== market || mode !== 'EG' || (askBox && askBox.hidden)) return;
      var official = [].concat.apply([], groups);
      if (!candidates.every(function (row) {
        return official.some(function (entry) {
          return entry.jurisdiction === 'EG' && entry.national_code === String(row.code) &&
            entry.label_ar === row.description_ar &&
            /^Egyptian Customs Authority tariff lookup, line /i.test(entry.legal_citation || '');
        });
      })) return;
      note.textContent = L('r_desc_store', 'Description (as published by the Egyptian Customs Authority, in Arabic)');
      note.hidden = false;
    }).catch(function () { /* A broken or missing catalogue is not provenance. */ });
  }
  // A warning or a new reading must not reopen the previous reading's
  // alternatives, disagreement or confirmation sheet.
  function clearAnswerDetails() {
    ['cc-a-alts', 'cc-a-disagree', 'cc-a-sheet'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) {
        el.innerHTML = '';
        if (id !== 'cc-a-sheet') el.hidden = true;
      }
    });
    if (confirmBox) confirmBox.hidden = true;
  }
  function askClear() {
    clearCandidateNote();
    clearAnswerDetails();
    if (askHead) askHead.hidden = true;
    if (askList) askList.innerHTML = '';
    if (askCovers) askCovers.textContent = '';
    /* No money on screen any more, so the card's own list is the only list again. */
    moneyOnScreen = false;
    foldCardCharges(false);
  }
  function askCandidates(list) {
    clearCandidateNote();
    if (!askList) return;
    askList.innerHTML = '';
    /* The reader's own words, above the lines. A candidate set is a reading of what they wrote,
       and they are the only one who can tell at a glance that it is reading the wrong thing:
       "electric motor" over a list of vehicle lines is visibly wrong to the person who typed it,
       and invisible to a list of codes alone. */
    var words = String((askEl && askEl.value) || '').trim();
    if (words) {
      var head = document.createElement('li');
      head.className = 'status';
      head.setAttribute('data-state', 'load');
      head.setAttribute('dir', 'auto');
      head.textContent = fmt(L('ask_you_typed', 'You typed: {words}'), { words: words });
      askList.appendChild(head);
    }
    (list || []).forEach(function (c) {
      var li = document.createElement('li');
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'pick';
      /* A published line whose description is not in this page's language is still a
         line the reader has to judge. Only the Egyptian schedule carries an Arabic
         description; the other five carry the authority's English wording, so a
         candidate row used to print a code and then nothing at all. The published
         text is shown, marked as the published language, and a line with no
         description anywhere says so instead of going blank. */
      var descAr = String(c.description_ar || '').trim();
      var descEn = String(c.description_en || '').replace(/^\.+/, '').trim();
      /* The page's own language first, the other published language second. The
         Egyptian schedule is the only one with both; the other five carry the
         authority's English wording, and until now the English page printed the
         Arabic text for Egyptian lines and a blank row for every other market. */
      /* The field name is not the language: the Egyptian schedule's English field
         carries the Arabic wording, because the authority publishes it in Arabic
         only. So the text decides, not the field, and when what is published is
         not in the page's language the row says which language it is in. */
      var arText = isArabic(descAr) ? descAr : '';
      var enText = descEn && !isArabic(descEn) ? descEn : '';
      var first, note = '';
      if (LANG === 'ar') {
        first = arText || enText;
        if (!arText && enText) note = L('desc_lang_en', 'published in English');
      } else {
        first = enText || arText;
        if (!enText && arText) note = L('desc_lang_ar', 'published in Arabic');
      }
      var descHtml;
      if (first) {
        descHtml = isArabic(first)
          ? '<span dir="rtl" lang="ar">' + esc(first) + '</span>'
          : '<span dir="ltr" lang="en">' + esc(first) + '</span>';
        if (note) descHtml += ' · <span class="pick-lang">' + esc(note) + '</span>';
      } else {
        descHtml = '<span class="pick-lang">' + esc(L('desc_missing', 'no published description for this line')) + '</span>';
      }
      b.innerHTML = '<bdi class="mono" dir="ltr">' + esc(c.code) + '</bdi> · ' + descHtml +
        (c.duty ? ' · ' + (isArabic(c.duty) ? '<span dir="rtl" lang="ar">' + esc(c.duty) + '</span>' : bdi(c.duty)) : '');
      b.addEventListener('click', function () {
        askClear();
        if (search) { search.value = c.code; }
        lookupStore(true);
        askSay('', '');
      });
      li.appendChild(b);
      askList.appendChild(li);
    });
    confirmCandidateSource(list || []);
  }
  /* One set of charges, printed once.
     The card lists the published percentages for the line, and the answer lists the
     same charges with the money worked out from them. Under the same heading, on the
     same screen, that is the same list twice, and the second copy carries no money:
     a reader asked what the border takes, and was told twice. When the answer has
     printed the charges with money, the card keeps only what the money list cannot
     say - the warnings about a fact the line still needs - and drops the repeat. */
  var moneyOnScreen = false;
  function foldCardCharges(fold) {
    var box = document.getElementById('cc-components');
    if (!box) return;
    var head = box.querySelector('h4');
    var list = document.getElementById('cc-components-list');
    var src = document.getElementById('cc-components-src');
    if (head) head.hidden = fold;
    if (list) list.hidden = fold;
    if (src) src.hidden = fold;
  }
  /* The money, from the engine's own components, in both languages. The English
     page used to print the engine's English sentence rows and the Arabic page
     printed no rows at all, so the two languages did not show the same answer.
     One renderer, one set of numbers. */
  function askMoney(answer) {
    if (!askList) return;
    askList.innerHTML = '';
    var est = answer.estimate || {};
    var partialAu = answer.jurisdiction === 'AU' && est.total_kind === 'partial_standard_electronic_subtotal';
    var comps = est.components || [];
    moneyOnScreen = comps.length > 0;
    foldCardCharges(moneyOnScreen);
    if (!comps.length) {
      if (LANG !== 'ar') (answer.breakdown || []).forEach(function (row) {
        var li = document.createElement('li');
        li.textContent = row;
        askList.appendChild(li);
      });
      return;
    }
    var currency = est.currency || 'EGP';
    comps.forEach(function (c) {
      var li = document.createElement('li');
      var name = latinDigits(arSpelling(LANG === 'ar' ? (c.label_ar || c.category_en || '') : (c.category_en || c.label_ar || '')));
      var shown = isArabic(name) ? '<span dir="rtl" lang="ar">' + esc(name) + '</span>' : esc(name);
      if (c.status !== 'applied') {
        li.innerHTML = shown + (c.status === 'minimum_rule_unresolved' && c.rate_text
          ? ' \u00b7 <bdi dir="auto">' + esc(c.rate_text) + '</bdi>' : '') +
          ' \u00b7 ' + esc(L('ask_not_priced', 'not priced in this answer'));
        askList.appendChild(li);
        return;
      }
      var rate = c.rate_text && /%/.test(String(c.rate_text)) ? String(c.rate_text) : (c.percent != null ? c.percent + '%' : '');
      li.innerHTML = shown +
        (rate ? ' \u00b7 ' + bdi(rate) : '') +
        (c.base != null ? ' \u00b7 ' + bdi(moneyText(c.base, currency)) : '') +
        ' \u2192 <strong>' + bdi(moneyText(c.amount, currency)) + '</strong>';
      askList.appendChild(li);
    });
    if (est.total_charges != null) {
      var total = document.createElement('li');
      var totalLabel = partialAu
        ? (LANG === 'ar' ? 'المجموع الفرعي للرسوم المحسوبة فقط، وليس التكلفة النهائية الكاملة' : 'Conditional priced-charge subtotal, not full landed cost')
        : L('ask_charges_total', 'Total charges');
      total.innerHTML = '<strong>' + esc(totalLabel) + '</strong> ' +
        bdi(moneyText(est.total_charges, currency));
      askList.appendChild(total);
    }
    if (!partialAu && est.landed_total != null) {
      var landed = document.createElement('li');
      landed.innerHTML = '<strong>' + esc(L('ask_landed_total', 'Customs value plus charges')) + '</strong> ' +
        bdi(moneyText(est.landed_total, currency));
      askList.appendChild(landed);
    }
  }
  function askRender(answer, repricedCode) {
    /* Money on the screen means the worksheet note has nothing left to promise. */
    answerShown = !!(answer && answer.line);
    cardAnswer = answer || null;
    paintSheetNote(!!(answer && answer.estimate && answer.estimate.total_charges != null));
    /* An answer is only printed under the country it was worked out for. If the
       two disagree the page refuses in words instead of showing a number. */
    var answered = String((answer && answer.jurisdiction) || '').toUpperCase();
    clearCandidateNote();
    if (answered && answered !== String(mode).toUpperCase()) {
      askClear();
      if (askBox) askBox.hidden = true;
      if (askHead) askHead.hidden = true;
      askSay(L('ask_country_ready', 'This country is not priced yet. Its published rates are below; the money is Egypt only for now, because only Egypt has every component a total needs.'), 'warn');
      return;
    }
    if (askBox) askBox.hidden = false;
    var line = answer.line;
    if (!line) {
      clearAnswerDetails();
      if (askHead) askHead.hidden = true;
      if (askCovers) askCovers.textContent = '';
      var choices = Array.isArray(answer.candidates) ? answer.candidates : [];
      var prompt = L('ask_choice', 'Several published lines fit that. Pick one:');
      if (answer.suggested && answer.classification && answer.classification.confidence_kind === 'uncalibrated_model_score') {
        var guessCopy = {
          en: 'Unverified model guess, not a tariff classification. Check these candidate lines yourself:',
          ar: 'تخمين غير متحقق منه من النموذج، وليس تصنيفاً جمركياً. راجع البنود المرشحة بنفسك:',
          de: 'Ungeprüfte Modellvermutung, keine Tarifeinreihung. Prüfen Sie diese vorgeschlagenen Positionen selbst:',
          es: 'Sugerencia del modelo sin verificar, no clasificación arancelaria. Revise estas partidas:',
          fr: 'Suggestion du modèle non vérifiée, pas un classement tarifaire. Vérifiez ces positions :',
          hi: 'असत्यापित मॉडल अनुमान, टैरिफ वर्गीकरण नहीं। इन विकल्पों को स्वयं जाँचें:',
          ru: 'Непроверенная догадка модели, не тарифная классификация. Проверьте предложенные позиции:',
          'zh-hans': '未经核实的模型猜测，并非关税分类。请自行核对这些候选税目：'
        };
        prompt = guessCopy[document.documentElement.lang] || guessCopy.en;
      }
      if (!choices.length) prompt = L('ask_noanswer', 'No matching published line could be shown.');
      askSay(prompt, 'warn');
      if (askStatus && choices.length && (document.documentElement.lang === 'ar' || document.documentElement.lang === 'en')) {
        var arChoices = document.documentElement.lang === 'ar';
        var count = choices.length.toLocaleString('en-US');
        askStatus.innerHTML = esc(prompt) + ' ' + esc(arChoices ? 'عدد الخيارات المعروضة:' : 'Options shown:') + ' ' + bdi(count);
      }
      askCandidates(choices);
      /* While the reader is choosing, the line chosen a moment ago is not the
         line under discussion. Nothing from it may be added: the worksheet and
         the value boxes are for a line that is settled. */
      selected = null; bound = null; cardSrc = null; syncActions();
      if (actions) actions.hidden = true;
      if (rateBox) rateBox.hidden = true;
      return;
    }
    if (askHead) askHead.hidden = false;
    var code = document.getElementById('cc-a-code');
    var desc = document.getElementById('cc-a-desc');
    var head = document.getElementById('cc-a-headline');
    var cite = document.getElementById('cc-a-cite');
    if (code) code.textContent = line.code || '';
    if (desc) {
      desc.textContent = tariffText(line.description_ar || '');
      /* A published description is Arabic on an English page. Marked as its own
         right-to-left run, so a bracket or a trailing word cannot be flipped to
         the other end of the cell. */
      if (isArabic(line.description_ar)) { desc.setAttribute('dir', 'rtl'); desc.setAttribute('lang', 'ar'); }
      else { desc.removeAttribute('dir'); desc.removeAttribute('lang'); }
    }
    if (head) {
      /* The engine's sentences are English. On the Arabic page the summary is
         built here from the same numbers, in Arabic, and the card below lists
         every charge in the authority's own words. */
      var est = answer.estimate || {};
      if (est.minimum_rule_unresolved || (answer.rates && answer.rates.minimum_rule_unresolved)) {
        var warning = {
          ar: 'الحد الأدنى المنشور للرسوم: قاعدة الحساب غير متحقَّقة، لذلك لا يوجد إجمالي محسوب.',
          en: 'Published minimum charge: the calculation rule is unverified, so no total is calculated.',
          de: 'Veröffentlichter Mindestbetrag: Die Berechnungsregel ist nicht verifiziert; es wird kein Gesamtbetrag berechnet.',
          es: 'Cargo mínimo publicado: la regla de cálculo no está verificada; no se calcula un total.',
          fr: 'Minimum publié : la règle de calcul n’est pas vérifiée ; aucun total n’est calculé.',
          ru: 'Опубликованный минимальный сбор: правило расчёта не проверено; итог не рассчитан.',
          hi: 'प्रकाशित न्यूनतम शुल्क: गणना नियम की पुष्टि नहीं हुई है, इसलिए कुल नहीं निकाला गया है।',
          'zh-hans': '已公布的最低费用：计算规则尚未经核实，因此不计算总额。'
        };
        var minRules = est.minimum_rules || (answer.rates && answer.rates.minimum_rules) || [];
        head.innerHTML = esc(warning[LANG] || warning.en) + minRules.map(function (r) {
          return ' <bdi dir="auto">' + esc(r.rate_text || '') + '</bdi>';
        }).join('');
      } else if (LANG === 'ar' && answer.jurisdiction === 'AU' && est.total_kind === 'partial_standard_electronic_subtotal') {
        head.innerHTML = esc('تقدير مشروط للرسوم المحسوبة فقط: ') + bdi(moneyText(est.total_charges, est.currency)) +
          esc('. مش التكلفة النهائية الكاملة؛ رسوم التقديم الورقي ورسوم الأمن الحيوي المحتملة غير محسوبة.');
      } else if (LANG === 'ar' && est.customs_value != null) {
        /* innerHTML, because bdi() is markup: the numbers stay left to right
           inside an Arabic sentence. A total that could not price every charge
           on the line says so in the same breath. */
        var totalAr = fmt(L('ask_total', ''), {
          total: bdi(moneyText(est.total_charges, est.currency)),
          value: bdi(moneyText(est.customs_value, est.currency)),
          pct: bdi(est.total_percent_of_customs_value != null ? String(est.total_percent_of_customs_value) : '—')
        });
        head.innerHTML = totalAr + (est.complete === false ? ' ' + esc(L('ask_partial', '')) : '');
      } else if (LANG === 'ar') {
        head.innerHTML = arRateHeadline(answer, line);
      } else {
        head.textContent = answer.headline || '';
      }
    }
    if (cite) {
      /* The one sentence of provenance under the answer, in the page's language;
         and the date is added only when the citation does not carry it, because
         "... (read 2026-12-17) · 2026-12-17" printed it twice. */
      var citeText = latinDigits(LANG === 'ar' ? (line.citation_ar || line.citation || '') : (line.citation || ''));
      /* A citation that already carries a date carries it in its own language
         ("(read 2026-12-17)" in English, "(اتقرا في 17 ديسمبر 2026)" in Arabic),
         so any year in it means the date is already said once. */
      var extra = line.effective_from && !/\d{4}/.test(citeText) ? ' \u00b7 ' + line.effective_from : '';
      cite.innerHTML = keepDates(esc(citeText + extra));
    }
    paintDisagreement(answer);
    paintAlts(answer, line);
    /* The rate the answer actually used, printed with the publisher and the
       date it belongs to. It is the same rate the value block shows, because
       both read one cached answer, but the number beside the money is the one
       the money was worked out at. */
    var fxEl = document.getElementById('cc-a-fx');
    /* The rate the money was worked out at is the page's rate from here on, so the
       value box and the total show one conversion rather than two that agree to
       three decimals and differ in the fourth. */
    if (answer.fx && Number(answer.fx.rate) > 0) {
      fx.rate = Number(answer.fx.rate);
      fx.as_of = answer.fx.as_of || '';
      fx.source = answer.fx.source || null;
      fx.read_at = answer.fx.fetched_at || '';
      fx.state = 'ready';
      if (answer.fx.base) fx.base = answer.fx.base;
      fxPaint();
      paintValue();
    }
    if (fxEl) {
      if (answer.fx && Number(answer.fx.rate) > 0) {
        fxEl.hidden = false;
        fxEl.innerHTML = '<span dir="ltr" style="display:block;font-weight:600">1 ' + esc(answer.fx.base) + ' = ' +
          esc(String(Number(Number(answer.fx.rate).toFixed(4)))) + ' EGP</span>' +
          (answer.fx.source && answer.fx.source.name
            ? '<span dir="ltr" style="display:block">' + esc(answer.fx.source.name) +
              (answer.fx.as_of ? ' \u00b7 <span style="white-space:nowrap">' + esc(answer.fx.as_of) + '</span>' : '') + '</span>'
            : (answer.fx.as_of ? '<span dir="ltr" style="display:block">' + esc(answer.fx.as_of) + '</span>' : '')) +
          '<span style="display:block">' + esc(L('fx_caveat', 'A reference rate. A declaration uses the rate the authority sets on the day you declare, so the declared value can differ.')) + '</span>';
      } else {
        fxEl.hidden = true;
        fxEl.innerHTML = '';
      }
    }
    /* A match that came from words, not from a code the reader typed, is a
       reading of what they wrote. The money waits behind one confirmation, so a
       number is never shown for a line they have not agreed to. */
    var typed = String((askEl && askEl.value) || '').replace(/[^0-9]/g, '');
    /* A photograph is a reading of the goods, not a code the reader typed, so it
       takes the same confirmation the words take: one question in front of the
       reader, and the amount behind it. */
    var fromPhoto = !!(answer && answer.read && answer.read.kind === 'image');
    var fromDescription = fromPhoto || (!repricedCode && !/^[0-9]{6,10}$/.test(typed));
    pendingMoney = { answer: answer, needed: fromDescription };
    if (fromDescription && confirmBox) {
      /* The question is not an answer: whatever the last line's money was, it is
         not this line's, so nothing is on screen until it is confirmed. */
      if (askList) askList.innerHTML = '';
      /* The panel stays open: the confirmation lives inside it, and hiding the
         panel to hide the money hid the question with it, so a broker typed a
         description and saw nothing at all. Only the money parts go. */
      if (askBox) askBox.hidden = false;
      if (askHead) askHead.hidden = true;
      if (exclBox) exclBox.hidden = true;
      confirmBox.hidden = false;
      /* The special-use candidate is fixed for this reading before anything is
         drawn. An answer already given to the same question on the same words
         is kept (typing a value in the boxes re-reads the same description); a
         new description starts from no answer. */
      var candidate = specialUseCandidate(answer, line);
      var text = String((askEl && askEl.value) || '');
      var kept = candidate && String(specialUse.text) === text && String(specialUse.code) === String(candidate.code)
        ? specialUse.answer : null;
      specialUse = { answer: kept, code: candidate ? candidate.code : null, text: text, fromWords: !!candidate };
      drawAnswerSheet();
      renderSpecial(candidate);
      /* A line the page cannot settle is not one the reader may accept on our
         word: the accept button stays shut and the list goes to a broker. */
      var altsNow = ((answer.classification || {}).alternatives || []).filter(function (a) { return a.code !== line.code; });
      var rates = ((answer.rates || {}).parts || []).filter(function (p) { return p.applied; });
      var differNow = altsNow.some(function (a) { return String(a.duty) !== String((rates[0] || {}).rate_text || ''); });
      var hasQuestion = !!(candidate && !candidate.applied);
      if (candidate && candidate.applied) {
        /* The reading itself rests on special use the reader asserted, so there
           is no ordinary line here to accept: the accept button is not offered,
           and the candidate, what it needs and the broker route are the answer.
           Nothing is priced and nothing can be added. */
        if (confirmGo) {
          confirmGo.disabled = true;
          confirmGo.setAttribute('aria-disabled', 'true');
          confirmGo.hidden = true;
        }
        confirmText.textContent = specialUseText(candidate, null);
      } else {
        if (confirmGo) {
          confirmGo.hidden = false;
          confirmGo.disabled = !!(differNow && !hasQuestion);
          confirmGo.setAttribute('aria-disabled', confirmGo.disabled ? 'true' : 'false');
        }
        if (differNow && !hasQuestion) {
          /* Not a question the reader can answer: the page says what it cannot
             settle and where the list goes instead. */
          confirmText.textContent = L('broker_only', 'Add is unavailable for this one: the words fit more than one published line at different rates and we will not choose for you. Take the list to a customs broker.');
        } else {
          confirmText.textContent = fmt(L('confirm_q', 'You typed words, so this line was matched for you: {code} — {desc}. Is that what you are importing?'),
            { code: line.code || '', desc: line.description_ar || '' }) + ' ' +
            L('confirm_gate', 'Nothing is added to the worksheet until you answer.');
          if (fromPhoto) {
            confirmText.textContent = fmt(L('ask_photo_line', 'Recognised from a photograph: {code} — {desc}.'), { code: line.code || '', desc: line.description_ar || '' }) + ' ' +
              L('ask_photo_confirm', 'If this is the goods, confirm and the amount is worked out for this line.') + ' ' +
              L('confirm_gate', 'Nothing is added to the worksheet until you answer.');
          }
        }
      }
      /* The line is not settled, so the worksheet is not open for it: a live
         "add this line" that silently does nothing because no value has been
         worked out reads as a page that is broken or, worse, as a line that was
         added. The confirmation is what unlocks the card, the value and the
         button, together. */
      clearLine();
    } else {
      specialUse = { answer: null, code: null, text: '', fromWords: false };
      renderSpecial(null);
      /* The money is painted last. The published-rate card below is repainted from the
         store for this code, and when it ran after the money it left the reader with the
         rates and no charges at all: the page said "press Read it again" over an answer it
         had just been given. */
      if (!repricedCode && line.code && search) { search.value = line.code; searchFromAnswer = true; lookupStore(true); }
      showMoney(answer);
    }
    askSay('', '');
    syncActions();
  }
  /* The engine names what a total leaves out in English. On a page in another
     language that reads as a half-translated page, so the four charges it can
     name are given their own words. Only the exact strings the engine emits are
     mapped: anything else stays in the publisher's English rather than being
     translated by guesswork. */
  var EXCL = {
    'anti-dumping and countervailing duties, which come by decree rather than on the line': {
      ar: 'رسوم مكافحة الإغراق والرسوم التعويضية، وبتيجي بقرار مش على البند',
      es: 'derechos antidumping y compensatorios, que llegan por decreto y no en la línea',
      de: 'Antidumping- und Ausgleichszölle, die per Verordnung und nicht auf der Position kommen',
      fr: 'droits antidumping et compensateurs, qui arrivent par décret et non sur la ligne',
      ru: 'антидемпинговые и компенсационные пошлины, которые вводятся решением, а не строкой',
      hi: 'एंटी-डंपिंग और प्रतिसंतुलन शुल्क, जो अधिसूचना से आते हैं, पंक्ति पर नहीं',
      'zh-hans': '反倾销和反补贴税，按裁定征收，不印在该行上'
    },
    'minimum fees': {
      ar: 'الحد الأدنى للرسوم',
      es: 'tasas mínimas', de: 'Mindestgebühren', fr: 'redevances minimales',
      ru: 'минимальные сборы', hi: 'न्यूनतम शुल्क', 'zh-hans': '最低费用'
    },
    'any charge the line carries in its instruction codes that it does not print': {
      ar: 'أي رسم البند شايله في أكواد التعليمات ومش مطبوع',
      es: 'cualquier cargo que la línea lleve en sus códigos de instrucción y no imprima',
      de: 'jede Gebühr, die die Position in ihren Anweisungscodes führt und nicht druckt',
      fr: 'tout frais que la ligne porte dans ses codes d’instruction et n’imprime pas',
      ru: 'любой сбор, который строка несёт в кодах инструкций и не печатает',
      hi: 'पंक्ति के निर्देश कोड में मौजूद कोई भी शुल्क जो छपा नहीं है',
      'zh-hans': '该行在指令代码中带有但未印出的任何费用'
    },
    'clearance, storage and broker charges': {
      ar: 'رسوم التخليص والتخزين والسماسرة',
      es: 'gastos de despacho, almacenaje y agente',
      de: 'Abfertigungs-, Lager- und Maklerkosten',
      fr: 'frais de dédouanement, de stockage et de courtage',
      ru: 'расходы на оформление, хранение и брокера',
      hi: 'क्लीयरेंस, भंडारण और ब्रोकर शुल्क',
      'zh-hans': '清关、仓储和报关代理费用'
    }
  };
  function exclText(text) {
    var key = String(text == null ? '' : text);
    // Keep these AU-only exact messages out of the generic Egyptian
    // not-covered list (which enumerates EXCL keys).
    var auAr = {
      'documentary lodgement IPC (A$90 or A$192), warehouse declarations and concessions; electronic N10 IPC only is included': 'رسوم تقديم الإقرار الورقي (90 أو 192 دولار أسترالي) وإقرارات المستودعات والإعفاءات؛ المحسوب هنا رسوم الإقرار الإلكتروني N10 فقط',
      'biosecurity Full Import Declaration charges (A$48 air or A$71 sea for customs value above A$1,000); cargo channel is unknown, not included': 'رسوم الأمن الحيوي للإقرار الكامل (48 دولار أسترالي جوًا أو 71 بحرًا للقيمة الجمركية فوق 1000 دولار أسترالي)؛ وسيلة الشحن غير محددة والرسوم غير محسوبة',
      'GST-free or concessional treatment, low-value point-of-sale GST, other applicable statutory charges': 'الإعفاءات والمعاملة التفضيلية وضريبة السلع منخفضة القيمة عند البيع والرسوم القانونية الأخرى'
    };
    if (LANG === 'ar' && auAr[key]) return auAr[key];
    var entry = EXCL[key];
    if (!entry) return key;
    return entry[LANG] || key;
  }
  /* Redraw the sheet from the answer already on screen. The special-use answer
     changes nothing else: no request, no re-price, no new line, and the applied
     line is exactly the one that was read. */
  /* The other published lines the same words fit, under the single answer.
     On the 208 real supplier titles the page settles on one line 147 times and that line is
     the supplier's own code 63 times. Confidence does not separate the right ones from the
     wrong ones - 0.9 and above is right 35% of the time - so no threshold is used here. What
     does help is the list: the truth is inside the top four 75 times out of those 147. The
     line stays the answer and these sit beside it, each one a button, because the reader is
     the only one who can say which is their goods. */
  /* A pasted line that disagrees with itself. 26.5% of the supplier pages read for the
     benchmark printed a code that contradicts their own title, so the page says which two
     headings the line is choosing between and marks neither of them correct. No confidence
     number appears here: on supplier text it separates nothing - answers above 0.9 are right
     35% of the time - and a number would read as judgement when it is noise. */
  function paintDisagreement(answer) {
    var host = document.getElementById('cc-a-disagree');
    if (!host) {
      var anchorEl = document.getElementById('cc-a-alts') || document.getElementById('cc-answer-status');
      if (!anchorEl || !anchorEl.parentNode) return;
      host = document.createElement('div');
      host.id = 'cc-a-disagree';
      host.className = 'cc-warn';
      host.style.cssText = 'margin:10px 0 4px;padding:8px 10px;border:1px solid #d9a400;border-radius:6px';
      anchorEl.parentNode.insertBefore(host, anchorEl);
    }
    var d = answer && answer.read && answer.read.code_disagreement;
    if (!d) { host.hidden = true; host.innerHTML = ''; return; }
    var body;
    if (d.ambiguous) {
      body = '<p class="sub" style="margin:0">' + esc(L('cc_dis_ambiguous',
        'A number in this line could be a tariff code or part of the description, and it is not clear which. The answer below is read from the words as written.')) + '</p>';
    } else {
      /* Each heading comes with its English and its Arabic wording, and the page prints the one
         its own language can read. On the Arabic page the English wording put a Latin run
         inside an Arabic sentence, and the bidi ordering broke the line around it. */
      /* The tariff prints its own full stop after a heading ("مغاسل وأحواض غسيل ، من صلب مقاوم
         للصدأ ."), and the template puts one after it too, so the line read ".." and looked like
         a typo in the authority's text rather than in ours. Trimmed here, not in the wording, so
         the next import of the same label cannot bring it back. */
      var wordingOf = function (h) {
        h = h || {};
        var w = (LANG === 'ar' && h.wording_ar) ? h.wording_ar : (h.wording || h.wording_ar || '');
        return String(w).replace(/[\s.\u060C]+$/, '');
      };
      var wordsText = ((d.word_heading || {}).hs4 || '') + ' \u00b7 ' + wordingOf(d.word_heading);
      var codeText = ((d.code_heading || {}).hs4 || '') + ' \u00b7 ' + wordingOf(d.code_heading);
      body = '<p class="sub" style="margin:0 0 4px"><b>' + esc(L('cc_dis_title',
        'This line says one thing in its words and another in its code')) + '</b></p>' +
        '<p class="sub" style="margin:0 0 2px">' + esc(fmt(L('cc_dis_words',
          'The words point at {heading}.'), { heading: wordsText })) + '</p>' +
        '<p class="sub" style="margin:0 0 4px">' + esc(fmt(L('cc_dis_code',
          'The code printed in it, {code}, names {heading}.'), { code: String(d.code || ''), heading: codeText })) + '</p>' +
        '<p class="sub" style="margin:0">' + esc(L('cc_dis_neither',
          'Neither reading is being treated as correct: the supplier may be right about the code, or the title may be marketing. Check which one the goods actually are before using the line.')) + '</p>';
    }
    host.innerHTML = body;
    host.hidden = false;
  }
  function paintAlts(answer, line) {
    var el = document.getElementById('cc-a-alts');
    if (!el) return;
    var alts = (((answer && answer.classification) || {}).alternatives || [])
      .filter(function (a) { return a && a.code && String(a.code) !== String(line.code); })
      .slice(0, 3);
    if (!alts.length) { el.hidden = true; el.innerHTML = ''; return; }
    el.innerHTML = '<p class="sub" style="margin:0 0 4px">' + esc(L('sheet_alt', 'Other published lines that also fit')) + '</p><ul>' +
      alts.map(function (a) {
        return '<li><button type="button" class="pick" data-pick="' + esc(String(a.code)) + '">' +
          '<bdi dir="ltr" style="white-space:nowrap">' + esc(String(a.code)) + '</bdi> · ' +
          bdi(String(a.duty || '')) + ' · ' + bdi(String(a.vat || '')) + '</button></li>';
      }).join('') + '</ul>' +
      '<p class="sub" style="margin:6px 0 0">' + esc(L('sheet_alt_note',
        "A supplier's own wording rarely maps to one line. These also fit your description; if you cannot tell which is your goods, take the list to a customs broker.")) + '</p>';
    el.hidden = false;
    Array.prototype.forEach.call(el.querySelectorAll('[data-pick]'), function (b) {
      b.addEventListener('click', function () { pickAlternative(b.getAttribute('data-pick')); });
    });
  }
  function drawAnswerSheet() {
    var el = document.getElementById('cc-a-sheet');
    var answer = pendingMoney && pendingMoney.answer;
    if (!el || !answer || !answer.line) return;
    el.innerHTML = classifySheet(answer, answer.line);
    Array.prototype.forEach.call(el.querySelectorAll('[data-medical]'), function (b) {
      b.addEventListener('click', function () { answerSpecialUse(b.getAttribute('data-medical')); });
    });
    Array.prototype.forEach.call(el.querySelectorAll('[data-su-undo]'), function (b) {
      b.addEventListener('click', function () { answerSpecialUse(null); });
    });
    // The single external alternatives panel owns its own pick buttons.
  }
  /* A line the reader picked from the fitting list. It is read as a code, so the engine
     answers with the line's own priced estimate and nothing is guessed: the value they
     already entered travels with it, and the money is printed without a confirmation
     because the reader has just made the choice the page would not make for them. */
  function pickAlternative(code) {
    var picked = String(code || '').trim();
    if (!picked) return;
    askClear();
    if (askEl) askEl.value = picked;
    if (search) search.value = picked;
    askSay(L('ask_reading', 'Reading it\u2026'), 'reading');
    var seq = ++askSeq;
    var market = marketGen;
    var amounts = String(mode).toUpperCase() === 'EG' ? askAmounts() : { ok: true, value: {} };
    if (!amounts.ok) { invalidateMoney(L('bad_number', '')); return; }
    askPost({ input: picked, kind: 'code', jurisdiction: mode, value: amounts.value }, seq, null, market);
  }
  function answerSpecialUse(value) {
    if (!specialUse || !specialUse.code) return;
    /* The answer is recorded against the candidate and nothing else moves. What
       the reader says about their product is not evidence for the rate the other
       line carries, so it cannot become the applied rate by being given. */
    specialUse.answer = value || null;
    drawAnswerSheet();
    renderSpecial(specialUseCandidate(pendingMoney && pendingMoney.answer, pendingMoney && pendingMoney.answer && pendingMoney.answer.line));
    renderCardSpecial(cardSrc && cardSrc.row);
    askSay('', '');
  }
  /* The candidate, in its own block outside the confirmation, so it stays on
     screen after the reader accepts the ordinary line. It names the line, the
     rates published on it, what the line needs, and where the decision goes. */
  /* One builder for the candidate block, used by the answer panel and by the
     card, so the two can never say different things. */
  function specialHtml(candidate, typed) {
    var given = specialUse && String(specialUse.code) === String(candidate.code) ? specialUse.answer : null;
    var rate = [];
    if (!typed) {
      if (candidate.duty) rate.push(esc(L('comp_duty', 'Import duty')) + ' ' + bdi(candidate.duty));
      if (candidate.vat) rate.push(esc(L('comp_vat', 'VAT')) + ' ' + bdi(candidate.vat));
    }
    var body = typed
      ? L('su_typed_body', 'This is the line for medical use. Its rate applies only to goods that are the medical article its description names, and a code typed here is not evidence of that, so nothing is applied and the line is not added. Take the line and your documents to a customs broker.')
      : fmt(L('su_candidate_body', 'That line carries those rates only for goods that are the medical article its description names. Your answer is what you told us about the product, not evidence of it, so the rate is not applied and nothing from this line goes into the worksheet.'), { code: candidate.code });
    var html = '<h4 style="margin:0 0 6px;font-size:13px">' + esc(L('su_candidate_title', 'Conditional candidate, not applied')) + '</h4>' +
      '<div class="sheet-block">' +
        '<div><bdi dir="ltr" style="white-space:nowrap">' + esc(candidate.code) + '</bdi></div>' +
        (candidate.desc
          ? '<div class="sub" style="margin-top:4px"' + (isArabic(candidate.desc) ? ' dir="rtl" lang="ar"' : '') + '>' + esc(latinDigits(candidate.desc)) + '</div>'
          : '') +
        '<p style="margin:8px 0 0">' + esc(body) + '</p>' +
        '<p style="margin:6px 0 0">' + esc(L('su_needs', 'What the line needs: documents that show the goods are the article the description names. This page does not check them, and the customs officer decides whether they are enough.')) + '</p>' +
        '<p style="margin:6px 0 0">' + esc(typed
          ? L('su_broker_typed', 'Take the line and your documents to a customs broker, or read the ordinary line for the same goods instead.')
          : L('su_broker', 'Take the line and your documents to a customs broker, or import under the ordinary line above.')) + '</p>' +
        (rate.length
          ? '<p class="sub" style="margin:8px 0 0">' + esc(L('su_published_prefix', 'Published on that line, not applied:')) + ' ' + rate.join(esc(' \u00b7 ')) + '</p>'
          : '');
    if (typed) {
      html += '<div class="sheet-question" style="margin-top:10px"><h5>' + esc(L('ask_medical', 'Does the product say it is for medical use?')) + '</h5>' +
        (given
          ? '<p class="sub" style="margin:6px 0 0">' + esc(L('su_typed_answered', 'Your answer is kept as what you told us about the product, not as proof. The line is still not added.')) + ' <button type="button" class="btn ghost small" data-su-undo="1">' + esc(L('su_undo', 'Change this answer')) + '</button></p>'
          : '<p><button type="button" class="btn small" data-medical="yes">' + esc(L('ask_medical_yes', 'Yes, it says medical use')) + '</button> ' +
            '<button type="button" class="btn ghost small" data-medical="no">' + esc(L('ask_medical_no', 'No, it is ordinary use')) + '</button> ' +
            '<button type="button" class="btn ghost small" data-medical="unsure">' + esc(L('ask_medical_unsure', 'I do not know')) + '</button></p>') +
        '</div>';
    }
    return html + '</div>';
  }
  function bindSpecialButtons(el) {
    Array.prototype.forEach.call(el.querySelectorAll('[data-medical]'), function (b) {
      b.addEventListener('click', function () { answerSpecialUse(b.getAttribute('data-medical')); });
    });
    Array.prototype.forEach.call(el.querySelectorAll('[data-su-undo]'), function (b) {
      b.addEventListener('click', function () { answerSpecialUse(null); });
    });
  }
  function renderSpecial(candidate) {
    var el = document.getElementById('cc-a-special');
    if (!el) return;
    /* Nothing is shown before the reader answers: a zero-duty alternative on
       screen while the question is open is an offer, however it is ordered.
       The block appears once an answer is recorded, or straight away when the
       reading itself is the special-use line and there is no question to ask. */
    var answered = !!(specialUse && specialUse.answer);
    if (!candidate || (!candidate.applied && !answered)) { el.hidden = true; el.innerHTML = ''; return; }
    el.innerHTML = specialHtml(candidate, false);
    bindSpecialButtons(el);
    el.hidden = false;
  }
  /* The same block on the rate card, for a special-use line typed in the code
     box. It is not shown when the card came from an answer: that path has its
     own block in the answer panel. */
  function renderCardSpecial(row) {
    var el = document.getElementById('cc-r-special');
    if (!el) return;
    if (!row || searchFromAnswer || !specialUseLine(row)) { el.hidden = true; el.innerHTML = ''; return; }
    el.innerHTML = specialHtml({ code: String(row.national_code || ''), duty: '', vat: '', desc: row.label_ar || '', applied: false }, true);
    bindSpecialButtons(el);
    el.hidden = false;
  }
  function showMoney(answer) {
    if (confirmBox) confirmBox.hidden = true;
    askMoney(answer);
    var excl = (answer && answer.excludes) || [];
    if (exclBox) {
      exclBox.hidden = !excl.length;
      if (excl.length) {
        exclList.innerHTML = '';
        excl.forEach(function (x) {
          var li = document.createElement('li');
          li.textContent = exclText(x);
          exclList.appendChild(li);
        });
      }
    }
    if (askCovers) askCovers.textContent = LANG === 'ar' ? '' : (answer.covers || '');
  }
  /* The engine's sentence is English. On the Arabic page it was the one line
     that said what the border takes, printed untranslated: "Line 6109100000:
     Import duty (ضريبة الوارد) 40%, VAT (ضريبة قيمه مضافه) 14%". Built here from
     the same parts the English sentence is built from. */
  function arRateHeadline(answer, line) {
    var code = String((line && line.code) || '');
    var parts = ((answer.rates && answer.rates.parts) || []).filter(function (p) { return p.applied; });
    var head = esc('البند ') + '<bdi dir="ltr" style="white-space:nowrap">' + esc(code) + '</bdi>';
    if (!parts.length) return head + esc('. مفيش سعر عليه ينفع كنسبة من القيمة.');
    var items = parts.map(function (p) {
      var name = p.category_en === 'Import duty' ? L('comp_duty', 'Import duty')
        : p.category_en === 'VAT' ? L('comp_vat', 'VAT')
        : (p.label_ar || p.category_en || '');
      var rate = p.percent == null ? String(p.rate_text || '') : String(p.percent) + '%';
      return esc(arSpelling(name)) + ' ' + bdi(rate);
    });
    return head + esc(': ') + items.join(esc('، ')) + '.';
  }
  /* A code the reader cannot read is not a choice they can confirm. Before the
     line is used, the page says what the reading rests on: what the published
     tariff confirms, what we assumed to get there, what is still missing, and
     what only a person or a declaration can settle. The reader is agreeing to a
     set of facts, not to a number they have no way to check. */
  /* What the reader's own words already said, kept as hints and never as facts.
     "from China" is where the goods may ship from, not a verified origin, and
     "40 dollars" is not a customs value until an invoice, freight and insurance
     are given. Both are shown so the reader sees we heard them, and labelled so
     neither is read as a confirmed input. */
  var PLACES = {
    'china': 'China', 'chinese': 'China', 'turkey': 'Turkey', 'turkish': 'Turkey',
    'india': 'India', 'indian': 'India', 'germany': 'Germany', 'german': 'Germany',
    'usa': 'United States', 'us': 'United States', 'america': 'United States', 'american': 'United States',
    'italy': 'Italy', 'italian': 'Italy', 'uae': 'United Arab Emirates', 'emirates': 'United Arab Emirates',
    'saudi': 'Saudi Arabia', 'egypt': 'Egypt', 'egyptian': 'Egypt', 'vietnam': 'Vietnam',
    'poland': 'Poland', 'spain': 'Spain', 'france': 'France', 'uk': 'United Kingdom',
    'japan': 'Japan', 'korea': 'South Korea', 'taiwan': 'Taiwan', 'morocco': 'Morocco',
    'الصين': 'الصين', 'تركيا': 'تركيا', 'الهند': 'الهند', 'ألمانيا': 'ألمانيا', 'امريكا': 'أمريكا',
    'أمريكا': 'أمريكا', 'إيطاليا': 'إيطاليا', 'ايطاليا': 'إيطاليا', 'الإمارات': 'الإمارات',
    'السعودية': 'السعودية', 'مصر': 'مصر', 'فيتنام': 'فيتنام', 'بولندا': 'بولندا',
    'إسبانيا': 'إسبانيا', 'فرنسا': 'فرنسا', 'بريطانيا': 'بريطانيا', 'اليابان': 'اليابان',
    'كوريا': 'كوريا', 'تايوان': 'تايوان', 'المغرب': 'المغرب'
  };
  var MONEY = /([0-9][0-9.,]*)\s*(dollars?|usd|\$|euros?|eur|pounds?|gbp|yuan|rmb|dirhams?|ريال|درهم|دولار|يورو|جنيه|جنية)/i;
  function detectHints(text) {
    var out = { places: [], amount: null };
    var raw = String(text || '');
    var low = raw.toLowerCase();
    Object.keys(PLACES).forEach(function (k) {
      if (out.places.indexOf(PLACES[k]) === -1 &&
          new RegExp('(^|[^\\p{L}])' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^\\p{L}]|$)', 'iu').test(low)) {
        out.places.push(PLACES[k]);
      }
    });
    var m = MONEY.exec(raw);
    if (m) out.amount = m[0].trim();
    return out;
  }
  /* ---- special use: a claim about the product, never a rate ----------------
     A published line can turn on what the goods are for ("for medical uses"),
     and such a line carries its own rate. What the reader says about their own
     product is a claim, not evidence that the goods are the article the
     description names. So the page keeps that line as a conditional candidate:
     it names the line and the rates published on it, says what the line needs,
     and applies nothing, prices nothing and adds nothing from the answer alone.
     The state lives here, in the page, so no button and no re-render can turn
     the answer into the applied rate. */
  var specialUse = { answer: null, code: null, text: '', fromWords: false };
  function specialUseLine(line) {
    /* The distinction comes from the authority's own Arabic in the published
       description, not from an English gloss of it: «طبي» and its forms are the
       words the schedule uses. A store row carries it in label_ar. */
    return /طبي/.test(String((line && (line.description_ar || line.description || line.label_ar || line.ar)) || ''));
  }
  function specialUseCandidate(answer, line) {
    var parts = ((answer && answer.rates && answer.rates.parts) || []).filter(function (p) { return p.applied; });
    function rateOf(component) {
      var p = parts.filter(function (x) { return x.component === component; })[0] || {};
      if (p.percent != null) return String(p.percent) + '%';
      return String(p.rate_text || '');
    }
    /* The line the reading settled on, when that line itself turns on special
       use: it is the candidate, and there is no ordinary line here to accept. */
    if (specialUseLine(line)) {
      return { code: String((line && line.code) || ''), duty: rateOf('duty'), vat: rateOf('vat'),
               desc: (line && (line.description_ar || line.description)) || '', applied: true };
    }
    /* Otherwise the special-use line standing beside the one that was read. */
    var alt = (((answer && answer.classification) || {}).alternatives || []).filter(function (a) {
      return a.code !== (line && line.code) && specialUseLine(a);
    })[0];
    if (!alt) return null;
    return { code: String(alt.code || ''), duty: String(alt.duty || ''), vat: String(alt.vat || ''),
             desc: alt.description_ar || alt.description || '', applied: false };
  }
  function specialUseText(candidate, given) {
    if (candidate.applied) {
      return fmt(L('su_applied_body', 'This reading points to {code} because your words said the goods are for medical use. That is your claim about the product, not evidence that it is the article the line describes, so the rate is not applied and nothing is added. Describe the product again without that claim, or take the line and your documents to a customs broker.'), { code: candidate.code });
    }
    if (!given) return '';
    if (given === 'yes') return L('su_answered_yes', 'You said the product is for medical use. That is kept here as your description of the product, not as proof, so the rate shown above is still the ordinary one.');
    if (given === 'no') return L('su_answered_no', 'You said it is ordinary use, so the medical line is set aside. Nothing above changed.');
    return L('su_answered_unsure', 'No answer recorded. The medical line stays a candidate until someone can show the goods are the article it describes.');
  }
  /* What was read from a link, printed before anything that rests on it.
     A reader who pasted a product link is owed the page that was read, what it
     said, and what it did not say: a page that prints no price is the common
     case, and it is the reason no amount is worked out from the link. Every
     sentence here is this page's own; the API's English copy is never echoed. */
  var READ_RUNG = {
    plain: 'read_source_plain',
    reader: 'read_source_reader',
    browser: 'read_source_browser'
  };
  function readSheetBlock(read) {
    if (!read || read.kind !== 'link') return '';
    var title = String(read.title || '').trim();
    var url = String(read.url || '').trim();
    if (!title && !url) return '';
    var lines = [];
    if (title) lines.push('<bdi dir="ltr" style="white-space:nowrap">' + esc(title) + '</bdi>');
    if (read.brand) lines.push(esc(fmt(L('read_brand', 'Brand on the page: {brand}'), { brand: String(read.brand) })));
    if (read.price && read.price.as_printed) {
      var printed = String(read.price.as_printed);
      var cur = String(read.price.currency || '');
      if (cur && cur !== 'EGP') {
        lines.push(esc(fmt(L('read_price_other', 'The page printed {price}, which is not in EGP, so no customs value was taken from it.'), { price: printed })));
      } else {
        lines.push(esc(fmt(L('read_price', 'The page printed {price}, used as the invoice value.'), { price: printed })));
      }
    } else {
      lines.push(esc(L('read_price_none', 'The page printed no price, so no customs value was taken from it.')));
    }
    var rung = ((read.tried || [])[0] || {}).rung;
    var sourceKey = READ_RUNG[rung] || 'read_source_plain';
    lines.push(esc(L(sourceKey, 'Read from the page by this site, not from a search result.')));
    if (read.at) {
      var when = new Date(String(read.at));
      if (!isNaN(when.getTime())) {
        var stamp = when.toLocaleString(LANG === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
        lines.push(esc(fmt(L('read_when', 'Read {when}.'), { when: stamp })));
      }
    }
    if (url) {
      lines.push('<a class="textlink" href="' + esc(url) + '" rel="noopener">' + esc(L('read_url', 'The page itself')) + ' ↗</a>');
    }
    lines.push(esc(L('read_check', 'This is what the line was worked out from. If the title is not your item, paste the title from the page and it will be read again.')));
    return '<div class="sheet-block"><h5>' + esc(L('read_title', 'What was read from the page')) + '</h5><div>' +
      lines.join('<br>') + '</div></div>';
  }

  function classifySheet(answer, line) {
    var cls = (answer && answer.classification) || {};
    var parts = ((answer.rates && answer.rates.parts) || []).filter(function (p) { return p.applied; });
    var store = storeFor(mode);
    var market = store ? (LANG === 'ar' ? store.name_ar : store.name_en) : mode;
    var rows = [];

    /* 0. What was read from the link, before anything that rests on it. */
    var readBlockHtml = readSheetBlock(answer && answer.read);
    if (readBlockHtml) rows.push(readBlockHtml);

    /* 1. What the published tariff confirms. */
    var tariff = [];
    tariff.push('<bdi dir="ltr" style="white-space:nowrap">' + esc(String(line.code || '')) + '</bdi>' +
      (line.description_ar ? ' · <span dir="rtl" lang="ar">' + esc(latinDigits(line.description_ar)) + '</span>' : ''));
    if (parts.length) {
      tariff.push(parts.map(function (p) {
        var name = LANG === 'ar' ? (p.label_ar || p.category_en || '') : (p.category_en || '');
        var rate = p.percent == null ? String(p.rate_text || '') : String(p.percent) + '%';
        return esc(arSpelling(name)) + ' ' + bdi(rate);
      }).join(esc(' · ')));
    }
    tariff.push(esc(market) + ' · ' + esc(L('r_eff_store', 'Effective from')) + ' ' +
      '<bdi dir="ltr" style="white-space:nowrap">' + esc(String(line.effective_from || '')) + '</bdi>');
    rows.push('<div class="sheet-block"><h5>' + esc(L('sheet_tariff', 'From the published tariff')) + '</h5><div>' + tariff.join('<br>') + '</div></div>');

    /* 2. What the words already said, as hints, and what we assumed. */
    var values = askAmounts().value;
    var hints = detectHints(String((askEl && askEl.value) || ''));
    var said = [];
    /* Each hint is built as HTML so a Latin amount stays left-to-right inside an
       Arabic sentence: "40 dollars" printed through an RTL run came out as
       "dollars 40". */
    function fill(tpl, key, value) {
      var bits = String(tpl).split(key);
      return esc(bits[0]) + '<bdi dir="ltr" style="white-space:nowrap">' + esc(String(value)) + '</bdi>' +
        esc(bits.slice(1).join(key));
    }
    hints.places.forEach(function (p) {
      said.push(fill(L('hint_origin', '{place} — mentioned as where it comes from. That is a hint, not a verified origin, and no agreement rate applies until the origin is evidenced.'), '{place}', p));
    });
    if (hints.amount) {
      said.push(fill(L('hint_money', '{amount} — mentioned in your words. That is not a customs value: the value comes from the invoice, freight and insurance you enter.'), '{amount}', hints.amount));
    }
    if (said.length) {
      rows.push('<div class="sheet-block"><h5>' + esc(L('sheet_mentioned', 'What you mentioned')) + '</h5><ul>' +
        said.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul></div>');
    }

    /* 3. What we assumed to get there. */
    var assumed = [L('assume_words', 'The line was read from your words, not from a code you chose.')];
    if (!(Number(values.invoice) > 0) && !(Number(values.freight) > 0) && !(Number(values.insurance) > 0)) {
      assumed.push(L('assume_value', 'No invoice, freight or insurance was given, so no amount is worked out yet.'));
    }
    if (!hints.places.length) {
      assumed.push(L('assume_origin', 'No origin was given, so the ordinary rate is shown; an agreement rate may be lower.'));
    }
    assumed.push(L('pref_needs_proof', 'A preferential rate needs evidence of origin before it applies; until then the ordinary rate is the one shown.'));
    rows.push('<div class="sheet-block"><h5>' + esc(L('sheet_assumed', 'What we assumed')) + '</h5><ul>' +
      assumed.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>');

    /* 3. What is still missing. */
    var missing = [];
    if (!(Number(values.invoice) > 0)) missing.push(L('s_cif', 'Customs value'));
    var needs = [];
    /* A missing fact is named in the words the reader can act on. "engine_capacity_cc"
       is the store's key, not a sentence, and a charge banded by engine capacity has no
       field on this page to fill: the box takes it in words, so the list says so. */
    /* A capacity the sentence already carried is not missing, so the list must not
       ask for it. Only a line where nothing said how big the engine is gets the ask. */
    var ccRead = Number(answer.engine_capacity_cc) > 0;
    function needWords(k) {
      if (k !== 'engine_capacity_cc') return inputWords(k);
      return ccRead ? null : L('comp_needs_cc_how', 'Add the engine size to the box, for example 1600cc, and this charge can be worked out.');
    }
    ((answer.estimate && answer.estimate.components) || []).forEach(function (c) {
      (c.requires_input || []).forEach(function (k) {
        var w = needWords(k);
        if (w && needs.indexOf(w) === -1) needs.push(w);
      });
      if (c.needs) {
        var w2 = /engine capacity|engine size/i.test(String(c.needs)) ? needWords('engine_capacity_cc') : String(c.needs);
        if (w2 && needs.indexOf(w2) === -1) needs.push(w2);
      }
    });
    parts.forEach(function (p) {
      if (p.percent != null || !p.rate_text) return;
      var w = p.needs && /engine capacity|engine size/i.test(String(p.needs))
        ? needWords('engine_capacity_cc')
        : (p.needs || p.rate_text);
      if (w && needs.indexOf(w) === -1) needs.push(w);
    });
    rows.push('<div class="sheet-block"><h5>' + esc(L('sheet_missing', 'What is still missing')) + '</h5>' +
      (missing.length || needs.length
        ? '<ul>' + missing.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') +
          needs.map(function (x) { return '<li>' + esc(String(x)) + '</li>'; }).join('') + '</ul>'
        : '<p>' + esc(L('sheet_none', 'Nothing in this reading is still open.')) + '</p>') + '</div>');

    /* 4. What this page cannot price, so the coverage is visible even before any
       amount is worked out. The engine names these four; they are its words,
       mapped once in EXCL. */
    var notCovered = Object.keys(EXCL).map(function (k) { return exclText(k); });
    rows.push('<div class="sheet-block"><h5>' + esc(L('sheet_notcovered', 'Not covered here')) + '</h5><ul>' +
      notCovered.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>');

    /* 5. What needs a person. */
    var expert = [L('expert_opinion', 'This is a reading of your description, not a classification opinion. The declaration and the customs officer decide the duty.')];
    var alts = (cls.alternatives || []).filter(function (a) { return a.code !== line.code; }).slice(0, 3);
    var differ = alts.some(function (a) { return String(a.duty) !== String((parts[0] || {}).rate_text || ''); });
    /* The one question worth asking is the one the published descriptions
       themselves turn on: if a line's own text says "for medical use", asking
       about that is a grounded distinction, not a guess. The answer is kept as
       a claim about the product and never as a reason to re-read the box: the
       candidate line and its rates are named beside the question, and nothing
       on that line is applied by answering. */
    var candidate = specialUseCandidate(answer, line);
    if (differ) {
      /* The words fit more than one line and the lines carry different rates, so
         this is not something the page can settle. It says so, keeps the list,
         and sends the reader to a broker rather than asking them to pick. */
      expert.push(L('sheet_ambiguous', 'These words fit more than one published line at different rates. The closest is shown, and the others are listed. If you cannot tell which one is your item, take this list to a customs broker rather than choosing here.'));
    }
    if (candidate && !candidate.applied) {
      /* A fact about the product the reader can answer from the box, not a code
         they are asked to confirm. */
      var given = specialUse && String(specialUse.code) === String(candidate.code) ? specialUse.answer : null;
      var q = '<div class="sheet-block sheet-question"><h5>' + esc(L('ask_medical', 'Does the product say it is for medical use?')) + '</h5>' +
        '<p><button type="button" class="btn small" data-medical="yes">' + esc(L('ask_medical_yes', 'Yes, it says medical use')) + '</button> ' +
        '<button type="button" class="btn ghost small" data-medical="no">' + esc(L('ask_medical_no', 'No, it is ordinary use')) + '</button> ' +
        '<button type="button" class="btn ghost small" data-medical="unsure">' + esc(L('ask_medical_unsure', 'I do not know')) + '</button></p>';
      if (given) {
        q += '<p class="sub" style="margin:6px 0 0">' + esc(specialUseText(candidate, given)) + ' ' +
          '<button type="button" class="btn ghost small" data-su-undo="1">' + esc(L('su_undo', 'Change this answer')) + '</button></p>';
      }
      q += '</div>';
      rows.push(q);
    }
    // Alternatives remain visible in the single external paintAlts panel,
    // including while confirmation is pending. Keep the expert explanation
    // here, not a second identical set of buttons and heading.
    rows.push('<div class="sheet-block"><h5>' + esc(L('sheet_expert', 'Needs expert confirmation')) + '</h5><ul>' +
      expert.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>');

    return '<h4 style="margin:0 0 8px">' + esc(L('sheet_title', 'What this reading rests on')) + '</h4>' +
      '<div class="sheet-blocks">' + rows.join('') + '</div>';
  }
  /* Only a local dictionary sentence is rendered; never echo raw API copy. */
  function failureSentence(err) {
    var code = String((err && err.code) || '');
    if (code === 'invalid_code') return L('ask_invalid_code', 'That tariff code is not valid. Check its digits and try again.');
    if (code === 'chapter_missing') return L('ask_chapter_unavailable', 'The chapter for that code could not be loaded. No rate was substituted.');
    if (code === 'code_not_found') return L('not_found', 'That code is not in the loaded chapter. No rate is substituted for it.');
    if (code === 'reader_unavailable') return L('ask_reader_unavailable', 'The product reader did not load, so this sentence was not read. Try again.');
    if (code === 'image_not_read') {
      var cause = String((err && err.cause) || '');
      if (cause === 'invalid_image') return L('ask_photo_bad', 'That file is not an image this page can read. Use a JPEG, PNG or WebP photograph of 2 MiB or less, or describe the product in words.');
      if (cause === 'not_a_product') return L('ask_photo_none', 'The photograph did not show a product, so no line was searched. Describe it in words.');
      return L('ask_photo_off', 'Photo reading is not available right now. Try describing the product in words.');
    }
    return L('ask_read_failed', 'This request could not be read. Check the input, or search by code below.');
  }
  var askSeq = 0;
  /* The agreement the reader named with the origin control. It travels with every quote
     from here on, because a reader who picks an agreement is asking for that agreement's
     rate; the route prices the row it names and says in the answer that it did. */
  var chosenTreatment = '';
  /* The panel above the card prints the ordinary rate, its scope and its citation. It is the
     first thing a reader sees, so a named agreement has to change it too or the page answers
     twice. The panel's own values are kept so "No agreement" can put them back. */
  var cardOriginal = null;
  /* Any change to what an answer was worked out from cancels it. The request in
     flight is dropped (the sequence moves), the money on screen goes, and
     nothing is shown again until it is recomputed from the current inputs. A
     refused value is a change too: the warning sits alone instead of under an
     estimate that no longer matches what is in the boxes. */
  function invalidateMoney(message, state) {
    // Preserve only an active reprice of the same bound line. All other
    // invalidations terminate the prior Add intent.
    if (!(state === 'reading' && repriceGate && pendingAddMatches())) cancelPendingAdd();
    clearCandidateNote();
    clearAnswerDetails();
    askSeq += 1;
    pendingMoney = null;
    cardAnswer = null;
    moneyOnScreen = false;
    /* Nothing is on screen for the last reading, so the candidate goes with it.
       The answer given to the special-use question is kept by its own words and
       comes back with the same reading; it is never carried onto another one. */
    if (specialUse) specialUse.fromWords = false;
    renderSpecial(null);
    if (confirmBox) confirmBox.hidden = true;
    if (askList) askList.innerHTML = '';
    if (askCovers) askCovers.textContent = '';
    if (exclBox) { exclBox.hidden = true; if (exclList) exclList.innerHTML = ''; }
    if (askHead) askHead.hidden = true;
    if (askBox) askBox.hidden = true;
    if (askStatus && askStatus.getAttribute('data-state') === 'reading') askSay('', '');
    if (message) {
      /* #cc-answer-status lives inside #cc-answer, so writing the sentence after
         hiding the panel put it in a hidden element: the page said nothing while
         looking like it had. The panel comes back for the sentence alone. */
      if (askBox) askBox.hidden = false;
      askSay(message, state || 'warn');
    }
  }
  /* The markets whose engine reads a description and answers with the rate their own schedule
     prints. Kept beside the ask path because it is a property of the engine, not of the copy. */
  var WORDS_MARKETS = ['GB', 'CA', 'AU'];
  /* The sentence for a market whose engine cannot read words names the markets that can, and it
     is built from that list rather than written by hand: "read for Egypt only" was true when it
     was written and became false as each market gained the engine, and a reader in one market
     being told words are another market's business is how a page loses trust. */
  function wordsMarketNames() {
    return ['EG'].concat(WORDS_MARKETS).map(function (code) {
      var s = storeFor(code);
      if (!s) return code;
      return LANG === 'ar' ? (s.name_ar || code) : (s.name_en || code);
    });
  }
  function listJoin(names) {
    if (names.length <= 1) return names.join('');
    var head = names.slice(0, -1).join(LANG === 'ar' ? '، ' : ', ');
    return head + (LANG === 'ar' ? ' و' : ' and ') + names[names.length - 1];
  }
  /* The Egypt paragraph is written in the HTML by the build, in the page's own language; it is
     kept here so switching markets away and back restores the exact sentence. */
  var privacyDefault = (document.getElementById('cc-ask-privacy') || {}).textContent || '';

  function emptyAskCopy() {
    var copy = {
      en: 'Enter a tariff code, product link or description first.',
      ar: 'اكتب كود التعريفة أو رابط المنتج أو وصفه الأول.',
      de: 'Geben Sie zuerst einen Tarifcode, Produktlink oder eine Beschreibung ein.',
      es: 'Introduzca primero un código arancelario, un enlace o una descripción del producto.',
      fr: 'Saisissez d’abord un code tarifaire, un lien ou une description du produit.',
      hi: 'पहले टैरिफ कोड, उत्पाद लिंक या विवरण दर्ज करें।',
      ru: 'Сначала введите тарифный код, ссылку или описание товара.',
      'zh-hans': '请先输入税则编码、商品链接或描述。'
    };
    return copy[document.documentElement.lang] || copy.en;
  }
  function askSubmit(inputOverride, stamp) {
    if (!askEl) return;
    if (stamp && (repriceGate !== stamp || stamp.market !== marketGen)) return;
    if (stamp && stamp.row !== selected) {
      cancelPendingAdd();
      repriceGate = null; syncActions(); askSay('', ''); return;
    }
    if (!stamp) clearLine();

    /* A re-price passes the code of the line already settled, so the same engine
       prices the same line against the new amounts without reading the description
       again. The description is read when the reader asks, and only then. */
    /* Only a string is an input to price. Anything else (a click event reaching
       here by mistake) falls back to what is in the box. */
    var text = String(typeof inputOverride === 'string' ? inputOverride : (askEl.value || '')).trim();
    if (!text) { invalidateMoney(emptyAskCopy(), 'warn'); if (askEl.focus) askEl.focus(); return; }
    /* A link is not a description. Until now a pasted product link was scored as if its URL were
       words: the page showed "You typed: https://..." and answered from the words in the address,
       while the route could read the page itself and was never asked to. A link goes to the route
       with kind 'link', which fetches the page and classifies what it says. The page cannot fetch
       another site from the browser, so this is one of the few paths that has to stay on the route. */
    /* One box for the goods, and a code is a way of naming the goods. A code typed here goes down
       the same lookup the separate search box used - same list, same status, same keyboard-free
       path - so folding the two boxes together did not change what a code does, only where it is
       typed. Four digits is the shortest thing a reader can type and still mean a heading. */
    /* A code typed in Arabic-Indic digits is the same code. Before this it was stripped
       to nothing by the ASCII test and fell through to the description path, so a
       reader who typed ٨٧٠٢٢٠٠٠١٠ was told their code "was read as a product". The
       digits are normalised first, and only then tested. */
    var digitsOnly = lookupCode(text);
    if (digitsOnly && digitsOnly.length >= 4 && digitsOnly.length <= 10) {
      /* The card below is filled by the lookup itself, so nothing is hidden here: hiding the
         answer card would hide the card the code is about to fill. */
      if (search) search.value = digitsOnly;
      /* A code with amounts entered is a price, not a lookup. The store card prints the
         published rate and never the charges, so sending this to lookupStore left the
         worksheet showing customs values and no duty, and pressing Read it again re-read
         the same card and printed nothing. The engine prices a code exactly as it prices a
         sentence, and the value travels with it, so that is the door it goes through. */
      var codeAmounts = String(mode).toUpperCase() === 'EG' ? askAmounts() : { ok: true, value: {} };
      /* An amount that cannot be read stops here. It used to fall through to the
         store card, which left the card above printing the previous total while the
         value box underneath read 0.00: two customs values on one screen, and nothing
         said about the box that could not be read. The refusal names the field and
         takes the old total off the screen. */
      if (!codeAmounts.ok) { invalidateMoney(badAmountMessage(codeAmounts.bad), 'warn'); return; }
      if (Number(codeAmounts.value.invoice) > 0 || stamp) {
        if (askBox) askBox.hidden = false;
        askSay(L('ask_reading', 'Reading it\u2026'), 'reading');
        var cseq = ++askSeq;
        var cmarket = marketGen;
        /* The stamp is passed on, not dropped. It is what tells askPost that this answer
           must be for the line the card has settled; handing the guard a null let any
           answer through, which is a guard that is not guarding. */
        askPost({ input: digitsOnly, kind: 'code', jurisdiction: mode, value: codeAmounts.value }, cseq, stamp || null, cmarket);
        return;
      }
      lookupStore(true);
      return;
    }
    // Numeric-looking but malformed input is not a product description.
    if (/[0-9\u0660-\u0669\u06F0-\u06F9]/.test(text) && /^[0-9\u0660-\u0669\u06F0-\u06F9.\s\/-]+$/.test(text)) {
      invalidateMoney(L('ask_invalid_code', 'That tariff code is not valid. Check its digits and try again.'), 'warn');
      return;
    }
    if (/^https?:\/\/\S+$/i.test(text)) {
      askClear();
      askSay(L('ask_reading', 'Reading it\u2026'), 'reading');
      var lseq = ++askSeq;
      var lmarket = marketGen;
      var lamounts = String(mode).toUpperCase() === 'EG' ? askAmounts() : { ok: true, value: {} };
      if (!lamounts.ok) { invalidateMoney(L('bad_number', '')); return; }
      askPost({
        input: text,
        kind: 'link',
        jurisdiction: mode,
        value: lamounts.value
      }, lseq, null, lmarket);
      return;
    }
    /* The box is on every country and outside Egypt it did nothing: the request
       went to an engine that prices Egypt only and the reader got a sentence
       about typing a code. A code now reads that market's own store, and words
       say plainly that descriptions are read for Egypt only. */
    if (String(mode).toUpperCase() !== 'EG') {
      var typedDigits = lookupCode(text);
      var other = storeFor(mode);
      var country = other ? (LANG === 'ar' ? other.name_ar : other.name_en) : mode;
      if (/^[0-9]{6,10}$/.test(typedDigits)) {
        if (search) search.value = typedDigits;
        if (askHead) askHead.hidden = true;
        if (askBox) askBox.hidden = true;
        askSay(fmt(L('ask_other_code', ''), { country: country }), 'ok');
        lookupStore(true);
        return;
      }
      /* The markets that read words in the engine: the United Kingdom, Canada and Australia,
         each from its own headings and its own chapters. Their answer is the rate the line
         publishes and no total, because the taxes they add at import vary by place, so nothing
         here needs an amount or a currency. A market the engine cannot read words in says which
         markets can, built from WORDS_MARKETS rather than written by hand. */
      if (WORDS_MARKETS.indexOf(String(mode).toUpperCase()) !== -1) {
        askClear();
        askSay(L('ask_reading', 'Reading it\u2026'), 'reading');
        var wseq = ++askSeq;
        var wmarket = marketGen;
        askEstimate({ input: text, kind: 'text', jurisdiction: mode }).then(function (j) {
          if (wseq !== askSeq || wmarket !== marketGen) return;
          if (j && j.ok) { askRender(j, false); return; }
          var werr = (j && j.error) || {};
          if (askBox) askBox.hidden = false;
          askClear();
          if (werr.code === 'no_match' || werr.code === 'empty' || werr.code === 'too_long') {
            clearLine();
            invalidateMoney(L('ask_noanswer', '')); return;
          }
          clearLine();
          invalidateMoney(failureSentence(werr));
        }).catch(function () {
          if (wseq !== askSeq || wmarket !== marketGen) return;
          clearLine(); invalidateMoney(L('ask_offline', ''));
        });
        return;
      }
      invalidateMoney(fmt(L('ask_other_words', ''), { country: country, words: listJoin(wordsMarketNames()) }));
      return;
    }
    /* A foreign value with no rate is not sent: the answer would have to guess,
       and this page does not guess. Read the rate first, then ask again. */
    if (fx.base !== 'EGP' && !(fx.rate > 0)) {
      askSay(L('fx_reading', 'Reading the rate\u2026'), 'reading');
      fxLoad(fx.base, function () {
        if (fx.rate > 0) { askSubmit(inputOverride, stamp); return; }
        invalidateMoney(L('fx_fail', 'The live rate could not be read, so the value was not converted. Try again, or enter the value in EGP.'));
      });
      return;
    }
    var amounts = askAmounts();
    if (!amounts.ok) {
      invalidateMoney(L('bad_number', 'That is not a number I can use: enter an amount in digits, up to two decimals, not negative.'));
      return;
    }
    askClear();
    askSay(L('ask_reading', 'Reading it…'), 'reading');
    var seq = ++askSeq;
    var startedMarket = marketGen;
    askPost({
      input: text,
      /* The country the reader chose, not Egypt by default: a selector that
         silently falls back to Egyptian numbers for a country we cannot price
         is worse than one that says it cannot price it. */
      jurisdiction: mode,
      value: { invoice: amounts.value.invoice, freight: amounts.value.freight, insurance: amounts.value.insurance, currency: fx.base }
    }, seq, stamp, startedMarket);
  }

  /* Only text and confirmed tariff codes go to the estimate endpoint. */
  /* The reprice guard and the market it was started in belong to the caller, so
     they are passed in rather than read from a scope this function is not in. */
  /* The reader's engine, in the page. A Pages Function has 10 ms of CPU on the free plan and a
     real supplier title needs more, so the route answered some of them with a Cloudflare error
     instead of a tariff line. The page does the same work with the same modules and has no such
     budget. If anything about it fails - no module support, a shard that will not load, a market
     with no shards built - it falls back to the route, which still answers. */
  var localEngine = null, localEngineMarket = '';
  /* A failed load is retried on the next question. It used to be remembered for the rest of
     the session, so one bad moment turned every later sentence into a different answer from a
     different source. */
  function loadLocalEngine(market) {
    if (localEngine && localEngineMarket === market) return Promise.resolve(localEngine);
    return import('/lib/customs/browser-engine.mjs').then(function (mod) {
      return mod.createBrowserEngine({ origin: '', market: market }).then(function (engine) {
        localEngine = engine; localEngineMarket = market; return engine;
      });
    }).catch(function () { localEngine = null; localEngineMarket = ''; return null; });
  }
  function askViaRoute(payload) {
    return fetch('/api/customs/estimate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload)
    }).then(function (r) { return r.json(); });
  }
  /* Egypt and Australia post a description with no kind at all, so "kind is text" is not the
     test: a string that is not a tariff code is a description, whichever path sent it. A code
     stays on the route, because the code path has its own reprice guard around the answer. */
  function askIsDescription(payload) {
    if (!payload || typeof payload.input !== 'string' || !payload.input) return false;
    if (payload.kind === 'text') return true;
    if (payload.kind) return false;
    return !/^\s*\d{4,10}\s*$/.test(payload.input);
  }
  function askEstimate(payload) {
    if (!askIsDescription(payload)) return askViaRoute(payload);
    /* A description is answered here or not at all. The route cannot classify text - it answers
       no_match for every sentence - so falling through to it turned "the reader did not load"
       into "that could not be read as a product", a different claim about the same words. */
    var mode = String(payload.jurisdiction || 'EG').toUpperCase();
    return loadLocalEngine(mode).then(function (engine) {
      if (!engine) return { ok: false, error: { code: 'reader_unavailable' } };
      return engine.estimate(payload).catch(function () { return { ok: false, error: { code: 'reader_unavailable' } }; });
    });
  }
  function askPost(payload, seq, stamp, startedMarket) {
    if (chosenTreatment) payload = Object.assign({}, payload, { treatment: chosenTreatment });
    askEstimate(payload).then(function (j) {
      /* The newest question wins. A slower, older answer used to land last and
         put a stale number under a newer one. */
      if (seq !== askSeq || startedMarket !== marketGen) return;
      if (pendingAdd && !pendingAddMatches()) cancelPendingAdd();
      /* A stamp with no line on it is not a stamp. Comparing a null row against a null
         selected line passes, which is how a re-price could price a line that was no
         longer on the page. */
      if (stamp && (!stamp.row || stamp.row !== selected)) {
        cancelPendingAdd();
        repriceGate = null; syncActions(); askSay('', ''); return;
      }
      if (j && j.ok) {
        if (payload.value && typeof payload.value === 'object') {
          quoteBindings.set(j, {gen:startedMarket, market:payload.jurisdiction, treatment:String(payload.treatment || ''), value:{...payload.value}});
        }
        if (stamp && (stamp !== repriceGate || j.jurisdiction !== 'EG' || String(j.line?.code || '') !== stamp.code)) {
          clearLine(); invalidateMoney(L('ask_noanswer', '')); return;
        }
        if (stamp) {
          repriceGate = null;
        }
        askRender(j, stamp && stamp.code);
        /* After the paint, never before it: syncActions() decides whether Add is live
           by asking cardExportReady(), which needs the answer this render has just put
           on the card. Called first, it left the button disabled and the remembered
           click below landed on a disabled button, which is a no-op nobody re-checks. */
        if (stamp) syncActions();
        if (pendingAdd) {
          var replayAdd = pendingAddMatches() && cardExportReady();
          cancelPendingAdd();
          if (replayAdd) {
            addAfterReprice = true;
            try { if (addBtn) addBtn.click(); } finally { addAfterReprice = false; }
          }
        }
        return;
      }
      cancelPendingAdd();
      var err = (j && j.error) || {};
      if (askBox) askBox.hidden = false;
      askClear();
      if (err.code === 'jurisdiction_not_ready') { invalidateMoney(L('ask_country_ready', 'This country is not priced yet. Its published rates are below; the money is Egypt only for now, because only Egypt has every component a total needs.'), 'warn'); return; }
      if (err.code === 'fx_unavailable') { invalidateMoney(L('fx_fail', 'The live rate could not be read, so the value was not converted. Try again, or enter the value in EGP.'), 'warn'); return; }
      if (err.code === 'link_not_read') { clearLine(); invalidateMoney(L('ask_nolink', '')); return; }
      if (err.code === 'no_match' || err.code === 'empty' || err.code === 'too_long') {
        clearLine();
        invalidateMoney(L('ask_noanswer', '')); return;
      }
      clearLine();
      invalidateMoney(failureSentence(err));
    }).catch(function () {
      if (seq !== askSeq || startedMarket !== marketGen) return;
      cancelPendingAdd();
      clearLine(); invalidateMoney(L('ask_offline', ''));
    });
  }

  /* A value typed after the line was read has to change the answer. Without
     this the page showed the rates and waited for a second press, which reads as
     a page that cannot give a total at all. */
  var repriceTimer = null;
  var REPRICE_COPY = {
    en:'Updating the estimate for tariff line {code}. The previous total is no longer valid.',
    ar:'بنحدّث تقدير البند {code}. الإجمالي القديم ما ينفعش تستخدمه.',
    de:'Die Schätzung für Tarifposition {code} wird aktualisiert. Die bisherige Summe ist nicht mehr gültig.',
    es:'Actualizando la estimación de la partida {code}. El total previo ya no es válido.',
    fr:'Mise à jour de l’estimation pour la ligne {code}. Le total précédent n’est plus valable.',
    hi:'टैरिफ लाइन {code} का अनुमान अपडेट हो रहा है। पिछली कुल राशि अब मान्य नहीं है।',
    ru:'Обновляем расчёт для позиции {code}. Предыдущая сумма больше не действительна.',
    'zh-hans':'正在更新税目 {code} 的估算。上一次总额已失效。'
  };
  function repriceSelected() {
    if (String(mode).toUpperCase() !== 'EG') return;
    if (!selected || !bound || bound.gen !== marketGen) {
      // A new amount invalidates an in-flight estimate even before a line
      // was settled. Do not reuse a candidate the visitor has not accepted.
      if (pendingMoney || askStatus?.getAttribute('data-state') === 'reading') {
        invalidateMoney(LANG === 'ar'
          ? 'القيم اتغيّرت. اضغط «اقراها» تاني عشان البند ده يتسعّر.'
          : 'The amounts changed. Press Read it again to price this line.', 'warn');
      }
      /* The sentence at the value boxes says the same thing, because that is where the
         reader is looking when they type an amount. */
      paintSheetNote(false);
      return;
    }
    var code = String(selected.code || '');
    if (!/^[0-9]{6,10}$/.test(code) || bound.code !== code) return;
    // Never carry an unconfirmed or conditional classification into a reprice.
    if (specialUse && (specialUse.fromWords || (specialUse.code && String(specialUse.code) === code))) return;
    clearTimeout(repriceTimer);
    var stamp = {code: code, market: marketGen, row: selected};
    repriceGate = stamp;
    invalidateMoney(fmt(REPRICE_COPY[LANG] || REPRICE_COPY.en, {code: code}), 'reading');
    syncActions();
    // Keep the published-rate card visible, but prevent recording a worksheet
    // row while the server works out the new estimate for this same line.
    repriceTimer = setTimeout(function () { askSubmit(code, stamp); }, 500);
  }
  /* The worksheet's sentence under the value boxes. It promised "the charges and the
     total are worked out for Egypt" in every state, including the one where a value had
     just been typed and the charges had not been worked out at all, so a reader saw a
     promise of money over a sheet of customs values. It now says which state it is in:
     priced (nothing to say, the money is above), a value entered but the line not priced
     (press Read it again), or no value yet (the original sentence). */
  var sheetNoteEl = document.getElementById('cc-sheet-note');
  var valuePromptEl = document.getElementById('cc-value-prompt');
  var cardPromptEl = document.getElementById('cc-card-value-prompt');
  /* Whether a line is on screen at all. The prompt to enter a value is only honest when
     there is a line to price; on an empty page it would be asking for a number with
     nothing to spend it on. */
  var answerShown = false;
  /* The answer the card is showing, so an export can print the same money the reader
     sees instead of guessing from the last question asked. */
  var cardAnswer = null;
  function paintSheetNote(priced) {
    var entered = false;
    try {
      var amounts = askAmounts();
      entered = !!(amounts && amounts.ok && Number(amounts.value && amounts.value.invoice) > 0);
    } catch (e) { entered = false; }
    /* The way to the money, where the money would be: one line, one tap, and the block the
       fields live in opens with the cursor already in the invoice. The fields stay
       collapsed, because a first screen of four money fields is what Mina objected to. */
    if (valuePromptEl) valuePromptEl.hidden = !(answerShown && !entered && !priced);
    /* The code card shows a rate and never money, so it gets the same one tap: a card is
       open, no value is entered, and the way to the charges is one button. */
    if (cardPromptEl) {
      var cardOpen = !!(selected && boundCurrent());
      cardPromptEl.hidden = !(cardOpen && !entered && !priced);
    }
    if (!sheetNoteEl) return;
    if (priced) { sheetNoteEl.hidden = true; return; }
    sheetNoteEl.hidden = false;
    sheetNoteEl.textContent = entered
      ? L('sheet_note_value', 'The customs value is entered. The charges and the total need this line priced again: press Read it again.')
      : L('sheet_note', 'Customs value only. The charges and the total are worked out for Egypt; other countries show published rates and no money.');
  }
  function openValueBlock() {
    if (valueBlock) valueBlock.open = true;
    var invEl = document.getElementById('cc-inv');
    if (invEl) invEl.focus();
    if (valuePromptEl) valuePromptEl.hidden = true;
    if (cardPromptEl) cardPromptEl.hidden = true;
  }
  if (valuePromptEl) valuePromptEl.addEventListener('click', openValueBlock);
  if (cardPromptEl) cardPromptEl.addEventListener('click', openValueBlock);
  ['cc-inv', 'cc-frt', 'cc-ins', 'cc-cur'].forEach(function (id) {
    var el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('input', repriceSelected);
    el.addEventListener('change', repriceSelected);
  });
  /* A new question, or one that could not be read, leaves no line on screen. The
     card and the worksheet controls belong to the line that was settled, and a
     card still showing 8518309010 under the words "that could not be read as a
     product" is the page answering a question nobody asked. */
  var searchFromAnswer = false;
  function clearLine() {
    // A chapter response is no longer a result once its line has been cleared.
    chapterLookupSeq += 1;
    if (chapterCtl) { try { chapterCtl.abort(); } catch (e) {} chapterCtl = null; }
    cancelPendingAdd();
    answerShown = false;
    paintSheetNote(false);
    repriceGate = null;
    clearTimeout(repriceTimer);
    selected = null;
    bound = null; cardSrc = null; syncActions();
    renderCardSpecial(null);
    /* The answer path copies the line it found into the code box. That copy is
       not a result once the line is dropped: left there, it reads as one. A code
       the reader typed themselves is theirs and stays. */
    if (searchFromAnswer && search) { search.value = ''; searchFromAnswer = false; }
    if (actions) actions.hidden = true;
    if (rateBox) rateBox.hidden = true;
    /* The code search keeps its own list, and the answer path fills it with the
       line it found. Leaving that list under "that could not be read as a
       product" showed 8518309010 and "1 matching line" as if it were the answer
       to a question the page had just said it could not read. */
    if (list) list.innerHTML = '';
    setStatus('', '');
  }
  if (askEl) askEl.addEventListener('input', function () {
    invalidateMoney();
    clearLine();
  });
  /* The button passes its click event to whatever it is given, and askSubmit now
     takes the input to price as its first argument. Bound directly, the button
     sent String(event) as the question: every click posted
     {"input":"[object PointerEvent]"} and came back "could not be read as a
     product", while Enter, which calls it with no argument, worked. */
  if (askGo) askGo.addEventListener('click', function () { askSubmit(); });
  if (askEl) askEl.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); askSubmit(); }
  });

})();
