// Two layers decide urgency and they can disagree. The fixed pattern screen decides; the reader
// may raise it and may never lower it. So a case whose words tripped no pattern can still show
// "needs care today" in the assessment while the disposition says no pattern matched.
//
// Mina, 02:11: on the ten-call proof the throat calls came back urgent in the assessment with
// epiglottitis, peritonsillar abscess and bacterial meningitis named, and routine in the
// disposition, with nothing on the sheet saying which one governs. That reads as a contradiction
// and gets a page distrusted. The sheet now says it: the reader flagged it, the screen did not,
// the screen is what decides, and the named conditions are why the reader's reading matters.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.document = { documentElement: { lang: 'en' } };
const en = await import('../atlas-homz/homzdoctor/render.js?layers=en');
globalThis.document = { documentElement: { lang: 'ar' } };
const ar = await import('../atlas-homz/homzdoctor/render.js?layers=ar');

const caseWith = (severity, differential) => ({
  id: '11111111-2222-3333-4444-555555555555',
  status: 'waiting',
  created_at: '2026-12-23T00:00:00.000Z',
  updated_at: '2026-12-23T00:00:00.000Z',
  intake: { story: 'sore throat and fever for two days', main: 'Sore throat', age: '18-64', duration: 'd2', severity: 3, symptoms: [] },
  triage: { level: 'routine', matches: [], screened_at: '2026-12-23T00:00:00.000Z' },
  disposition: { level: 'routine', code: 'no-pattern', reason: { en: 'No warning pattern from the fixed list matched.', ar: 'مفيش نمط إنذار من القايمة الثابتة اتطابق.' } },
  assessment: { severity_class: severity, effective_level: severity, differential, tests: [], summary: 'A throat that needs looking at today.' },
  completeness: { given: 4, total: 9, missing: [] },
  images: [],
});

/** How many sentences the reader-ahead line carries, counted by full stops. */
function blockSentences(html) {
  const block = /<p class="sub" data-layers="reader-ahead">([\s\S]*?)<\/p>/.exec(html);
  if (!block) return 0;
  return (block[1].match(/[.؟!]/g) || []).length;
}

const DANGEROUS = [
  { condition: 'Epiglottitis', why: 'fever and a throat that hurts to swallow', dangerous: true },
  { condition: 'Peritonsillar abscess', why: 'one-sided throat pain', dangerous: true },
  { condition: 'Bacterial meningitis', why: 'fever with a stiff neck to check', dangerous: true },
  { condition: 'Viral pharyngitis', why: 'the commonest cause', dangerous: false },
];

test('the sheet says which layer decides when the reader is ahead of the screen', () => {
  const html = en.renderCase(caseWith('urgent', DANGEROUS), { canAssess: true });
  assert.match(html, /data-layers="reader-ahead"/, 'the sheet carries the line');
  assert.match(html, /read this case as Needs care today/, 'it says what the reader read');
  assert.match(html, /Epiglottitis, Peritonsillar abscess, Bacterial meningitis/, 'and names the conditions');
  const block = /<p class="sub" data-layers="reader-ahead">([\s\S]*?)<\/p>/.exec(html)[1];
  assert.doesNotMatch(block, /Viral pharyngitis/, 'only the dangerous ones are named in that line');
  assert.match(html, /the fixed pattern screen found no pattern/, 'it says the screen did not');
  assert.match(html, /the screen decides urgency/, 'it says which layer decides');
  assert.match(html, /can raise it and can never lower it/, 'and restates the rule');
  assert.match(html, /a clinician should read them before relying on the disposition/, 'and what to do with the difference');
});

test('the Arabic sheet says the same thing in Arabic', () => {
  const html = ar.renderCase(caseWith('urgent', DANGEROUS), { canAssess: true });
  assert.match(html, /data-layers="reader-ahead"/);
  assert.match(html, /الفحص الثابت للكلمات ما لقاش نمط/);
  assert.match(html, /الفحص السريري يقدر يرفعها ومش يقدر ينزّلها/);
  assert.match(html, /Epiglottitis/);
  // Three sentences, not one long one: the check and what it named, then which layer decides,
  // then what the clinician does with it.
  assert.ok((blockSentences(html) >= 3), 'the Arabic reads as three sentences');
  // The hamza on يقرأها: Mina caught it missing.
  assert.match(html, /يقرأها/);
  assert.doesNotMatch(html, /الدكتور يقراها/);
  // The Latin condition names are data, but the sentence around them is Arabic.
  const block = /<p class="sub" data-layers="reader-ahead">([\s\S]*?)<\/p>/.exec(html)[1];
  const arabic = (block.match(/[\u0600-\u06ff]/g) || []).length;
  assert.ok(arabic > 100, 'the Arabic sentence is Arabic, not a translated fragment');
});

test('and it stays quiet when the two layers agree', () => {
  const agree = en.renderCase(caseWith('routine', []), { canAssess: true });
  assert.doesNotMatch(agree, /data-layers="reader-ahead"/, 'no line when there is no disagreement');
  const same = en.renderCase({ ...caseWith('urgent', DANGEROUS), disposition: { level: 'urgent', code: 'pattern-urgent', reason: { en: 'A warning pattern matched.', ar: 'نمط إنذار اتطابق.' } } }, { canAssess: true });
  assert.doesNotMatch(same, /data-layers="reader-ahead"/, 'no line when the screen is already there');
});

test('the reader can never lower the screen, so the line never says a case was downgraded', () => {
  // The screen says emergency, the reader says routine: the page keeps the screen's level and
  // says nothing about a disagreement, because there is none to explain.
  const lowered = en.renderCase({ ...caseWith('routine', []), triage: { level: 'emergency', matches: [{ id: 'dental-airway', en: 'airway', ar: 'مجرى الهوا' }], screened_at: '2026-12-23T00:00:00.000Z' }, disposition: { level: 'emergency', code: 'pattern-emergency', reason: { en: 'A warning pattern matched.', ar: 'نمط إنذار اتطابق.' } } }, { canAssess: true });
  assert.doesNotMatch(lowered, /data-layers="reader-ahead"/);
  assert.match(lowered, /Emergency/, 'the screen’s emergency is what the page shows');
});
