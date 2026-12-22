/* Deterministic tooth numbering. Mirrors procad-core/src/dental.rs (tooth_from_fdi, tooth_from_universal). No model, no network. */
(function (root) {
  'use strict';
  function fromFdi(fdi) {
    if (!Number.isInteger(fdi)) return null;
    var q = Math.floor(fdi / 10), p = fdi % 10, primary;
    if (q >= 1 && q <= 4 && p >= 1 && p <= 8) primary = false;
    else if (q >= 5 && q <= 8 && p >= 1 && p <= 5) primary = true;
    else return null;
    var upper = q === 1 || q === 2 || q === 5 || q === 6;
    var kind = p <= 2 ? 'incisor' : p === 3 ? 'canine' : (!primary && p <= 5) ? 'premolar' : 'molar';
    var universal = null, letter = null;
    if (q === 1) universal = 19 - fdi; else if (q === 2) universal = fdi - 12;
    else if (q === 3) universal = 55 - fdi; else if (q === 4) universal = fdi - 16;
    else letter = ({5: 'EDCBA', 6: 'FGHIJ', 7: 'ONMLK', 8: 'PQRST'})[q].charAt(p - 1);
    var side = ({1: 'UR', 2: 'UL', 3: 'LL', 4: 'LR', 5: 'UR', 6: 'UL', 7: 'LL', 8: 'LR'})[q];
    return { fdi: fdi, universal: universal, letter: letter,
             palmer: side + (primary ? 'ABCDE'.charAt(p - 1) : p),
             primary: primary, arch: upper ? 'upper' : 'lower', kind: kind, side: side, position: p };
  }
  function fromUniversal(n) {
    var fdi;
    if (n >= 1 && n <= 8) fdi = 19 - n; else if (n >= 9 && n <= 16) fdi = n + 12;
    else if (n >= 17 && n <= 24) fdi = 55 - n; else if (n >= 25 && n <= 32) fdi = n + 16; else return null;
    return fromFdi(fdi);
  }
  function fromLetter(c) {
    c = String(c).toUpperCase();
    var m = {5: 'EDCBA', 6: 'FGHIJ', 7: 'ONMLK', 8: 'PQRST'};
    for (var q in m) { var i = m[q].indexOf(c); if (i >= 0) return fromFdi(Number(q) * 10 + i + 1); }
    return null;
  }
  /* Digits typed in Arabic-Indic (U+0660-0669) or Extended Arabic-Indic (U+06F0-06F9) mean the
     same numbers as ASCII. An Arabic keyboard produces them by default, so a tooth typed as 55
     is tooth 55 and must not be refused. Only the digits are normalised; letters are untouched. */
  function normalizeDigits(s) {
    return String(s).replace(/[\u0660-\u0669]/g, function (c) { return String(c.charCodeAt(0) - 0x0660); })
                    .replace(/[\u06F0-\u06F9]/g, function (c) { return String(c.charCodeAt(0) - 0x06F0); });
  }
  function fromPalmer(s) {
    /* Palmer letters are the primary dentition, A to E within the quadrant: A is the central
       incisor and E the second primary molar. A letter outside A-E is refused rather than read
       as a Universal letter, because the two systems number the primary teeth in opposite
       directions and guessing one is how a wrong tooth gets treated. */
    var m = /^(UR|UL|LL|LR)\s*([1-8A-E])$/i.exec(normalizeDigits(s).trim());
    if (!m) return null;
    var side = m[1].toUpperCase(), x = m[2].toUpperCase();
    if (/[1-8]/.test(x)) return fromFdi(({UR: 1, UL: 2, LL: 3, LR: 4})[side] * 10 + Number(x));
    return fromFdi(({UR: 5, UL: 6, LL: 7, LR: 8})[side] * 10 + ('ABCDE'.indexOf(x) + 1));
  }
  /* system: 'fdi' | 'universal' | 'palmer'. Universal also accepts a primary letter A-T. */
  function parse(system, text) {
    text = normalizeDigits(text).trim();
    if (!text) return null;
    if (system === 'fdi') return /^\d{2}$/.test(text) ? fromFdi(Number(text)) : null;
    if (system === 'universal') return /^\d{1,2}$/.test(text) ? fromUniversal(Number(text)) : (/^[A-Ta-t]$/.test(text) ? fromLetter(text) : null);
    if (system === 'palmer') return fromPalmer(text);
    return null;
  }
  var ORDER = { upper: [18,17,16,15,14,13,12,11,21,22,23,24,25,26,27,28], lower: [48,47,46,45,44,43,42,41,31,32,33,34,35,36,37,38],
    upperP: [55,54,53,52,51,61,62,63,64,65], lowerP: [85,84,83,82,81,71,72,73,74,75] };
  var api = { fromFdi: fromFdi, fromUniversal: fromUniversal, fromLetter: fromLetter, fromPalmer: fromPalmer, parse: parse, ORDER: ORDER };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.DentaNumbering = api;
})(typeof self !== 'undefined' ? self : this);

/* The crown studio that used to be appended here lives in /dentaloop/assets/crown-studio.js,
   one copy for every page and locale. It is loaded by the page before this file. */
