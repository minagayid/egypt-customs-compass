// Evidence for the language identifier: the identifier's own output on real sentences, including
// the ones the current word-list guard gets wrong. Run: node tests/homz-language-id-evidence.mjs
import { identifyLanguage, THRESHOLD, MIN_MARGIN } from '../lib/homz/language-id.mjs';
import { GUARD } from '../lib/homz/language-guard.mjs';

// Every sentence below was checked against the current guard's word lists: it carries none of them,
// which is exactly the case that is called readable today.
const listed = new Set();
for (const words of Object.values(GUARD.words)) for (const word of words) listed.add(word);
const guardHits = (text) => String(text).toLowerCase().split(/[^\p{L}\p{N}']+/u).filter((w) => listed.has(w));

const CASES = [
  ['fr', 'courbature genou escalier deux semaines'],
  ['fr', 'toux seche nocturne'],
  ['fr', 'poitrine serree essoufflement repos'],
  ['de', 'knie schmerzt treppe zwei wochen'],
  ['de', 'husten nachts trocken'],
  ['es', 'rodilla duele subir escaleras dos semanas'],
  ['es', 'tos seca nocturna'],
  ['it', 'ginocchio dolore scale due settimane'],
  ['it', 'tosse secca notturna'],
  ['tr', 'diz agrisi merdiven iki hafta'],
  ['tr', 'geceleri kuru oksuruk'],
  ['ur', 'گھٹنے درد سیڑھیاں دو ہفتے'],
  ['ur', 'رات خشک کھانسی'],
  ['fa', 'زانو درد پله دو هفته'],
  ['fa', 'شب سرفه خشک'],
  ['hi', 'घुटने दर्द सीढ़ियाँ दो हफ्ते'],
  ['hi', 'रात सूखी खांसी'],
  ['ar', 'ركبتي بتوجعني طلوع السلم اسبوعين'],
  ['ar', 'كحة ناشفة بالليل'],
  ['en', 'knee hurts climbing stairs two weeks'],
  ['en', 'dry cough at night'],
];

const SPECIAL = [
  ['mixed', 'fr+en', 'knee douleur escalier two weeks'],
  ['mixed', 'ar+en', 'knee وجع السلم two weeks'],
  ['stripped', 'fr', 'fievre toux seche nocturne joue gonflee'],
  ['stripped', 'de', 'fieber husten nachts trocken'],
  ['short', 'fr', 'angine douleur'],
  ['short', 'en', 'sore throat'],
  ['short', 'ar', 'وجع زور'],
  ['short', 'de', 'halsschmerz'],
];

const row = (label, language, text) => {
  const hits = guardHits(text);
  const r = identifyLanguage(text);
  return {
    label,
    expected: language,
    text,
    hits: hits.join(',') || '-',
    got: r.language,
    score: r.score,
    runnerUp: r.runnerUp,
    runnerUpScore: r.runnerUpScore,
    margin: r.margin,
    confident: r.confident,
  };
};

const rows = [
  ...CASES.map(([lang, text]) => row('case', lang, text)),
  ...SPECIAL.map(([kind, lang, text]) => row(kind, lang, text)),
];

const pad = (v, n) => String(v).padEnd(n).slice(0, n);
console.log('threshold ' + THRESHOLD + '  min margin ' + MIN_MARGIN);
console.log(pad('kind', 9) + pad('want', 4) + pad('got', 4) + pad('score', 8) + pad('2nd', 4) + pad('2nd#', 8) + pad('margin', 8) + pad('conf', 6) + pad('guard', 8) + 'text');
for (const r of rows) {
  console.log(pad(r.label, 9) + pad(r.expected, 4) + pad(r.got, 4) + pad(r.score, 8) + pad(r.runnerUp, 4) + pad(r.runnerUpScore, 8) + pad(r.margin, 8) + pad(r.confident ? 'yes' : 'no', 6) + pad(r.hits, 8) + r.text);
}
const wrong = rows.filter((r) => r.got !== r.expected);
console.log('\n' + rows.length + ' sentences, ' + wrong.length + ' not the expected language: ' + wrong.map((r) => r.expected + '->' + r.got + ' (' + r.text + ')').join('; '));
const lowConf = rows.filter((r) => !r.confident);
console.log(lowConf.length + ' below confidence: ' + lowConf.map((r) => r.expected + ' (' + r.score + ')').join('; '));
