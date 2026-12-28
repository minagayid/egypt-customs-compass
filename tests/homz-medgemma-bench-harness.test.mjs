// The benchmark harness, tested without weights.
//
// tools/medgemma-bench/run.sh is the artefact that says what MedGemma costs on a given machine, and it
// is the one thing in this repo that could quietly start a download. Nothing here has weights, so what
// is testable is the part that matters before any weights exist: it refuses instead of guessing, its
// refusals are the recorded ones, it never reaches the network, and the synthetic case says on the
// image, in the file and in the README that it is not a clinical test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const run = new URL('tools/medgemma-bench/run.sh', root);
const caseFile = JSON.parse(readFileSync(new URL('tools/medgemma-bench/case.json', root), 'utf8'));
const readme = readFileSync(new URL('tools/medgemma-bench/README.md', root), 'utf8');

function attempt(env) {
  try {
    const out = execFileSync('bash', [run.pathname, '--dry-run'], { encoding: 'utf8', env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    return { code: 0, text: out };
  } catch (error) {
    return { code: error.status, text: `${error.stdout || ''}${error.stderr || ''}` };
  }
}

test('with no weights named, the harness refuses and says what to point it at', () => {
  const out = attempt({ MODEL: '', MMPROJ: '' });
  assert.notEqual(out.code, 0);
  assert.match(out.text, /MODEL is not set/);
  assert.match(out.text, /Q4_K_XL|IQ2_M/);
});

test('a dry run with weights that are not there does not start a download', () => {
  const out = attempt({ MODEL: '/tmp/does-not-exist.gguf', MMPROJ: '/tmp/does-not-exist-mmproj.gguf' });
  assert.notEqual(out.code, 0);
  for (const verb of ['curl', 'wget', 'huggingface.co', 'https://']) {
    assert.equal(out.text.includes(verb), false, `${verb} appeared in the harness output`);
  }
  assert.match(out.text, /not found|does not exist|missing|Refusing/i);
});

test('the synthetic case carries all three input paths and says what it is', () => {
  assert.deepEqual(Object.keys(caseFile).sort(), ['expect_shape', 'id', 'image', 'image_note', 'labs', 'note', 'patient', 'question', 'why_this_case']);
  assert.ok(caseFile.patient.story && caseFile.patient.age_band && caseFile.patient.sex);
  assert.ok(Array.isArray(caseFile.labs) && caseFile.labs.length >= 3);
  assert.ok(caseFile.labs.every((row) => row.name && row.unit && Number.isFinite(row.value)));
  assert.match(caseFile.note, /not a clinical test/i);
  assert.match(caseFile.image_note, /SYNTHETIC/i);
  assert.deepEqual(Object.keys(caseFile.expect_shape).sort(), ['cannot_tell', 'differential', 'supporting_findings']);
});

test('the image exists, is a PNG, and the README does not claim clinical correctness', () => {
  const image = new URL(`tools/medgemma-bench/${caseFile.image}`, root);
  assert.equal(existsSync(image), true);
  const head = readFileSync(image).subarray(0, 8);
  assert.deepEqual([...head], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.match(readme, /not_measured|clinical correctness/i);
  assert.match(readme, /synthetic/i);
});
