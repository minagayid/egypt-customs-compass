import test from 'node:test';
import assert from 'node:assert/strict';
import { parseConcepts } from '../functions/_lib/innovator-concepts.mjs';

/* The model padded five concepts out of three records by restating one. The guard
   checked sources, not sameness, so the repeat passed. A near-duplicate is now
   dropped in the parser and said to be one. */

const steps = (n, base) => Array.from({ length: n }, (_, i) => `${base} step ${i + 1} with the same rail bracket and lithium battery pack`);

const concept = (title, base) => ({
  title,
  abstract: `${title} cleans panels on a rail.`,
  description: steps(6, base),
  use: 'cleans solar panels',
  parts: ['roller brush', 'rail bracket', 'lithium battery'],
  basedOn: ['doi:10.1/a'],
  takenFrom: [{ id: 'doi:10.1/a', element: 'rail bracket' }],
});

test('a concept that restates one already kept is dropped as a near-duplicate', () => {
  const raw = JSON.stringify({ concepts: [concept('Roller brush robot', 'clean'), concept('Roller brush robot variant', 'clean')] });
  const parsed = parseConcepts(raw, ['doi:10.1/a'], null);
  assert.equal(parsed.concepts.length, 1, 'one idea, written twice, is one concept');
  assert.equal(parsed.dropped.filter((d) => d.reason === 'near_duplicate').length, 1);
  assert.equal(parsed.written, 2, 'the count of what the model wrote still shows two');
});

test('two different machines that share a part are both kept', () => {
  const raw = JSON.stringify({
    concepts: [concept('Roller brush robot', 'clean'), concept('Spray wash rig', 'spray')],
  });
  const parsed = parseConcepts(raw, ['doi:10.1/a'], null);
  assert.equal(parsed.concepts.length, 2, 'sharing a rail and a battery does not make two ideas one');
  assert.equal(parsed.dropped.length, 0);
});
