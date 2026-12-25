// On 25 December a clinician signed in, could not see what the model suggested, could not approve
// anything, and could not move a case out of review. The queue was a rebuilt demonstration case,
// so nothing could move - but two controls on the case page were wrong on any deployment:
//
//   - "Run the clinical check" is drawn by the shared case card. The person's page wires it; the
//     clinician page never did, so pressing it made no request at all and said nothing. A dead
//     control with no message is what reads as a broken system.
//   - "Approve this case" was hidden as well as disabled, by a decision in this file that the
//     pilot records corrections only. The decision may be right; hiding it is not, because the
//     clinician then cannot tell "not allowed" from "not working".
//
// This holds the page's own answer to both, at source level, because the wiring is what failed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const js = readFileSync(new URL('../atlas-homz/homzdoctor/clinic.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('../atlas-homz/homzdoctor/clinic/index.html', import.meta.url), 'utf8');

test('the clinician page answers the clinical-check button it renders', () => {
  assert.match(js, /closest\('\[data-act="assess"\]'\)/,
    'nothing handles the assess button on the clinician page: it renders and does nothing');
  const handler = js.slice(js.indexOf("closest('[data-act=\"assess\"]')"));
  assert.match(handler.slice(0, 900), /say\(lang === 'ar'/,
    'the handler must say something in words, in both languages');
  assert.match(handler.slice(0, 900), /runs when the case is written/,
    'the message has to say where the check does run');
});

test('approval is closed in words, not hidden', () => {
  assert.doesNotMatch(js, /\$\('hd-approve'\)\.hidden = true/,
    'hiding the approve button leaves a clinician unable to tell "not allowed" from "not working"');
  assert.match(js, /\$\('hd-approve'\)\.disabled = true/, 'approval is still closed on this pilot');
  assert.match(html, /id="hd-approve"[^>]*disabled[^>]*aria-describedby="hd-approve-why"/,
    'the disabled button must point at the reason');
  assert.match(html, /id="hd-approve-why"[^>]*>[^<]*Approval is not open/,
    'the reason itself has to be on the page');
});

test('the approve button explains itself without calling the site a pilot', () => {
  for (const file of ['../atlas-homz/homzdoctor/clinic/index.html',
                      '../atlas-homz/ar/homzdoctor/clinic/index.html']) {
    const html = readFileSync(new URL(file, import.meta.url), 'utf8');
    const why = html.match(/id="hd-approve-why"[^>]*>([^<]*)</);
    assert.ok(why, `${file}: the reason is gone`);
    assert.doesNotMatch(why[1], /pilot|trial|تجريب|بايلوت/i, `${file}: the reason still frames the site as a trial`);
  }
});
