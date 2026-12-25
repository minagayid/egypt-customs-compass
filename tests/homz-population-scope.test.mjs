// Every rule carries the population its own source wrote it for, and the screen only lets a rule
// speak for a visitor whose age band matches. Two directions matter and both are tested here: a
// children's rule must not decide an adult's case, and the gate must never silence the screen when
// the page does not know the band, because that is the one failure this page cannot have.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RULES, POPULATION, populationAllows, screen } from '../lib/homz/redflags.mjs';

const BANDS = ['0-1', '2-11', '12-17', '18-64', '65+'];
const CHILD = new Set(['0-1', '2-11', '12-17']);

test('every rule is tagged, and the map has no rules that no longer exist', () => {
  const ids = new Set(RULES.map((r) => r.id));
  for (const id of ids) assert.ok(POPULATION[id], `${id} has no population entry`);
  for (const id of Object.keys(POPULATION)) assert.ok(ids.has(id), `${id} is tagged but is not a rule`);
  for (const [id, population] of Object.entries(POPULATION)) {
    assert.ok(['child', 'adult', 'any'].includes(population), `${id} carries "${population}"`);
  }
});

test('no rule claims a population its page did not state', () => {
  // Every rule whose source is a children's page is 'child'; nothing is 'adult' because no page in
  // this table states an adult-only population, and inventing one would be the same defect in the
  // other direction. A page that states adults later gets 'adult' and this test moves with it.
  const child = Object.entries(POPULATION).filter(([, p]) => p === 'child').map(([id]) => id).sort();
  assert.deepEqual(child, [
    'apnoea', 'chest-recession', 'cyanosis', 'drowsy-few-words', 'fall-vomiting', 'fever-stiff-neck',
    'infant-abnormal-breathing', 'infant-fall-from-height', 'ingested-poison', 'limp-unresponsive-with-fever',
    'neck-muscle-breathing',
    'wheeze',
  ]);
});

test('a childrens rule is silent for an adult and loud for a child', () => {
  const sentence = 'There are pauses in breathing while he sleeps.';
  for (const band of ['0-1', '2-11', '12-17']) {
    assert.equal(screen(sentence, { age: band }).level, 'emergency', `apnoea silent at ${band}`);
  }
  for (const band of ['18-64', '65+']) {
    const result = screen(sentence, { age: band });
    assert.ok(!result.matches.some((m) => m.id === 'apnoea'), `apnoea fired at ${band}`);
  }
});

test('an unknown band keeps every rule, so the screen never goes quiet on a missing field', () => {
  const sentence = 'There are pauses in breathing while he sleeps.';
  assert.equal(screen(sentence, {}).level, 'emergency');
  assert.equal(screen(sentence, { age: '' }).level, 'emergency');
  assert.equal(screen(sentence, { age: 'unknown' }).level, 'emergency');
});

test('a rule with no population in its page still speaks for everyone', () => {
  const sentence = 'I have chest pain that does not go away.';
  for (const band of BANDS) {
    assert.equal(screen(sentence, { age: band }).level, 'emergency', `chest pain silent at ${band}`);
  }
});

test('gating a childrens rule never silences a rule that does cover the band', () => {
  // The same sentence carries a children's sign and a general one: the general one still answers.
  const sentence = 'My child has a fever with a stiff neck and is grunting with every breath.';
  const child = screen(sentence, { age: '2-11' });
  const adult = screen(sentence, { age: '18-64' });
  assert.equal(child.level, 'emergency');
  assert.ok(child.matches.some((m) => m.id === 'fever-stiff-neck'));
  assert.ok(!adult.matches.some((m) => m.id === 'fever-stiff-neck'));

  // And a rule whose page states both populations still speaks for both.
  const drowsy = 'I feel more drowsy than usual and it is hard to wake me.';
  assert.equal(screen(drowsy, { age: '18-64' }).level, 'emergency');
  assert.equal(screen(drowsy, { age: '2-11' }).level, 'emergency');
});

test('the gate is a filter on the rule table, not a new floor', () => {
  // With no band the compiled table answers exactly as it did before the gate existed: every rule
  // that matches is reported.
  const sentence = 'There are pauses in breathing while he sleeps.';
  const all = screen(sentence, {});
  assert.ok(all.matches.some((m) => m.id === 'apnoea'));
  assert.equal(populationAllows({ population: 'child' }, ''), true);
  assert.equal(populationAllows({ population: 'child' }, '2-11'), true);
  assert.equal(populationAllows({ population: 'child' }, '18-64'), false);
  assert.equal(populationAllows({ population: 'any' }, '18-64'), true);
});
