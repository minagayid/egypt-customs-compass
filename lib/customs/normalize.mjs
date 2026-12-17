// Text normalisation and tokenisation for tariff matching.
// Handles Arabic (diacritics, alef/ya/ta-marbuta forms, clitics, Arabic-Indic
// digits) and English (case, plural). No dependencies.

const AR_DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
const AR_DIGITS = /[\u0660-\u0669\u06F0-\u06F9]/g;

const EN_STOP = new Set(('a an the of for with and or in on to by from at as is are be been being ' +
  'not other than whether including such those this these their its it they shall which where ' +
  'thereof thereto herein not elsewhere').split(' '));

const AR_STOP = new Set(('من في على او أو و ال ما لا غير الى إلى عن مع ان أن إن هذا هذه ذلك التي الذي كان تكون ' +
  'وهي وهو هو هي ثم قد كل بعض أي اي').split(' '));

export function foldArabic(s) {
  return s
    .replace(AR_DIACRITICS, '')
    .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627') // alef forms -> alef
    .replace(/\u0649/g, '\u064A')                     // alef maqsura -> ya
    .replace(/\u0626/g, '\u064A')                     // hamza on ya -> ya
    .replace(/\u0624/g, '\u0648')                     // hamza on waw -> waw
    .replace(/\u0629/g, '\u0647')                     // ta marbuta -> ha
    .replace(AR_DIGITS, (d) => {
      const c = d.charCodeAt(0);
      return String(c >= 0x06F0 ? c - 0x06F0 : c - 0x0660);
    });
}

export function normalize(s) {
  if (!s) return '';
  let t = String(s);
  t = foldArabic(t);
  t = t.normalize('NFKD').replace(/[\u0300-\u036F]/g, ''); // latin accents
  t = t.toLowerCase();
  t = t.replace(/[\u2018\u2019\u02BC\u02C8\u02BA\u02CA\u02CB]/g, "'");
  t = t.replace(/[^\p{L}\p{N}']+/gu, ' ');
  return t.replace(/\s+/g, ' ').trim();
}

// Light, deliberately conservative stemming. Over-stemming invents matches.
function stemEn(w) {
  if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
  if (w.length > 4 && w.endsWith('es') && /(?:ch|sh|x|z|ss)es$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us')) return w.slice(0, -1);
  return w;
}

function stemAr(w) {
  // Clitics the tariff text uses heavily: و، ف، ب، ل، ك + ال
  if (w.length > 4 && /^[وفبلك]ال/.test(w)) w = w.slice(2);
  else if (w.length > 4 && /^ال/.test(w)) w = w.slice(2);
  else if (w.length > 4 && /^[وف]/.test(w)) w = w.slice(1);
  // Plural / feminine / nisba endings
  if (w.length > 5 && /(ات|ين|ون|ها|هم|ية|ه)$/.test(w)) w = w.replace(/(ات|ين|ون|ها|هم|ية|ه)$/, '');
  return w;
}

export function tokenize(s) {
  const n = normalize(s);
  if (!n) return [];
  const out = [];
  for (const raw of n.split(' ')) {
    if (!raw) continue;
    const arabic = /[\u0600-\u06FF]/.test(raw);
    let w = arabic ? stemAr(raw) : stemEn(raw);
    if (!w || w.length < 2) continue;
    if (arabic ? AR_STOP.has(w) : EN_STOP.has(w)) continue;
    out.push(w);
  }
  return out;
}

export function terms(s) {
  const counts = new Map();
  for (const t of tokenize(s)) counts.set(t, (counts.get(t) || 0) + 1);
  return counts;
}

export function digitsOnly(s) {
  const folded = foldArabic(String(s || ''));
  return folded.replace(/\D+/g, '');
}
