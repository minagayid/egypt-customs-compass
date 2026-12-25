import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const picker = JSON.parse(readFileSync(new URL('../data/dentaloop/lab-picker.json', import.meta.url), 'utf8'));

test('the file holds the number of labs it says it holds', () => {
  assert.equal(picker.labs.length, picker.count);
  assert.ok(picker.labs.length > 0);
});

test('every row names itself, its country, its licence and its attribution', () => {
  for (const lab of picker.labs) {
    assert.ok(lab.id, 'a row without an id cannot be referenced by a case');
    assert.ok(lab.name && lab.name.trim(), 'a row without a name is not a pickable lab');
    assert.ok(lab.country, lab.id + ': no country');
    assert.ok(lab.licence, lab.id + ': no licence');
    assert.ok(lab.attribution, lab.id + ': no attribution sentence');
    assert.ok(Array.isArray(lab.sources) && lab.sources.length > 0, lab.id + ': no source');
  }
});

test('no id appears twice, because a duplicate makes the picker ambiguous', () => {
  const ids = picker.labs.map((l) => l.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('the exclusions are recorded, not silently dropped', () => {
  const excluded = picker.excluded;
  const size = Array.isArray(excluded) ? excluded.length : String(excluded || '').trim().length;
  assert.ok(size > 0, 'a subset with no record of what was left out cannot be audited');
  assert.ok(picker.rule, 'the rule that produced the subset has to travel with it');
});
