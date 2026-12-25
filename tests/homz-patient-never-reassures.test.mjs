// The patient page has two states and no third: this looks urgent, or this was not checked.
//
// Mina's rule, 25 December: the screening may raise urgency and must never reassure. The four
// over-triages cost anxiety and a missed serious case is worse, so a fixed list is allowed to be
// loud and is not allowed to be quiet. A line that says "no warning pattern matched" reads as
// clearance, and clearance is the one thing a fixed list cannot give. The clinic page keeps the
// level - a clinician reading a record needs it - which is why the two surfaces are tested apart.
//
// The same file runs both languages, because the Arabic is a second copy of the copy and the place
// a reassuring sentence survives a fix to the English.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.document = { documentElement: { lang: 'en' } };
const en = await import('../atlas-homz/homzdoctor/render.js');
globalThis.document.documentElement.lang = 'ar';
const ar = await import('../atlas-homz/homzdoctor/render.js?lang=ar');
globalThis.document.documentElement.lang = 'en';

const record = (level, extra = {}) => ({
  id: '11111111-2222-3333-4444-555555555555',
  revision: 1,
  status: 'waiting',
  created_at: '2026-12-25T10:00:00.000Z',
  updated_at: '2026-12-25T10:00:00.000Z',
  intake: { main: 'a lower tooth ached for four days', age: '18-64', duration: 'd2', severity: 5 },
  triage: {
    level,
    matches: level === 'routine' ? [] : [{ id: 'dental-swelling-with-trismus', level, en: 'Swelling with trismus', ar: 'تورم مع صعوبة فتح الفم' }],
    screened_at: '2026-12-25T10:00:00.000Z',
  },
  ...extra,
});

// Every sentence that reads as clearance. Broad on purpose: the failure is a sentence a worried
// person reads as "you are fine", and there are many ways to write it.
const REASSURES = /no warning pattern|nothing dangerous|nothing serious|you (are|seem) (fine|okay|all right)|not dangerous|no cause for concern|nothing to worry about|safe to wait|مفيش نمط إنذار|مفيش حاجة خطرة|مفيش داعي للقلق|إنت سليم|مطمئن/i;

const NORMAL_FLAG = /data-flag="normal"/;

test('a routine case is not checked on the patient page, and says why', () => {
  for (const [lang, mod, text] of [['en', en, /Not checked/], ['ar', ar, /ما اتفحصش/]]) {
    const html = mod.renderCase(record('routine'), { patient: true });
    assert.match(html, text, lang + ': the state is "not checked"');
    assert.match(html, /data-patient-state="not-checked"/, lang + ': and the page can find that state');
    assert.doesNotMatch(html, REASSURES, lang + ': no sentence reads as clearance');
    assert.doesNotMatch(html, NORMAL_FLAG, lang + ': and nothing is painted as normal');
    assert.match(html, /data-patient-not-checked="1"/, lang + ': the reason is on the page, not left to be inferred');
  }
});

test('an urgent case and an emergency case still say so, on the patient page', () => {
  for (const mod of [en, ar]) {
    const urgent = mod.renderCase(record('urgent'), { patient: true });
    assert.match(urgent, /data-flag="(high|unknown)"/, 'an urgent case is flagged');
    assert.doesNotMatch(urgent, /data-patient-state="not-checked"/, 'and it is not called unchecked');
    assert.doesNotMatch(urgent, REASSURES, 'and it carries no clearance');
    const emergency = mod.renderCase(record('emergency'), { patient: true });
    assert.match(emergency, /data-flag="high"/, 'an emergency is flagged high');
    assert.doesNotMatch(emergency, REASSURES, 'and it carries no clearance');
  }
});

test('a case the check could not read says why, in the page language, and is not checked', () => {
  for (const mod of [en, ar]) {
    const html = mod.renderCase(record('routine'), { patient: true, screened: false });
    assert.match(html, /data-screened="no"/, 'the page knows the words were not read');
    assert.match(html, /data-not-screened="1"/, 'and says why');
    assert.match(html, /data-patient-not-checked="1"/, 'and that it is unchecked rather than clear');
    assert.doesNotMatch(html, REASSURES, 'no clearance');
  }
});

test('the clinic page still shows the level, because a clinician reads it', () => {
  const html = en.renderCase(record('routine'), { clinician: true });
  assert.match(html, /No warning pattern matched/, 'the level is the clinic page\'s to show');
  assert.doesNotMatch(html, /data-patient-state="not-checked"/, 'and the patient state is not on it');
  const arHtml = ar.renderCase(record('routine'), { clinician: true });
  assert.match(arHtml, /مفيش نمط إنذار اتطابق/, 'in Arabic too');
});

test('the screening number lives in the register, not on the patient page', () => {
  // 9/20 is the floor's honest sensitivity on the fixture. It belongs in the QA register, where it
  // is read as a property of the check; on a patient's page a bare fraction is a result nobody
  // asked for and cannot interpret.
  for (const mod of [en, ar]) {
    const html = mod.renderCase(record('routine'), { patient: true });
    assert.doesNotMatch(html, /9\s*\/\s*20|9 of 20|9 من 20/, 'no screening accuracy figure on the patient page');
  }
});

test('a routine recommendation is not a clearance either', () => {
  const narrowed = {
    assessment: {
      status: 'narrowed', severity_class: 'routine',
      narrowed: { recommendation: 'otc', differential: [{ condition: 'reversible pulpitis', dangerous: false, why: 'common' }] },
    },
  };
  for (const [lang, mod] of [['en', en], ['ar', ar]]) {
    const html = mod.renderCase(record('routine', narrowed), { patient: true });
    assert.doesNotMatch(html, REASSURES, lang + ': the recommendation does not say nothing dangerous is left');
  }
  const clinic = en.renderCase(record('routine', narrowed), { clinician: true });
  assert.match(clinic, /Nothing dangerous is left in the list/, 'the clinic page keeps that sentence');
});
