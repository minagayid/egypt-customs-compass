// P-02: a manifest on disk that cannot be matched to the screen is provenance for us, not for the
// reader. The case identifier must appear on the page, in the mesh and in the report.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toObj } from '../atlas-homz/procad/prep.mjs';
import { buildReport, reportJson } from '../atlas-homz/procad/report.mjs';

const CASE = 'PC-b6acf9-e1db1b';
const surface = { points: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), indices: new Uint32Array([0, 1, 2]), occupied: 3 };

test('the mesh file carries the case identifier and both input hashes', () => {
  const obj = toObj(surface, { views: 'test', case_id: CASE, inputs: 'A b6acf950ca85 C e1db1bc685b8' });
  assert.match(obj, new RegExp('^# case: ' + CASE + '$', 'm'), 'the .obj header names the case');
  assert.match(obj, /^# inputs: A b6acf950ca85 C e1db1bc685b8$/m, 'the .obj header names both inputs');
});

test('the report carries the same identifier', () => {
  const report = buildReport({
    surface,
    views: [
      { slot: 'A', name: 'a.png', width: 64, height: 64, angle_deg: -10, sha256: 'b6acf950ca85' },
      { slot: 'C', name: 'c.png', width: 64, height: 64, angle_deg: 10, sha256: 'e1db1bc685b8' },
    ],
    case_id: CASE,
    run_id: 1,
  });
  const json = JSON.parse(reportJson(report));
  assert.equal(json.source.case_id, CASE, 'the report data carries the case id');
});

test('the page shows the case line in the reader language, built from the two hashes', () => {
  const src = readFileSync(new URL('../atlas-homz/procad/scan.js', import.meta.url), 'utf8');
  // The identifier is derived, not invented: the first six hex of each input hash.
  assert.match(src, /const caseId = 'PC-' \+ String\(run\.a\.sha256 \|\| ''\)\.slice\(0, 6\) \+ '-' \+ String\(run\.c\.sha256 \|\| ''\)\.slice\(0, 6\)/);
  // Every language the scan page is served in has its own words for the line.
  for (const lang of ['en', 'ar', 'de', 'fr', 'es', 'ru', 'hi', "'zh-hans'"]) {
    assert.match(src, new RegExp(lang + ": \\{ label: '[^']+', run: '[^']+'"), `${lang} is missing the case line words`);
  }
  // And it is written into the manifest too, so the download and the screen agree.
  assert.match(src, /case_id: caseId,/);
});
