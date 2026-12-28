// I05 from Mina's Round 3 audit: the evidence matcher accepted a contradictory number because
// it compared words, and "20 kPa" and "maximum 10 kPa" share every word a tokeniser keeps.
//
// The audit's own case: a concept asserting 20 kPa from a source whose stated limit is 10 kPa.
// A citation that cites a source against itself is worse than no citation, because it looks
// like evidence.

import test from 'node:test';
import assert from 'node:assert/strict';
import { elementSupported, numericClaims } from '../functions/_lib/innovator-concepts.mjs';

const source = 'The membrane module operates at a maximum pressure of 10 kPa across the test cell, and the flux was measured at 25 °C.';

test('a number the source does not state is not supported by it', () => {
  assert.equal(elementSupported('operates at 20 kPa', source), false, '20 kPa was accepted from a source whose limit is 10 kPa');
  assert.equal(elementSupported('operates at 10 kPa', source), true, 'the stated pressure was refused');
});

test('units are compared as units, not as strings', () => {
  assert.equal(elementSupported('10 KPA across the cell', source), true, 'a different case of the same unit was refused');
  assert.equal(elementSupported('25 ℃', source), true, 'a temperature written with the other degree sign was refused');
  assert.equal(elementSupported('10 psi', source), false, 'a different unit with the same number was accepted');
});

test('the same number under the opposite qualifier is a different claim', () => {
  assert.equal(elementSupported('at least 10 kPa', source), false, 'a minimum was read out of a maximum');
  assert.equal(elementSupported('at most 10 kPa', source), true);
  assert.equal(elementSupported('no more than 10 kPa', source), true);
});

test('an element with no numbers is still judged on its words', () => {
  assert.equal(elementSupported('membrane module across the test cell', source), true);
  assert.equal(elementSupported('turbine blade with a cooling channel', source), false);
});

test('the claims a piece of text makes are the numbers with the units it names', () => {
  const claims = numericClaims('a 12 mm wall, 4.5 % loss, 3 kg mass and 120 rpm');
  assert.deepEqual(claims.map((c) => c.value + c.unit), ['12mm', '4.5%', '3kg', '120rpm']);
  assert.deepEqual(numericClaims('no numbers here at all'), []);
});
