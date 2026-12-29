// Synthetic fixtures for the clinical matrix, generated rather than typed, so no real record can be
// copied into a test by accident. Every fixture is marked synthetic and every identifier is `syn-`.
import { readFileSync } from 'node:fs';

const IDENTIFIER = /^syn-[a-z0-9-]{3,40}$/;
const REAL_LOOKING = [/@/, /\b\d{7,}\b/, /\b[0-9]{14}\b/];

export function makeFixtures(matrix, { clinicsPerProject = 2, subjectsPerClinic = 2 } = {}) {
  const fixtures = [];
  let counter = 0;
  for (const [project, states] of Object.entries(matrix.projects)) {
    if (project === 'nonclinical') continue;
    for (let clinic = 1; clinic <= clinicsPerProject; clinic += 1) {
      const clinicId = 'syn-clinic-' + project.slice(0, 2) + '-' + clinic;
      for (let subject = 1; subject <= subjectsPerClinic; subject += 1) {
        const subjectId = 'syn-subject-' + project.slice(0, 2) + '-' + clinic + '-' + subject;
        for (const state of states) {
          counter += 1;
          fixtures.push({
            id: 'syn-case-' + String(counter).padStart(4, '0'),
            project, clinic: clinicId, subject: subjectId, filer: clinicId,
            state, kind: 'case', body: 'synthetic case, state ' + state, synthetic: true,
          });
        }
      }
    }
  }
  return fixtures;
}

export function checkFixtures(fixtures, matrix) {
  const problems = [];
  const say = (id, problem) => problems.push({ id, problem });
  const seen = new Set();
  const covered = new Set();
  for (const fixture of fixtures) {
    if (seen.has(fixture.id)) say(fixture.id, 'duplicate id');
    seen.add(fixture.id);
    if (!IDENTIFIER.test(String(fixture.id))) say(fixture.id, 'id is not synthetic-shaped');
    if (fixture.synthetic !== true) say(fixture.id, 'not marked synthetic');
    for (const field of ['clinic', 'subject', 'filer']) {
      if (!IDENTIFIER.test(String(fixture[field] || ''))) say(fixture.id, field + ' is not synthetic-shaped');
    }
    for (const [field, value] of Object.entries(fixture)) {
      for (const pattern of REAL_LOOKING) if (pattern.test(String(value)) && field !== 'id') say(fixture.id, field + ' looks like a real identifier');
    }
    const states = matrix.projects[fixture.project];
    if (!states) { say(fixture.id, 'unknown project'); continue; }
    if (!states.includes(fixture.state)) say(fixture.id, 'state not in the matrix for ' + fixture.project);
    covered.add(fixture.project + ':' + fixture.state);
  }
  for (const [project, states] of Object.entries(matrix.projects)) {
    if (project === 'nonclinical') continue;
    for (const state of states) if (!covered.has(project + ':' + state)) say(project + ':' + state, 'no fixture covers this state');
  }
  return problems;
}

export function assertFixtures(fixtures, matrix) {
  const problems = checkFixtures(fixtures, matrix);
  if (problems.length) throw new Error('fixture problems:\n' + problems.map((p) => p.id + ': ' + p.problem).join('\n'));
  return true;
}

if (process.argv[1] && process.argv[1].endsWith('make-clinical-fixtures.mjs')) {
  const matrix = JSON.parse(readFileSync(new URL('../clinical-matrix.json', import.meta.url), 'utf8'));
  const fixtures = makeFixtures(matrix);
  assertFixtures(fixtures, matrix);
  process.stdout.write(JSON.stringify({ note: 'Every fixture is synthetic. No real record, patient or clinic is represented.', count: fixtures.length, fixtures }, null, 2) + '\n');
}
