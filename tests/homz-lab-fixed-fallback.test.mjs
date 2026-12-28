// The research lab's answer when the clinical check did not run.
//
// A stranger opening the lab on a day when the five model calls are gone used to get
// "No model result: demo_cap_reached" and nothing else: an error string where an answer goes, on
// the front page of a clinical demo, every day once the allowance is spent.
//
// The cap stays. The page now answers with the fixed warning-pattern screen, labelled as that in
// both languages, and the label must never read as if the model ran.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { fixedScreenText } from '../atlas-homz/homzdoctor/model-lab/fixed-screen.mjs';

const THROAT = { id: 'throat', intake: { story: 'FICTIONAL: sore throat and fever for two days', age: '18-64', duration: 'd2', severity: 3 } };
const SWELLING = { id: 'swelling', intake: { story: 'my lower left back tooth has hurt for four days and my cheek is swollen', age: '18-64', duration: 'd2', severity: 6 } };
const LAB = readFileSync(new URL('../atlas-homz/homzdoctor/model-lab/lab.js', import.meta.url), 'utf8');
const HTML = readFileSync(new URL('../atlas-homz/homzdoctor/model-lab/index.html', import.meta.url), 'utf8');

test('the fallback says, in both languages, that the clinical check did not run', () => {
  const out = fixedScreenText(THROAT, 'demo_cap_reached');
  assert.match(out.en, /The clinical check did not run this time/);
  assert.match(out.en, /fixed warning-pattern screen only/);
  assert.match(out.en, /It is not a model reading/);
  assert.match(out.ar, /الفحص السريري مشتغلش المرة دي/);
  assert.match(out.ar, /ده مش قراية موديل/);
  // The reason is stated in words a reader owns, and the internal code never reaches the page.
  /* The sentence has to name which limit ran out. The old wording said the demonstration's
     allowance was used up, which read as the model's allowance and was false when the model still
     had 9,920 neurons. Both halves are asserted: the page's own limit, and that the model is fine. */
  assert.match(out.en, /fixed number of tries a day/);
  assert.match(out.en, /The model itself is fine/);
  assert.doesNotMatch(out.en, /allowance for the day is used up/);
  assert.match(out.ar, /عدد محدد من المحاولات في اليوم/);
  assert.match(out.ar, /الموديل نفسه شغال كويس/);
  for (const text of [out.en, out.ar]) assert.doesNotMatch(text, /demo_cap_reached|timeout|provider/i);
  assert.equal(out.code, 'demo_cap_reached', 'the code comes back for a data attribute only');
});

test('and it is the real rule table answering, not a placeholder', () => {
  const throat = fixedScreenText(THROAT, 'demo_cap_reached');
  assert.equal(throat.level, 'routine');
  assert.deepEqual(throat.patterns, []);
  const swelling = fixedScreenText(SWELLING, 'timeout');
  // A swollen cheek with a tooth behind it is the dental swelling rule, an emergency since
  // 25 December (SDCEP: facial swelling is an emergency), so the fallback prints that level.
  assert.equal(swelling.level, 'emergency');
  assert.ok(swelling.patterns.length >= 1, 'the swelling case matches a real pattern');
  assert.match(swelling.en, /Level: emergency/);
  assert.match(swelling.ar, /المستوى: طارئ/);
});

test('the label never borrows the wording of a model reading', () => {
  const out = fixedScreenText(THROAT, 'demo_cap_reached');
  for (const text of [out.en, out.ar]) {
    assert.doesNotMatch(text, /Live response/);
    assert.doesNotMatch(text, /independent verification required/i);
    assert.doesNotMatch(text, /\bprovider\b/i);
    assert.doesNotMatch(text, /severity_class/);
  }
});

test('the lab uses it on every failure, not only the cap', () => {
  // One catch covers the cap, a timeout and a provider fault, and the result box gets the
  // labelled answer rather than the error string.
  assert.match(LAB, /import \{ fixedScreenText \} from '\.\/fixed-screen\.mjs'/);
  assert.match(LAB, /catch\(e\)\{[\s\S]{0,900}?fixedScreenText\(/);
  assert.doesNotMatch(LAB, /No model result: /, 'the old error-only line is gone');
  assert.match(LAB, /The clinical check did not run this time\. The fixed screen answered instead/);
  // The heading above the answer must not say "model output" when no model ran, and the Arabic
  // block gets its own right-to-left element so its punctuation lands at the right end.
  assert.match(LAB, /TITLE_FIXED=\{"en":"2 · Fixed fictional example — no model response"/);
  assert.match(LAB, /setTitle\(TITLE_FIXED\)/);
  // The heading's Arabic is its own element, so it wraps on its own line and not inside English.
  assert.match(HTML, /<span id="result-title-ar" dir="rtl" lang="ar" style="display:block">/);
  assert.match(HTML, /<span id="result-title-en" style="display:block">/);
  // The reason code goes to a data attribute, not to the visible text.
  assert.match(LAB, /result\.dataset\.reason=fixed\.code/);
  assert.match(LAB, /pre\.dir=b\.lang==='ar'\?'rtl':'ltr'/);
  // A module, so the fallback is imported rather than copied.
  assert.match(HTML, /<script type="module" src="\/homzdoctor\/model-lab\/lab\.js">/);
});
