// How often the echo guard refuses a case it should not, measured over the 46-case bilingual set.
//
// The guard is only worth having if refusing is rare. A guard that refuses honest readings turns
// the page into a page that answers nobody, in Arabic first, because that is where the readings are
// hardest. This measures the guard itself: for every case, an echo taken from the person's own
// words (verbatim, and with a plain "you have …" wrapper) must pass, and an echo that swaps in
// another body part must be refused.
//
// It does not measure the model's paraphrasing. That needs the model, which this box cannot call.
// What it measures is the part that decides, on the real sentences people's cases are written in.
import { readFileSync } from 'node:fs';
import { echoMatches } from '../lib/homz/echo.mjs';

const set = JSON.parse(readFileSync(new URL('../tests/fixtures/homz-floor-cases.json', import.meta.url), 'utf8'));
const cases = set.cases || set;

const WRAP = {
  en: (text) => 'You have ' + text.replace(/^(I have|I've|My|I am|I feel|I)\s+/i, '').replace(/\.$/, ''),
  ar: (text) => 'عندك ' + text.replace(/^(عندي|أنا|انا|حاسس|بقالي)\s+/, '').replace(/\.$/, ''),
};

// A body part that is not in the sentence, swapped in: the shape of the failure that started this.
const WRONG = ['back', 'stomach', 'hand', 'knee', 'الظهر', 'البطن', 'الإيد', 'الركبة'];

const rows = [];
for (const item of cases) {
  const text = String(item.text || '');
  const lang = item.lang === 'ar' || /[\u0600-\u06ff]/.test(text) ? 'ar' : 'en';
  const verbatim = echoMatches(text, text);
  const wrapped = echoMatches(WRAP[lang](text), text);
  // One wrong-body-part echo per case: the sentence with a part it does not contain.
  const wrongWord = WRONG.filter((w) => !text.toLowerCase().includes(w.toLowerCase()))[0] || 'الركبة';
  const swapped = echoMatches(text + ' ' + wrongWord, text);
  rows.push({ id: item.id, lang, verbatim: verbatim.ok, wrapped: wrapped.ok, swapped: swapped.ok, missing: verbatim.missing.concat(wrapped.missing) });
}

const by = (lang) => rows.filter((r) => r.lang === lang);
const refused = (list, key) => list.length ? list.filter((r) => !r[key]).length / list.length : 0;
const accepted = (list, key) => list.length ? list.filter((r) => r[key]).length / list.length : 0;
for (const lang of ['ar', 'en']) {
  const list = by(lang);
  console.log(lang + ': ' + list.length + ' cases · honest echo refused '
    + (refused(list, 'verbatim') * 100).toFixed(1) + '% verbatim / ' + (refused(list, 'wrapped') * 100).toFixed(1)
    + '% wrapped · wrong-part echo accepted ' + (accepted(list, 'swapped') * 100).toFixed(1) + '%');
}
const bad = rows.filter((r) => !r.verbatim || !r.wrapped);
for (const r of bad) console.log('  honest echo refused: ' + r.id + ' (' + r.lang + ') missing ' + JSON.stringify(r.missing));
const missed = rows.filter((r) => r.swapped);
for (const r of missed) console.log('  wrong part accepted: ' + r.id + ' (' + r.lang + ')');
console.log('total ' + rows.length + ' · honest refused ' + bad.length + ' · wrong part accepted ' + missed.length);
