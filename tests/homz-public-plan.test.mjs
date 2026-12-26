// The public page's product, after the owner's decision of 26 December: symptoms in, the tests and
// imaging this case needs out. Never a condition name - not before a test, not after one, not in
// either language.
//
// The gate is structural rather than a promise: atlas-homz/homzdoctor/test-plan.mjs has no word for
// a diagnosis and exports no function that can produce one, so a public surface cannot print what
// the module cannot make. The old card named a condition from one sentence; this holds the shape
// that makes that impossible to come back, and holds every rule to a source and a date.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { LIMITS, NO_RULE, RULES, planFor, planHtml } from '../atlas-homz/homzdoctor/test-plan.mjs';

const SRC = readFileSync(new URL('../atlas-homz/homzdoctor/test-plan.mjs', import.meta.url), 'utf8');

test('a sore throat asks for a throat swab, with a source and a date', () => {
  const plan = planFor({ story: 'sore throat and a mild fever for three days' });
  assert.equal(plan.matched[0], 'sore-throat');
  assert.equal(plan.items.length, 1);
  assert.equal(plan.items[0].id, 'throat-swab');
  assert.ok(plan.items[0].source.length > 10);
  assert.ok(plan.items[0].source_date.length > 4);
  assert.match(plan.items[0].why_en, /FeverPAIN|Centor/);
  assert.match(plan.items[0].changes_en, /antibiotic/i);
});

test('a headache asks for no test, and says why not', () => {
  const plan = planFor({ story: 'one-sided throbbing headache with light sensitivity' });
  assert.equal(plan.items.length, 0);
  assert.equal(plan.none.length, 1);
  assert.match(plan.none[0].en, /not sent for imaging|reassured/i);
  assert.ok(plan.none[0].source_date.length > 4);
});

test('an emergency shows the warning and nothing else', () => {
  const plan = planFor({ story: 'chest pain and shortness of breath', emergency: true });
  const html = planHtml(plan, 'en');
  assert.match(html, /emergency/i);
  assert.ok(!/throat swab|FeverPAIN/i.test(html), 'the test list rendered under an emergency banner');
});

test('every rule carries a source, a link and the date it was read', () => {
  assert.ok(RULES.length > 0);
  for (const rule of RULES) {
    const entries = [...rule.items, ...(rule.items.length ? [] : [rule])];
    for (const entry of entries) {
      assert.ok(entry.source && entry.source.length > 10, rule.id + ' has no source');
      assert.match(entry.source_url, /^https:\/\//, rule.id + ' has no source link');
      assert.match(entry.source_date, /\d{4}-\d{2}-\d{2}/, rule.id + ' has no date');
    }
  }
});

test('the module cannot produce a condition name: no such export, no such vocabulary', () => {
  const exports = Object.keys({ LIMITS, NO_RULE, RULES, planFor, planHtml });
  for (const name of exports) {
    assert.ok(!/diagnos|condition|differential|impression|suggest/i.test(name),
      'the public module exports something that can name a condition: ' + name);
  }
  // The plan's own output carries tests, reasons and limits. A condition word in the source would
  // be the first step back to the card we deleted.
  assert.ok(!/diagnos(is|es)\b/i.test(SRC.replace(/\/\/.*$/gm, '')), 'the public module talks about diagnosing');
});

test('a description with no rule says so, in three beats, and still names nothing', () => {
  const plan = planFor({ story: 'my knee hurts when I climb stairs' });
  const en = planHtml(plan, 'en');
  const ar = planHtml(plan, 'ar');
  assert.ok(en.length > 0, 'the section vanished instead of saying it has no rule');
  assert.match(en, /no rule for this description/);
  assert.match(en, /cannot tell you what you have/);
  assert.match(en, /clinician decides what to do next/);
  assert.ok(!/sorry|apolog|coming soon|we are adding|working on/i.test(en), 'the no-rule line apologises or promises');
  assert.match(ar, /مفيش عندها قاعدة/);
  assert.match(ar, /ولا تقولك عندك إيه/);
  assert.match(ar, /للدكتور/);
  for (const [lang, html] of [['en', en], ['ar', ar]]) {
    assert.ok(!/cancer|tumour|tumor|infection|migraine|diagnosis/i.test(html), lang + ' no-rule card names a condition');
  }
});

test('the card renders in both languages and ends with what it cannot do', () => {
  const plan = planFor({ story: 'sore throat' });
  const en = planHtml(plan, 'en');
  const ar = planHtml(plan, 'ar');
  assert.match(en, /cannot examine you/);
  assert.match(ar, /[\u0600-\u06FF]/);
  assert.match(ar, /ما تقدرش تكشف عليك/);
  assert.ok(en.includes('https://www.nice.org.uk/guidance/ng84'));
});

test('both pages show the plan and neither has the old card', () => {
  const landing = readFileSync(new URL('../atlas-pages/homzdoctor.js', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../atlas-homz/homzdoctor/app.js', import.meta.url), 'utf8');
  assert.match(landing, /import\('\/homzdoctor\/test-plan\.mjs'\)/, 'the landing page does not load the plan');
  assert.match(app, /import\('\.\/test-plan\.mjs'\)/, 'the case page does not load the plan');
  for (const [name, src] of [['landing', landing], ['case', app]]) {
    assert.ok(!/TOPICS_HIDDEN/.test(src), name + ' still carries the hide flag instead of the plan');
    assert.ok(!/topicsHtml\(/.test(src), name + ' still calls the old condition card');
  }
});
