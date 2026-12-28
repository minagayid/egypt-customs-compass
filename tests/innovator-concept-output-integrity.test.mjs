import test from 'node:test';
import assert from 'node:assert/strict';
import { parseConcepts, conceptResult } from '../functions/_lib/innovator-concepts.mjs';

const source = 'text:fictional-desk-organizer';
const unlisted = 'text:fictional-unselected-notes';
const allowed = [source];
const text = new Map([[source, 'A shallow tray supports notebooks. A folding divider separates papers. A removable clip holds pencils.']]);
const concept = (title, parts, description, element) => ({
  title, abstract: 'A fictional desk organizer concept.', description,
  use: 'Organizing a desk.', parts, basedOn: [source],
  takenFrom: [{ id: source, element }],
});
const tray = concept('Tray arrangement', ['shallow tray', 'notebooks'],
  ['Position a shallow tray.', 'Arrange notebooks horizontally.', 'Check that notebooks stay inside.'], 'shallow tray');
const divider = concept('Paper separator', ['folding divider', 'papers'],
  ['Unfold a divider.', 'Insert papers upright.', 'Adjust the separation.'], 'folding divider');
const clip = concept('Pencil holder', ['removable clip', 'pencils'],
  ['Select a removable clip.', 'Group pencils together.', 'Fasten the grouped pencils.'], 'removable clip');
const parse = concepts => parseConcepts({ concepts }, allowed, text);

test('missing or blank named parts are dropped rather than producing a concept without a schematic', () => {
  for (const parts of [undefined, [], [' ', null, {}]]) {
    const result = parse([{ ...tray, parts }]);
    assert.equal(result.ok, false);
    assert.equal(result.concepts.length, 0);
    assert.deepEqual(result.dropped, [{ index: 0, reason: 'incomplete' }]);
  }
});

test('a mixed selected and unlisted citation is rejected rather than silently reconstructed', () => {
  const result = parse([{ ...tray, basedOn: [source, unlisted] }]);
  assert.equal(result.ok, false);
  assert.equal(result.concepts.length, 0);
  assert.deepEqual(result.dropped, [{ index: 0, reason: 'invalid_reference' }]);
});

test('an unlisted derivation is rejected', () => {
  const result = parse([{ ...tray, takenFrom: [...tray.takenFrom, { id: unlisted, element: 'folding divider' }] }]);
  assert.equal(result.concepts.length, 0);
  assert.deepEqual(result.dropped, [{ index: 0, reason: 'invalid_reference' }]);
});

test('malformed siblings leave independent valid concepts available for partial results', () => {
  const result = parse([{ ...tray, parts: [] }, { ...divider, basedOn: [source, unlisted] }, clip]);
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'too_few_sourced_concepts');
  assert.equal(result.concepts.length, 1);
  assert.equal(result.concepts[0].title, clip.title);
  assert.deepEqual(result.concepts[0].basedOn, [source]);
  assert.deepEqual(result.dropped, [{ index: 0, reason: 'incomplete' }, { index: 1, reason: 'invalid_reference' }]);
});

test('three valid independent concepts preserve their parts, source and illustrative output labels', () => {
  const parsed = parse([tray, divider, clip]);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.concepts.length, 3);
  for (const value of parsed.concepts) {
    assert.deepEqual(value.basedOn, [source]);
    assert.ok(value.parts.length > 0);
    assert.ok(value.imagePrompt.includes(value.parts[0]));
    assert.equal(Number.isInteger(value.imageSeed), true);
  }
  const result = conceptResult(parsed, []);
  assert.equal(result.labels.schematic, 'illustrative_not_to_scale');
  assert.equal(result.labels.drawing, 'not_a_manufacturing_drawing');
});
