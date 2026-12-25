// Mina, 19:36, through main: the Arabic page must not print English. The provenance
// table is the one place the page shows strings the worker wrote, so every string the
// worker can write there is translated on the page, and this holds that list closed.
//
// The failure this guards against is quiet: an untranslated detail is valid HTML, in
// the right place, reading as English inside an Arabic paragraph. Nobody sees it unless
// someone opens the Arabic page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

globalThis.document = { documentElement: { lang: 'ar' } };
const { renderCase } = await import('../atlas-homz/homzdoctor/render.js');

const SRC = readFileSync(new URL('../atlas-homz/homzdoctor/render.js', import.meta.url), 'utf8');
const EN = SRC.slice(SRC.indexOf('  en: {'), SRC.indexOf('  ar: {'));
const AR = SRC.slice(SRC.indexOf('  ar: {'));

// Every step name the worker writes into provenance (functions/api/homz).
const STEPS = ['intake', 'red-flags', 'labs', 'medicines', 'medicines-lookup', 'medicines-budget',
  'medicines-deferred', 'medicines-late', 'images', 'storage', 'clinical-check', 'clinical-narrowing',
  'rxnav-name', 'fda-label', 'fda-interactions'];

const FIXED = [
  ['validated on the server', 'اتأكدت على السيرفر'],
  ['no values supplied', 'مفيش قيم اتقدمت'],
  ['the medicine lookup is skipped because nothing is stored', 'بحث الأدوية اتخطى'],
  ['demonstration: nothing was written', 'عرض تجريبي'],
  ['the check finished', 'الفحص خلص'],
  ['the check is deferred and runs after the case is answered', 'الفحص مؤجل'],
  ['the check ran out of its budget; interactions are not confirmed', 'التفاعلات مش متأكدة'],
  ['the check runs after the case is answered', 'الفحص بيتشغل بعد'],
  ['the check finished after the case was sent; the interactions are confirmed now', 'التفاعلات اتأكدت دلوقتي'],
  ['ran out of its budget', 'خلص وقته'],
  ['the lookup failed', 'البحث فشل'],
  ['skipped-budget', 'اتخطى'],
  ['skipped-fewer-than-two', 'اتخطى'],
];

const record = (provenance) => ({
  id: '11111111-2222-3333-4444-555555555555',
  status: 'waiting',
  created_at: '2026-12-20T17:00:00.000Z',
  intake: { story: 'FICTIONAL: sore throat and fever', age: '18-64', duration: 'd2', severity: 6 },
  triage: { level: 'routine', screened_at: '2026-12-20T17:00:00.000Z', matches: [] },
  provenance: provenance.map((detail, i) => ({ step: STEPS[i % STEPS.length], source: 'the sentence you wrote', at: '2026-12-20T17:00:00.000Z', ok: true, detail })),
});

test('every step the worker writes has a label in both languages', () => {
  for (const step of STEPS) {
    assert.ok(EN.includes("'prov." + step + "'"), 'no English label for step ' + step);
    assert.ok(AR.includes("'prov." + step + "'"), 'no Arabic label for step ' + step);
  }
});

// These three read the table where every worker string is printed. The patient page substitutes
// the routine red-flags row with its own sentence - "not a medical assessment" - because a routine
// result there is a clearance (see homz-patient-never-reassures), so the vocabulary is exercised on
// the clinic page, which is the surface that prints it as a result.
test('the Arabic page translates every fixed provenance detail', () => {
  const html = renderCase(record(FIXED.map(([en]) => en)), { clinician: true, canAssess: true });
  for (const [en, ar] of FIXED) {
    assert.ok(!html.includes(en), 'English detail on the Arabic page: ' + en);
    assert.ok(html.includes(ar), 'missing Arabic for: ' + en);
  }
});

// Digits stay Latin on Arabic pages: main's rule of 17 December. The words around them
// are Arabic; the numbers are the numbers.
test('the Arabic page translates the details built from numbers and levels', () => {
  const cases = [
    ['3 values interpreted', '3 قيمة اتفسّرت'],
    ['routine · 0 patterns', 'روتيني · 0 نمط'],
    ['urgent · 1 pattern', 'عاجل · 1 نمط'],
    ['otc · 2 conditions left', 'من غير وصفة · 2 احتمال فاضل'],
    ['prescription · 1 conditions left · something dangerous remains', 'فيه حاجة خطيرة لسه'],
    ['prescription · 1 conditions left · prescription held until a clinician opens the case', 'الوصفة متوقفة'],
    ['emergency · 1 conditions · 3 tests · model answer raised to the screened level', 'إجابة الموديل اترفعت'],
    ['metformin: no-match', 'metformin: مفيش تطابق'],
    ['2 stored', '2 اتخزنت'],
    ['0 stored', 'مفيش حاجة اتخزنت'],
  ];
  const html = renderCase(record(cases.map(([en]) => en)), { clinician: true, canAssess: true });
  for (const [en, ar] of cases) {
    assert.ok(!html.includes(en), 'English detail on the Arabic page: ' + en);
    assert.ok(html.includes(ar), 'missing Arabic for: ' + en);
  }
});

test('no English word is left in the Arabic provenance detail column', () => {
  const all = FIXED.map(([en]) => en).concat([
    '3 values interpreted', 'routine · 0 patterns', 'urgent · 1 pattern', 'otc · 2 conditions left',
    'prescription · 1 conditions left · something dangerous remains',
    'emergency · 1 conditions · 3 tests · model answer raised to the screened level',
    '2 stored', '0 stored', 'metformin: no-match',
  ]);
  const html = renderCase(record(all), { patient: true, canAssess: true });
  const details = [...html.matchAll(/<td class="mono">[\s\S]*?<\/td><td>([\s\S]*?)<\/td>/g)].map((m) => m[1]);
  assert.equal(details.length, all.length, 'expected one detail cell per provenance entry');
  for (const detail of details) {
    // A medicine name is a name, not English prose: metformin stays metformin.
    const words = (detail.match(/[A-Za-z]{3,}/g) || []).filter((w) => w.toLowerCase() !== 'metformin');
    assert.deepEqual(words, [], 'Latin words left in an Arabic detail: ' + detail);
  }
});

// The language is read once, when the module loads, so the English half is a second
// instance of the same file rather than a switch on the first.
test('the English page still shows the worker strings as written', async () => {
  globalThis.document = { documentElement: { lang: 'en' } };
  const en = await import('../atlas-homz/homzdoctor/render.js?lang=en');
  globalThis.document = { documentElement: { lang: 'ar' } };
  const html = en.renderCase(record(['validated on the server', '3 values interpreted']), { clinician: true, canAssess: true });
  assert.ok(html.includes('validated on the server'));
  assert.ok(html.includes('3 values interpreted'));
});
