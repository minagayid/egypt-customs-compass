// Which duty rate a page applies when a code carries more than one.
//
// Canada lists a General Tariff rate and an MFN rate for the same code, and the
// General Tariff applies only to origins without most-favoured-nation status.
// The page used to apply whichever duty row came first in the file, which for
// 01012100 meant quoting 35% where the honest answer is Free. These tests pin
// the selection so that cannot come back, and they pin the other direction too:
// an agreement that genuinely applies must still apply.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import { linesFromRows } from '../lib/customs/store.mjs';
import { rateSummary } from '../lib/customs/calc.mjs';

const readChapter = (jurisdiction, chapter) =>
  JSON.parse(fs.readFileSync(new URL(`../data/tariffs/${jurisdiction}/chapters/ch-${chapter}.json`, import.meta.url), 'utf8'));

const dutyParts = (summary) => summary.parts.filter((p) => p.component === 'duty');

test('Canada: an unknown origin gets the MFN rate, not the General Tariff', () => {
  const line = linesFromRows(readChapter('ca', '01')).find((l) => l.code === '01012100');
  assert.ok(line, 'code 01012100 should be in the Canada chapter');
  const parts = dutyParts(rateSummary(line, { origin: null }));
  const applied = parts.filter((p) => p.applied);
  assert.equal(applied.length, 1, 'exactly one duty rate should be applied');
  assert.equal(applied[0].rate_text, 'Free');
  const general = parts.find((p) => p.percent === 35);
  assert.equal(general.applied, false, 'the General Tariff rate must not be applied by default');
});

test('Canada: a US origin still gets MFN, because the General Tariff does not cover it', () => {
  const line = linesFromRows(readChapter('ca', '01')).find((l) => l.code === '01012100');
  const applied = dutyParts(rateSummary(line, { origin: 'US' })).filter((p) => p.applied);
  assert.equal(applied.length, 1);
  assert.equal(applied[0].rate_text, 'Free');
});

test('United States: column-2 is not applied where the MFN rate exists', () => {
  // Latent until the US schedule is served by the route, and pinned now so it
  // cannot go live with the old behaviour.
  const line = linesFromRows(readChapter('us', '01')).find((l) => l.code === '0101904000');
  assert.ok(line, 'code 0101904000 should be in the US chapter');
  const parts = dutyParts(rateSummary(line, { origin: null }));
  const applied = parts.filter((p) => p.applied);
  assert.equal(applied.length, 1);
  assert.equal(applied[0].percent, 4.5, 'the MFN rate is the ordinary one');
  const columnTwo = parts.find((p) => p.percent === 20);
  assert.equal(columnTwo.applied, false);
});

test('an agreement that genuinely applies is still applied', () => {
  // A hand-built line, so the assertion is about selection and not about which
  // agreement happens to be in today's store: an ordinary rate plus a named
  // agreement that covers TR.
  const line = {
    code: '9999999999',
    components: [
      { component: 'duty', regime: 'mfn', origin_scope: 'most-favoured-nation', method: 'ad_valorem', rate_bps: 3000, raw: '30%', ordinary: true, selector: { by: 'default' } },
      { component: 'duty', regime: 'preferential', origin_scope: 'Turkey agreement', method: 'ad_valorem', rate_bps: 0, raw: '0%', eligibility_note: 'TR', selector: { by: 'origin', scope: 'Turkey agreement' } },
    ],
  };
  const withOrigin = dutyParts(rateSummary(line, { origin: 'TR' })).filter((p) => p.applied);
  assert.equal(withOrigin.length, 1);
  assert.equal(withOrigin[0].percent, 0, 'the agreement rate applies to a qualifying origin');

  const withoutOrigin = dutyParts(rateSummary(line, { origin: null })).filter((p) => p.applied);
  assert.equal(withoutOrigin.length, 1);
  assert.equal(withoutOrigin[0].percent, 30, 'without an origin the ordinary rate applies');
});
