/* Lab order: read a case out of one sentence.
 *
 * A clinic writing "crown on 16, zirconia, A2, by Thursday" has already said the
 * four things the top of the order asks for. This module reads those four and
 * nothing else. It holds no DOM code and no network call, so the same reader runs
 * in the page and in the tests.
 *
 * Three rules, because a dental order is not a search box:
 *
 *   1. It never invents. A field the sentence does not name comes back absent and
 *      is listed in `missing`, so the form keeps asking for it. A guessed shade or
 *      tooth number is worse than an empty field.
 *
 *   2. It reads only what it can read deterministically: tooth numbers in the
 *      numbering system the page is set to, a restoration word, a material word, a
 *      VITA shade, a date, and an allergy clause. There is no model call, so the
 *      ordinary sentence works with no allowance, no key and nothing uploaded.
 *
 *   3. It reports what it did not understand instead of dropping it: the caller
 *      keeps the sentence in the case notes, and every skipped field is named.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DentaLabOrderParse = api;
})(typeof self !== 'undefined' ? self : this, function () {

  /* Vocabulary. Stored values are the ones lab-order.js stores, so a filled case
     keeps its meaning when the interface language changes. */
  var MATERIAL_WORDS = [
    ['zirconia', ['zirconia', 'zirconium', 'زركونيا', 'زيركونيا', 'زيركون', 'زركون']],
    ['lithium_disilicate', ['lithium disilicate', 'lithium-disilicate', 'e.max', 'emax', 'e max', 'إيماكس', 'ايماكس', 'ليثيوم']],
    ['metal_ceramic', ['metal ceramic', 'metal-ceramic', 'pfm', 'porcelain fused', 'معدن وخزف', 'خزف على معدن']],
    ['pmma', ['pmma', 'acrylic', 'أكريل', 'اكريل', 'مؤقت']],
    ['composite', ['composite', 'كومبوزيت', 'كومبوزت']],
    ['cobalt_chrome', ['cobalt chrome', 'cobalt-chrome', 'كوبالت كروم']],
    ['flexible_nylon', ['flexible nylon', 'nylon', 'نايلون']]
  ];

  /* Longest phrases first: "implant crown" is an implant, "bridge" is not a crown,
     and "inlay" must not be read out of "inlay-onlay" by a shorter word winning. */
  var INDICATION_WORDS = [
    ['removable', ['removable', 'denture', 'partial denture', 'طقم', 'جهاز متحرك', 'بروتيز']],
    ['implant', ['implant crown', 'implant', 'زرعة', 'غرسة', 'زيركون على زرعة']],
    ['bridge', ['bridge', 'pontic', 'كوبري', 'جسر', 'بريدج']],
    ['veneer', ['veneer', 'قشرة', 'فينير', 'عدسة']],
    ['inlay', ['inlay', 'إنليه', 'انليه']],
    ['onlay', ['onlay', 'أونليه', 'اونليه']],
    ['crown', ['crown', 'cap', 'تاج']]
  ];

  var URGENCY_WORDS = [
    ['emergency', ['emergency', 'طارئ', 'حالة طارئة']],
    ['urgent', ['urgent', 'rush', 'asap', 'مستعجل', 'عاجل', 'بسرعة']]
  ];

  var ALLERGY_WORDS = ['allergic', 'allergy', 'حساسية', 'بيتحسس'];

  var WEEKDAYS = {
    sunday: 0, sun: 0, monday: 1, mon: 1, tuesday: 2, tue: 2, tues: 2, wednesday: 3, wed: 3,
    thursday: 4, thu: 4, thurs: 4, friday: 5, fri: 5, saturday: 6, sat: 6,
    'الأحد': 0, 'الاحد': 0, 'الاتنين': 1, 'الاثنين': 1, 'الإثنين': 1,
    'الثلاثاء': 2, 'التلات': 2, 'الأربعاء': 3, 'الاربع': 3, 'الاربعاء': 3,
    'الخميس': 4, 'الجمعة': 5, 'السبت': 6
  };

  var TOOTH_NAMES = {
    'central incisor': 1, 'lateral incisor': 2, canine: 3, 'first premolar': 4,
    'second premolar': 5, 'first molar': 6, 'second molar': 7, 'third molar': 8,
    'incisor': 1, 'premolar': 4, 'molar': 6,
    'قاطع': 1, 'ناب': 3, 'ضاحك': 4, 'ضرس': 6
  };

  var ORDINALS = { first: 1, second: 2, third: 3, 'الأول': 1, 'الاول': 1, 'الثاني': 2, 'الثالث': 3 };

  /* A bare tooth word with an ordinal in front of it. Kept as a table rather than a
     rule: an ordinal is not the tooth's number. */
  var GENERIC_NAMES = ['incisor', 'premolar', 'molar', 'قاطع', 'ناب', 'ضاحك', 'ضرس'];
  var ORDINAL_TOOTH = {
    incisor: { 1: 1, 2: 2 },
    premolar: { 1: 4, 2: 5 },
    molar: { 1: 6, 2: 7, 3: 8 },
    'قاطع': { 1: 1, 2: 2 },
    'ناب': { 1: 3 },
    'ضاحك': { 1: 4, 2: 5 },
    'ضرس': { 1: 6, 2: 7, 3: 8 }
  };

  /* Arabic-Indic and Persian digits, the tashkeel that hides a letter, and the
     alef variants that make one word look like three. Without this a sentence
     typed on an Arabic keyboard reads as empty. */
  function norm(s) {
    s = String(s == null ? '' : s);
    s = s.replace(/[\u0660-\u0669]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0x0660 + 48); });
    s = s.replace(/[\u06F0-\u06F9]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0x06F0 + 48); });
    s = s.replace(/[\u064B-\u0652\u0640\u0670]/g, '');
    s = s.replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
    s = s.replace(/[،؛]/g, ',');
    return s.toLowerCase();
  }

  function findWord(text, words) {
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      /* A latin word has to stand on its own: "cap" is not inside "capacity", and
         "e.max" is not inside "e.maximum". Arabic words are matched as substrings
         because the article and the suffix attach to the word itself. */
      if (/^[a-z0-9.\- ]+$/.test(w)) {
        var re = new RegExp('(^|[^a-z0-9])' + w.replace(/[.\-]/g, '\\$&') + '($|[^a-z0-9])');
        if (re.test(text)) return w;
      } else if (text.indexOf(w) >= 0) return w;
    }
    return null;
  }

  /* ---------------------------------------------------------------- dates */
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function isoFrom(y, m, d) {
    if (!(y >= 2000 && y <= 2100) || !(m >= 1 && m <= 12) || !(d >= 1 && d <= 31)) return null;
    var t = Date.UTC(y, m - 1, d);
    var dt = new Date(t);
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
    return y + '-' + pad(m) + '-' + pad(d);
  }

  function addDays(iso, n) {
    var t = Date.parse(iso + 'T00:00:00Z');
    if (!Number.isFinite(t)) return null;
    return new Date(t + n * 86400000).toISOString().slice(0, 10);
  }

  function weekdayOf(iso) {
    var t = Date.parse(iso + 'T00:00:00Z');
    return Number.isFinite(t) ? new Date(t).getUTCDay() : null;
  }

  function nextWeekday(todayIso, want) {
    var have = weekdayOf(todayIso);
    if (have == null) return null;
    var delta = (want - have + 7) % 7;
    /* "by Thursday" said on a Thursday means today, not a week away. */
    return addDays(todayIso, delta);
  }

  // Explicit English month names only. A month word without a date cue is not
  // an order deadline; regional month-name variants are not inferred.
  var MONTHS = {
    january: 1, jan: 1, february: 2, feb: 2, march: 3, mar: 3,
    april: 4, apr: 4, may: 5, june: 6, jun: 6, july: 7, jul: 7,
    august: 8, aug: 8, september: 9, sept: 9, sep: 9, october: 10, oct: 10,
    november: 11, nov: 11, december: 12, dec: 12
  };

  function readNamedDate(text, today) {
    var months = Object.keys(MONTHS).sort(function (a, b) { return b.length - a.length; }).join('|');
    var cue = '\\b(?:due(?:\\s+(?:on|by))?|by|before|on)\\s+';
    var month = '(' + months + ')(?:\\.)?(?![a-z0-9])';
    var year = '(?:(?:\\s*,\\s*|\\s+)(\\d{2,4})\\b)?';
    var dayFirst = new RegExp(cue + '(\\d{1,2})\\s+' + month + year);
    var monthFirst = new RegExp(cue + month + '\\s+(\\d{1,2})\\b' + year);
    var match = text.match(dayFirst);
    var day, monthName, yearText;
    if (match) { day = Number(match[1]); monthName = match[2]; yearText = match[3]; }
    else {
      match = text.match(monthFirst);
      if (!match) return null;
      day = Number(match[2]); monthName = match[1]; yearText = match[3];
    }
    // A short year following a named month is ambiguous with a tooth number.
    // Require four digits rather than guessing; the existing numeric parser is unchanged.
    var y = yearText ? (yearText.length === 4 ? Number(yearText) : NaN) : Number(String(today).slice(0, 4));
    var iso = isoFrom(y, MONTHS[monthName], day), rolled = false;
    if (iso && !yearText && iso < today) {
      var nextYear = isoFrom(y + 1, MONTHS[monthName], day);
      if (nextYear) { iso = nextYear; rolled = true; }
    }
    // Remove even an invalid recognized date phrase from the tooth reader.
    // It remains missing instead of turning a calendar day into a tooth.
    var rest = text.replace(match[0], ' '), extra, multiple = false;
    // More than one named deadline is ambiguous. Remove every recognized
    // phrase, leave the due field missing for review, and keep the real order words.
    while ((extra = rest.match(dayFirst) || rest.match(monthFirst))) {
      multiple = true;
      rest = rest.replace(extra[0], ' ');
    }
    return { date: !multiple && iso ? { due: iso, how: 'named_month', rolled: rolled } : null,
             rest: rest };
  }

  // Common Egyptian Gregorian month names after norm(); no regional calendar
  // aliases are converted. A clearly marked but unknown date remains missing.
  var AR_MONTHS = {
    'يناير': 1, 'فبراير': 2, 'مارس': 3, 'ابريل': 4,
    'مايو': 5, 'يونيو': 6, 'يونيه': 6, 'يوليو': 7, 'يوليه': 7,
    'اغسطس': 8, 'سبتمبر': 9, 'اكتوبر': 10, 'نوفمبر': 11, 'ديسمبر': 12
  };
  // These regional and Hijri labels are only recognized for refusal. We do
  // not convert calendars or let associated calendar days become tooth numbers.
  var AR_OTHER_MONTHS = [
    'كانون الثاني','شباط','اذار','نيسان','ايار','حزيران','تموز','اب',
    'ايلول','تشرين الاول','تشرين الثاني','كانون الاول',
    'محرم','صفر','ربيع الاول','ربيع الثاني','ربيع الاخر','جمادي الاول',
    'جمادي الاولى','جمادي الثاني','جمادي الثانية','جمادي الاخرة','رجب',
    'شعبان','رمضان','شوال','ذو القعدة','ذو الحجة'
  ].map(norm);

  function readArabicNamedDate(text, today) {
    var names = Object.keys(AR_MONTHS).concat(AR_OTHER_MONTHS)
      .sort(function (a, b) { return b.length - a.length; }).join('|');
    // JavaScript's ASCII word boundary is not an Arabic word boundary.
    var left = '(?:^|[^a-z0-9\\u0600-\\u06ff])';
    var tail = '(?![a-z0-9\\u0600-\\u06ff])';
    var delivery = '(?:التسليم|للتسليم|بالتسليم|فالتسليم)';
    var appointment = '(?:موعد|الموعد|لموعد|بموعد|فموعد|للموعد|بالموعد|فالموعد)(?:\\s+التسليم)?';
    var cueWords = '(?:' + delivery + '|' + appointment + ')';
    var cue = left + 'و?(?:' + cueWords + '|قبل)(?:\\s+(?:في|يوم|بتاريخ))?\\s+';
    // A trailing delivery/appointment cue is also explicit. "Before" is
    // deliberately leading-only; never infer a date from an unmarked month.
    var afterCue = '\\s+و?' + cueWords + tail;
    var month = '(' + names + ')' + tail;
    var year = '(?:(?:\\s*,\\s*|\\s+)(\\d{2,4})(?:\\s*(هجري|هجرية|ه))?' + tail + ')?';
    var dayFirst = new RegExp(cue + '(\\d{1,2})\\s+' + month + year);
    var monthFirst = new RegExp(cue + month + '\\s+(\\d{1,2})' + tail + year);
    var trailingDay = new RegExp(left + 'و?(\\d{1,2})\\s+' + month + year + afterCue);
    var trailingMonth = new RegExp(left + 'و?' + month + '\\s+(\\d{1,2})' + tail + year + afterCue);
    // A cue plus a bare day or unknown following month cannot safely name a
    // deadline or a tooth. Leave any following material/details untouched.
    // Do not intercept the pre-existing numeric slash/dot date parser.
    var unknownDay = new RegExp(cue + '(\\d{1,2})' + tail + '(?![/.])');
    // Unknown month-first token: leave its word for the rest of the form,
    // but never assign its following number as a tooth. An explicit tooth
    // cue is not a date phrase and is left completely alone.
    var word = '([\\u0621-\\u064a]+)';
    var unknownMonthFirst = new RegExp(cue + word + '\\s+(\\d{1,2})' + tail + '(?![/.])');
    var trailingUnknownDay = new RegExp(left + 'و?(\\d{1,2})\\s+' + word + afterCue);
    var trailingUnknownMonth = new RegExp(left + 'و?' + word + '\\s+(\\d{1,2})' + tail + afterCue);
    var toothWords = ['سن','سنه','سنة','ضرس'];

    function next(rest) {
      var m = rest.match(dayFirst) || rest.match(trailingDay);
      if (m) return { match: m[0], day: Number(m[1]), month: m[2], year: m[3], hijri: !!m[4] };
      m = rest.match(monthFirst) || rest.match(trailingMonth);
      if (m) return { match: m[0], day: Number(m[2]), month: m[1], year: m[3], hijri: !!m[4] };
      m = rest.match(unknownDay);
      if (m) return { match: m[0] };
      m = rest.match(unknownMonthFirst) || rest.match(trailingUnknownMonth);
      if (m && toothWords.indexOf(m[1]) < 0) return { match: m[0], keep: m[1] };
      m = rest.match(trailingUnknownDay);
      if (m && toothWords.indexOf(m[2]) < 0) return { match: m[0], keep: m[2] };
      return null;
    }
    var found = next(text);
    if (!found) return null;
    var rest = text.replace(found.match, ' ' + (found.keep || '') + ' '), extra, multiple = false;
    while ((extra = next(rest))) {
      multiple = true;
      rest = rest.replace(extra.match, ' ' + (extra.keep || '') + ' ');
    }
    var y = found.year ? (found.year.length === 4 ? Number(found.year) : NaN)
      : Number(String(today).slice(0, 4));
    var iso = !found.hijri && AR_MONTHS[found.month] ? isoFrom(y, AR_MONTHS[found.month], found.day) : null;
    var rolled = false;
    if (iso && !found.year && iso < today) {
      var nextYear = isoFrom(y + 1, AR_MONTHS[found.month], found.day);
      if (nextYear) { iso = nextYear; rolled = true; }
    }
    return { date: !multiple && iso ? { due: iso, how: 'named_month', rolled: rolled } : null,
             rest: rest };
  }

  /* A date is read out of the sentence and then cut out of it, so the numbers in
     30/12 are never read again as teeth. */
  function readDate(text, today) {
    var m, out = null, rest = text;

    m = rest.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/);
    if (m) {
      var iso = isoFrom(Number(m[1]), Number(m[2]), Number(m[3]));
      if (iso) { out = { due: iso, how: 'iso' }; rest = rest.replace(m[0], ' '); }
    }

    if (!out) {
      m = rest.match(/\b(\d{1,2})[\/.](\d{1,2})(?:[\/.](\d{2,4}))?\b/);
      if (m) {
        var d = Number(m[1]), mo = Number(m[2]);
        var y = m[3] ? (Number(m[3]) < 100 ? 2000 + Number(m[3]) : Number(m[3])) : Number(String(today).slice(0, 4));
        /* Day first: an order written in Egypt reads 30/12 as the thirtieth of
           December. When both numbers could be either, the caller is told so. */
        var iso2 = isoFrom(y, mo, d);
        var ambiguous = d <= 12 && mo <= 12;
        if (!iso2 && isoFrom(y, d, mo)) { iso2 = isoFrom(y, d, mo); ambiguous = false; }
        /* "by 5/1" written in December means the coming January, not eleven
           months ago. Only a date with no year of its own is rolled forward. */
        var rolled = false;
        if (iso2 && !m[3] && iso2 < today) {
          var nextYear = isoFrom(Number(iso2.slice(0, 4)) + 1, Number(iso2.slice(5, 7)), Number(iso2.slice(8, 10)));
          if (nextYear) { iso2 = nextYear; rolled = true; }
        }
        if (iso2) { out = { due: iso2, how: 'dmy', ambiguous: ambiguous, rolled: rolled }; rest = rest.replace(m[0], ' '); }
      }
    }

    var named = readNamedDate(rest, today);
    var arabicNamed = readArabicNamedDate(named ? named.rest : rest, today);
    // More than one marked deadline (numeric/English/Arabic) is ambiguous.
    if (named || arabicNamed) return {
      date: out || (named && arabicNamed) ? null : (arabicNamed || named).date,
      rest: (arabicNamed || named).rest
    };

    if (!out) {
      var rel = [
        [[/\b(today)\b/], ['النهاردة', 'النهارده', 'اليوم'], 0],
        [[/\b(tomorrow)\b/], ['بكرة', 'بكره', 'غدا', 'غدًا'], 1],
        [[/\bnext week\b/], ['الأسبوع الجاي', 'الاسبوع الجاي', 'الاسبوع القادم'], 7]
      ];
      for (var i = 0; i < rel.length && !out; i++) {
        var hitLatin = rel[i][0].some(function (re) { return re.test(rest); });
        var hitArabic = rel[i][1].some(function (w) { return rest.indexOf(w) >= 0; });
        if (hitLatin || hitArabic) {
          out = { due: addDays(today, rel[i][2]), how: 'relative' };
        }
      }
    }

    if (!out) {
      m = rest.match(/\b(?:in|within|after|خلال|بعد|في)\s+(\d{1,2})\s*(?:days?|أيام|ايام|يوم)\b/);
      if (m) { out = { due: addDays(today, Number(m[1])), how: 'relative' }; rest = rest.replace(m[0], ' '); }
    }

    if (!out) {
      var names = Object.keys(WEEKDAYS);
      for (var k = 0; k < names.length && !out; k++) {
        var name = names[k];
        var re = /^[a-z]+$/.test(name)
          ? new RegExp('\\b(?:by|on|before|يوم|لحد)\\s+' + name + '\\b|\\b' + name + '\\b')
          : new RegExp('(?:يوم\\s+)?' + name);
        if (re.test(rest)) {
          out = { due: nextWeekday(today, WEEKDAYS[name]), how: 'weekday', weekday: name };
          rest = rest.replace(re, ' ');
        }
      }
    }

    return { date: out, rest: rest };
  }

  /* --------------------------------------------------------------- shades */
  function readShade(text) {
    var m = text.match(/\b([abcd])\s?-?\s?([1-4])(?![0-9a-z])/);
    if (m) return { shade: m[1].toUpperCase() + m[2], shade_system: 'vita_classical', rest: text.replace(m[0], ' ') };
    m = text.match(/\b([1-5])\s?([mrl])\s?([1-3](?:\.[0-9])?)\b/);
    if (m) return { shade: m[1] + m[2].toUpperCase() + m[3], shade_system: 'vita_3d_master', rest: text.replace(m[0], ' ') };
    m = text.match(/\b(bl)\s?([1-4])\b/);
    if (m) return { shade: m[1].toUpperCase() + m[2], shade_system: 'custom', rest: text.replace(m[0], ' ') };
    return { shade: null, shade_system: null, rest: text };
  }

  /* --------------------------------------------------------------- teeth */
  function validFdi(n) {
    if (!Number.isInteger(n)) return false;
    var q = Math.floor(n / 10), t = n % 10;
    if (q >= 1 && q <= 4) return t >= 1 && t <= 8;
    if (q >= 5 && q <= 8) return t >= 1 && t <= 5;
    return false;
  }

  function fromUniversal(n) {
    /* Universal 1-32 runs clockwise from the upper right third molar. */
    if (!Number.isInteger(n) || n < 1 || n > 32) return null;
    var q, t;
    if (n <= 8) { q = 1; t = 9 - n; }
    else if (n <= 16) { q = 2; t = n - 8; }
    else if (n <= 24) { q = 3; t = 25 - n; }
    else { q = 4; t = n - 24; }
    return q * 10 + t;
  }

  /* Arabic has no word boundary in a JavaScript regular expression, so the Arabic
     terms are matched as substrings and only the Latin ones stand on their own. */
  function anyPhrase(text, latin, arabic) {
    for (var i = 0; i < latin.length; i++) {
      if (new RegExp('(^|[^a-z])' + latin[i] + '([^a-z]|$)').test(text)) return true;
    }
    for (var j = 0; j < arabic.length; j++) {
      if (text.indexOf(arabic[j]) >= 0) return true;
    }
    return false;
  }

  function quadrantFromWords(text) {
    /* upper/lower and right/left, in both languages. */
    var upper = anyPhrase(text, ['upper', 'maxillary'], ['علوي', 'فوق']);
    var lower = anyPhrase(text, ['lower', 'mandibular'], ['سفلي', 'تحت']);
    var right = anyPhrase(text, ['right'], ['يمين', 'ايمن']);
    var left = anyPhrase(text, ['left'], ['شمال', 'يسار']);
    if (upper === lower) return null;
    if (right === left) return null;
    if (upper && right) return 1;
    if (upper && left) return 2;
    if (lower && left) return 3;
    return 4;
  }

  function readTeeth(text, numbering) {
    var found = [], rest = text;

    /* "upper right first molar" -> quadrant + tooth name. Only when both halves of
       the quadrant are present: "upper 16" is left to the number reader. */
    var q = quadrantFromWords(rest);
    if (q != null) {
      var nameHit = null;
      Object.keys(TOOTH_NAMES).forEach(function (name) {
        if (nameHit) return;
        if (rest.indexOf(name) >= 0) nameHit = name;
      });
      if (nameHit) {
        var t = TOOTH_NAMES[nameHit];
        /* "first molar" carries its own number. A bare "molar" or "ضرس" does not:
           the ordinal in front of it decides, and only through a table, because
           "first molar" is 6 while "first premolar" is 4. */
        if (GENERIC_NAMES.indexOf(nameHit) >= 0) {
          var ord = null;
          Object.keys(ORDINALS).forEach(function (o) { if (!ord && rest.indexOf(o) >= 0) ord = ORDINALS[o]; });
          t = ord ? (ORDINAL_TOOTH[nameHit] || {})[ord] : null;
        }
        if (t) { found.push(q * 10 + t); rest = rest.replace(nameHit, ' '); }
      }
    }

    /* A range: "14 to 16" or "14-16". Both ends must be real teeth in the same arch. */
    var range = rest.match(/\b(\d{1,2})\s*(?:-|–|to|الى|إلى|لحد|حتى)\s*(\d{1,2})\b/);
    if (range) {
      var a = Number(range[1]), b = Number(range[2]);
      var fa = numbering === 'universal' ? fromUniversal(a) : a;
      var fb = numbering === 'universal' ? fromUniversal(b) : b;
      if (validFdi(fa) && validFdi(fb) && Math.floor(fa / 10) === Math.floor(fb / 10) && fa < fb) {
        for (var n = fa; n <= fb; n++) found.push(n);
        rest = rest.replace(range[0], ' ');
        return { teeth: found, range: true, rest: rest };
      }
    }

    /* Plain numbers, each checked as a real tooth. A one-digit number is only a
       tooth when the sentence says "tooth" or the page is in Universal, where
       1-9 and 10-32 are the whole set. */
    var cue = /\b(tooth|teeth|سن|سنه|سنة|ضرس|fdi)\b/.test(rest) || q != null;
    var re = /\b(\d{1,2})\b/g, m;
    while ((m = re.exec(rest))) {
      var v = Number(m[1]);
      var fdi = null;
      if (numbering === 'universal') fdi = fromUniversal(v);
      else if (String(m[1]).length === 2) fdi = v;
      /* A single digit is a position in a quadrant, never a tooth on its own:
         "upper right 6" is 16, and a bare "6" is not a tooth at all. */
      else if (cue) fdi = q != null ? q * 10 + v : v;
      if (fdi != null && validFdi(fdi)) found.push(fdi);
    }

    /* Same tooth twice is the same tooth. */
    var seen = {}, uniq = [];
    found.forEach(function (t) { if (!seen[t]) { seen[t] = 1; uniq.push(t); } });
    return { teeth: uniq.sort(function (x, y) { return x - y; }), range: false, rest: rest };
  }

  function rolesFor(indication, teeth, isRange) {
    if (!teeth.length) return [];
    if (indication === 'bridge') {
      if (teeth.length < 3) return null;
      return teeth.map(function (t, i) {
        return { fdi: t, role: (i === 0 || i === teeth.length - 1) ? 'abutment' : 'pontic' };
      });
    }
    if (indication === 'implant') return teeth.map(function (t) { return { fdi: t, role: 'implant' }; });
    if (indication === 'removable') return teeth.map(function (t) { return { fdi: t, role: 'base' }; });
    return teeth.map(function (t) { return { fdi: t, role: 'unit' }; });
  }

  /* ----------------------------------------------------------------- main */
  function readOrder(text, opts) {
    opts = opts || {};
    var today = opts.today || new Date().toISOString().slice(0, 10);
    var numbering = opts.numbering === 'universal' ? 'universal' : 'fdi';
    var raw = String(text == null ? '' : text);
    var t = norm(raw);
    var fields = {}, missing = [], warnings = [];

    if (!t.trim()) return { fields: {}, missing: [], warnings: [], empty: true };

    var dateRead = readDate(t, today);
    var rest = dateRead.rest;
    if (dateRead.date) fields.due = dateRead.date.due;

    var shadeRead = readShade(rest);
    rest = shadeRead.rest;
    if (shadeRead.shade) { fields.shade = shadeRead.shade; fields.shade_system = shadeRead.shade_system; }

    for (var i = 0; i < URGENCY_WORDS.length && !fields.urgency; i++) {
      if (findWord(rest, URGENCY_WORDS[i][1])) fields.urgency = URGENCY_WORDS[i][0];
    }

    for (var j = 0; j < MATERIAL_WORDS.length && !fields.material; j++) {
      var hit = findWord(rest, MATERIAL_WORDS[j][1]);
      if (hit) fields.material = MATERIAL_WORDS[j][0];
    }

    for (var k = 0; k < INDICATION_WORDS.length && !fields.indication; k++) {
      if (findWord(rest, INDICATION_WORDS[k][1])) fields.indication = INDICATION_WORDS[k][0];
    }

    /* An allergy clause is a field of its own in the order, not a note. */
    if (findWord(rest, ALLERGY_WORDS)) {
      var clause = raw.split(/[,;.]|\bلكن\b|\bbut\b/).filter(function (part) {
        return findWord(norm(part), ALLERGY_WORDS);
      })[0];
      fields.allergies = (clause || '').trim();
    }

    var teethRead = readTeeth(rest, numbering);
    var units = null;
    if (fields.indication === 'removable') {
      units = teethRead.teeth.length ? rolesFor('removable', teethRead.teeth) : [];
    } else if (teethRead.teeth.length) {
      units = rolesFor(fields.indication || 'crown', teethRead.teeth, teethRead.range);
      if (units === null) {
        warnings.push({ code: 'bridge_units' });
        units = [];
      }
    }
    if (units && units.length) fields.units = units;

    /* What the sentence did not say. The form keeps asking for each of these. */
    if (!fields.indication) missing.push('indication');
    if (fields.indication !== 'removable' && !(units && units.length)) missing.push('tooth');
    if (!fields.material) missing.push('material');
    if (!fields.shade) missing.push('shade');
    if (!fields.due) missing.push('due');

    if (dateRead.date && dateRead.date.ambiguous) warnings.push({ code: 'date_day_month' });
    if (dateRead.date && dateRead.date.rolled) warnings.push({ code: 'date_next_year' });

    return {
      fields: fields,
      missing: missing,
      warnings: warnings,
      teeth: teethRead.teeth,
      sentence: raw.trim()
    };
  }

  return {
    readOrder: readOrder,
    /* exported for the tests */
    norm: norm, validFdi: validFdi, fromUniversal: fromUniversal,
    nextWeekday: nextWeekday, addDays: addDays
  };
});
