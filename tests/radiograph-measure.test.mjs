// A radiograph has no scale in it, so the page calibrates on a known length and
// measures against it. These tests pin the arithmetic and the comparison, and
// they pin the refusals: no calibration, no measurement.

import test from 'node:test';
import assert from 'node:assert/strict';
import { distancePx, scaleFrom, measureMm, compareToLibrary, readingLine, round1 } from '../lib/dental/radiograph.mjs';

test('distance is the straight line between the two clicks', () => {
  assert.equal(distancePx({ x: 0, y: 0 }, { x: 3, y: 4 }), 5);
  assert.equal(distancePx({ x: 10, y: 10 }, { x: 10, y: 10 }), 0);
  assert.equal(distancePx(null, { x: 1, y: 1 }), null);
});

test('a calibration of 100 px for 10 mm gives a tenth of a millimetre per pixel', () => {
  const scale = scaleFrom({ x: 0, y: 0 }, { x: 100, y: 0 }, 10);
  assert.equal(scale.px, 100);
  assert.equal(scale.mmPerPx, 0.1);
  assert.equal(measureMm({ x: 0, y: 0 }, { x: 75, y: 0 }, scale).mm, 7.5);
});

test('a zero-length or unmeasured calibration is refused, not turned into a scale', () => {
  assert.equal(scaleFrom({ x: 5, y: 5 }, { x: 5, y: 5 }, 10), null);
  assert.equal(scaleFrom({ x: 0, y: 0 }, { x: 100, y: 0 }, 0), null);
  assert.equal(scaleFrom({ x: 0, y: 0 }, { x: 100, y: 0 }, 'ten'), null);
});

test('measuring without a calibration gives nothing', () => {
  assert.equal(measureMm({ x: 0, y: 0 }, { x: 10, y: 0 }, null), null);
  assert.equal(measureMm({ x: 0, y: 0 }, { x: 10, y: 0 }, { mmPerPx: 0 }), null);
});

test('a measurement inside the tolerance is called inside, not over or under', () => {
  const record = { crown_length: 9.3 };
  assert.equal(compareToLibrary(9.4, record).state, 'inside');
  assert.equal(compareToLibrary(8.9, record).state, 'inside');
  assert.equal(compareToLibrary(10.6, record).state, 'longer');
  assert.equal(compareToLibrary(7.9, record).state, 'shorter');
  assert.equal(compareToLibrary(10.6, record).diff, 1.3);
});

test('a tooth with no published figure says so instead of comparing', () => {
  assert.equal(compareToLibrary(9.1, { crown_length: null }).state, 'no-library-figure');
  assert.equal(compareToLibrary(9.1, null).state, 'no-library-figure');
  assert.equal(compareToLibrary(0, { crown_length: 9.3 }).state, 'no-measurement');
});

test('the reading line carries the same numbers the measurement produced', () => {
  const scale = scaleFrom({ x: 0, y: 0 }, { x: 200, y: 0 }, 20);
  const reading = measureMm({ x: 0, y: 0 }, { x: 93, y: 0 }, scale);
  assert.equal(readingLine(reading), '93 px = 9.3 mm');
  assert.equal(readingLine(null), null);
});

test('rounding keeps one decimal and does not drift', () => {
  assert.equal(round1(9.25), 9.3);
  assert.equal(round1(9.24), 9.2);
});
