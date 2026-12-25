// The disagreement warning: when a pasted line's own words and the code printed in it point at
// different headings, the answer says so with both readings and marks neither correct.
//
// The guardrails are the point. Stripping digits from free text is where this goes wrong, so
// each one is tested by an input that must NOT be treated as a code.

import test from 'node:test';
import assert from 'node:assert/strict';

import { findCodeInLine, disagreementNote } from '../lib/customs/disagreement.mjs';

test('a code with a description around it is found, and the description survives', () => {
  const a = findCodeInLine('Thermostatically controlled valves for central heating radiators 8481.80.40.90');
  assert.equal(a.found, true);
  assert.equal(a.ambiguous, false);
  assert.equal(a.code, '8481804090');
  assert.match(a.rest, /Thermostatically controlled valves/);
  assert.doesNotMatch(a.rest, /8481/);

  const b = findCodeInLine('stainless screws 848180 for industrial use');
  assert.equal(b.found, true);
  assert.equal(b.code, '848180');
  assert.match(b.rest, /stainless screws/);
});

test('a number followed by a unit is a measurement, not a code', () => {
  for (const line of [
    'screws 4mm stainless',
    'bottle 25ml PET',
    'cable 1000mm copper',
    'motor 15kw three phase',
    'generator 150kva silent',
    'pipe 2000 kg lot',
    'discount 15% on order',
  ]) {
    const r = findCodeInLine(line);
    assert.equal(r.found, false, `${line} was read as a code`);
  }
});

test('stripping the number must leave a description, not a fragment', () => {
  const r = findCodeInLine('848180');
  assert.equal(r.found, true);
  assert.equal(r.ambiguous, true);
  assert.match(r.reason, /too few words/);

  const s = findCodeInLine('steel 848180');
  assert.equal(s.ambiguous, true, 'one word left is a fragment, not a description');
});

test('a number after a model or type word is not read as a code', () => {
  for (const line of ['hydraulic pump model 6000 for excavator', 'valve type 2200 brass body']) {
    const r = findCodeInLine(line);
    assert.equal(r.found, true);
    assert.equal(r.ambiguous, true, line);
    assert.match(r.reason, /model or type/);
  }
});

test('two code-shaped numbers make the line ambiguous rather than picking one', () => {
  const r = findCodeInLine('pump 8413 8414 for water');
  assert.equal(r.found, true);
  assert.equal(r.ambiguous, true);
  assert.match(r.reason, /more than one/);
});

test('an ordinary description carries no code at all', () => {
  for (const line of [
    'Thermostatically controlled valves for central heating radiators',
    'cotton shirting fabric 100% cotton',
    'led panel light 600x600',
  ]) {
    assert.equal(findCodeInLine(line).found, false, line);
  }
});

test('the note names both readings and calls neither one correct', () => {
  const note = disagreementNote({ code: '551311', codeHeading: '5513',
    codeWording: 'Woven fabrics of synthetic staple fibres', wordHeading: '5208',
    wordWording: 'Woven fabrics of cotton, 85% or more by weight of cotton' });
  assert.match(note, /disagrees with itself/);
  assert.match(note, /5513/);
  assert.match(note, /5208/);
  assert.match(note, /Neither reading is being treated as correct/);
  assert.doesNotMatch(note, /confidence/i);
});
