// Synthetic fixtures for the clinical matrix: generated, marked, and checked for anything that looks
// like a real identifier. HomzDoctor and DentaLoop are exercised with synthetic cases only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assertFixtures, checkFixtures, makeFixtures } from '../tools/make-clinical-fixtures.mjs';

const MATRIX = JSON.parse(readFileSync(new URL('../clinical-matrix.json', import.meta.url), 'utf8'));
const FIXTURES = makeFixtures(MATRIX);

test('the generated fixtures pass their own validator', () => {
  assert.deepEqual(checkFixtures(FIXTURES, MATRIX), []);
});

test('every state of both clinical projects is covered', () => {
  for (const project of ['homzdoctor', 'dentaloop']) {
    for (const state of MATRIX.projects[project]) {
      assert.ok(FIXTURES.some((f) => f.project === project && f.state === state), project + ':' + state);
    }
  }
});

test('every fixture is marked synthetic and every identifier is synthetic-shaped', () => {
  for (const fixture of FIXTURES) {
    assert.equal(fixture.synthetic, true, fixture.id);
    assert.match(fixture.id, /^syn-/);
    assert.match(fixture.clinic, /^syn-/);
    assert.match(fixture.subject, /^syn-/);
  }
});

test('two clinics per project, so a cross-clinic case is representable', () => {
  const clinics = new Set(FIXTURES.map((f) => f.project + ':' + f.clinic));
  assert.equal(clinics.size, 4);
});

test('a fixture carrying a real-looking email is refused', () => {
  const broken = JSON.parse(JSON.stringify(FIXTURES));
  broken[0].body = 'synthetic case, patient m@example.com';
  assert.ok(checkFixtures(broken, MATRIX).some((p) => /looks like a real identifier/.test(p.problem)));
});

test('a fixture that is not marked synthetic is refused', () => {
  const broken = JSON.parse(JSON.stringify(FIXTURES));
  broken[1].synthetic = false;
  assert.ok(checkFixtures(broken, MATRIX).some((p) => /not marked synthetic/.test(p.problem)));
});

test('a state with no fixture is refused', () => {
  const broken = FIXTURES.filter((f) => !(f.project === 'dentaloop' && f.state === 'delivered'));
  assert.ok(checkFixtures(broken, MATRIX).some((p) => /no fixture covers this state/.test(p.problem)));
});

test('a fixture in a state the matrix does not declare is refused', () => {
  const broken = JSON.parse(JSON.stringify(FIXTURES));
  broken[0].state = 'limbo';
  assert.ok(checkFixtures(broken, MATRIX).some((p) => /state not in the matrix/.test(p.problem)));
});

test('assertFixtures throws rather than returning quietly', () => {
  assert.throws(() => assertFixtures([{ id: 'real-1', project: 'homzdoctor', state: 'filed', synthetic: false }], MATRIX));
});
