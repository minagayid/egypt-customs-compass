// Two things the gate found while reading the stored case on the clinician page.
//
// The severity row printed "How bad, 0 to 10" with a blank value and "/ 10" after it, which reads
// as a number that went missing. An empty string is not an answer, and the renderer treated it as
// one. And the clinician's page carried the person's line - "Your case is saved. No clinician is on
// call, so nobody will reply on this page" - which is written for the person waiting, not for the
// clinician doing the reviewing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

globalThis.document = { documentElement: { lang: 'en' } };
const { renderCase, statusBanner, severityValue } = await import('../atlas-homz/homzdoctor/render.js');
const JS = readFileSync(new URL('../atlas-homz/homzdoctor/clinic.js', import.meta.url), 'utf8');

const caseWith = (intake) => ({ id: 'b423a352-d946-4df2-8f0b-f9ad1338e307', revision: 1, status: 'waiting',
  clinic_tenant: 'staging-clinic', fixture_class: 'operator_seeded_synthetic',
  intake: { main: 'jaw ache', age: '18-64', duration: 'd3', ...intake }, triage: { level: 'routine', matches: [] } });

test('an absent severity is absent, and a real one is printed with its unit', () => {
  assert.equal(severityValue(''), null, 'an empty string counted as a value');
  assert.equal(severityValue('   '), null);
  assert.equal(severityValue(null), null);
  assert.equal(severityValue('abc'), null);
  assert.equal(severityValue('6'), 6);
  assert.equal(severityValue(0), 0, 'a real zero was thrown away');
  for (const missing of ['', '   ', null, undefined, 'abc']) {
    assert.doesNotMatch(renderCase(caseWith({ severity: missing })), /\/ 10/, `severity ${JSON.stringify(missing)} printed a unit with no value`);
  }
  assert.match(renderCase(caseWith({ severity: 6 })), /6<\/b> \/ 10/);
});

test('an absent age band prints the words, not the lookup key', () => {
  const html = renderCase(caseWith({ age: '' }));
  assert.doesNotMatch(html, />age\.</, 'the page printed the raw age key');
  assert.match(html, /Not given|not given/i);
});

test('the clinician banner carries the clinician note, the person banner carries theirs', () => {
  const record = caseWith({ severity: 6 });
  const patient = statusBanner(record);
  const clinician = statusBanner(record, { clinician: true });
  assert.match(patient, /No clinician is on call/, 'the person lost their line');
  assert.doesNotMatch(clinician, /No clinician is on call/, 'the clinician was shown the patient line');
  assert.doesNotMatch(clinician, /nobody will reply/i);
  assert.match(clinician, /waiting for your review/i);
  // The status itself is on both, so the banner still says what the case is.
  assert.match(clinician, /Saved for review/i);
  // The emergency note keeps its meaning for each audience.
  const emergency = { ...record, triage: { level: 'emergency', matches: [] } };
  assert.doesNotMatch(statusBanner(emergency, { clinician: true }), /Do not wait for a review on this page/);
});

test('the clinician page asks the banner for the clinician note', () => {
  assert.match(JS, /statusBanner\(record, \{ clinician: true \}\)/, 'the clinician page still shows the person banner');
});

test('a case nobody has reviewed can be reviewed from this page, demonstration or not', () => {
  const draw = JS.slice(JS.indexOf('function drawDetail'), JS.indexOf('function showSourceButton'));
  const gate = draw.slice(draw.indexOf("$('hd-review-actions').hidden = true"));
  assert.doesNotMatch(gate, /state\.demo &&/, 'the review form is still gated on the demonstration');
  assert.match(gate, /if \(!record\.review\)/, 'the review form is not opened for an unreviewed case');
  /* The old rule was that approval is hidden as well as disabled. On 25 December a clinician read
     that as a broken system: a control that is not there cannot say why. It is disabled and carries
     its reason now, and homz-clinic-dead-controls holds that. */
  assert.doesNotMatch(gate, /\$\('hd-approve'\)\.hidden = true/, 'approval is hidden again');
  assert.match(gate, /\$\('hd-approve'\)\.disabled = true/, 'approval is still closed on this pilot');
});

test('the queue row follows the same rule as the case view', () => {
  // The row printed "How bad, 0 to 10 /10" for a record with no severity, which is the same blank
  // value with a unit the case view used to print. Both ask the one function now.
  const row = JS.slice(JS.indexOf('function drawQueue'), JS.indexOf('function drawCase'));
  assert.match(row, /severityValue\(c\.severity\) === null \? ''/, 'the queue row still prints a unit for an absent severity');
  assert.doesNotMatch(row, /esc\(c\.severity\)\}\/10/, 'the queue row prints the raw severity');
});
