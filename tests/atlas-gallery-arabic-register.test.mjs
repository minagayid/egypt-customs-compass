// The gallery's Arabic is read by Mina first and is formal everywhere else on the page. One
// colloquial line survived in the scale note ("بتتظبط … مش بمقياس"); this holds the line.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

const raw = execFileSync('python3', ['-c', [
  'import sys, json',
  'sys.path.insert(0, "scripts")',
  'import atlas_form_gallery as g',
  'print(json.dumps({"boundary": g.COPY["ar"][1], "scale": g.SCALE_NOTE["ar"], "inspector": g.INSPECTOR_CLAUSE["ar"]}, ensure_ascii=False))',
].join('\n')], { encoding: 'utf8', cwd: new URL('..', import.meta.url).pathname });
const ar = JSON.parse(raw);
const spoken = /ما فيش|مفيش|بتتظبط|مش بمقياس|لسه|دي\b|ده\b/;

test('the Arabic gallery copy is formal throughout', () => {
  for (const [field, text] of Object.entries(ar)) {
    assert.doesNotMatch(text, spoken, `${field} carries Egyptian colloquial: ${text}`);
  }
});

test('the gallery says these are reference meshes, not scan results, in Arabic', () => {
  assert.match(ar.boundary, /نماذج تشريحية مرجعية/, 'the reference sentence is missing');
  assert.match(ar.boundary, /ليست للاستخدام السريري/, 'the clinical boundary is missing');
  assert.match(ar.scale, /وليس بمقياس الحجم الحقيقي/, 'the scale note must say it is not to scale');
});
