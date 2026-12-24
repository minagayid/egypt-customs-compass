import {prepareImages, PIXELS} from '../atlas-homz/procad/prep.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

const n = 64;
function fixture(shift) {
  return Float32Array.from({length: n*n}, (_, i) => {
    const x = i % n, y = Math.floor(i/n);
    return x >= 14+shift && x < 46+shift && y >= 12 && y < 51 ? 900 + y*8 : 0;
  });
}
test('ProCAD refuses entirely uniform pixel data in either view', () => {
  for (const intensity of [0, 2000, 4080]) {
    const blank = new Float32Array(n*n).fill(intensity);
    assert.throws(() => prepareImages([blank, null, fixture(0)], n, n), {code:'flat_view'});
    assert.throws(() => prepareImages([fixture(0), null, blank], n, n), {code:'flat_view'});
  }
});
test('ProCAD refuses two independently decoded but pixel-identical views', () => {
  assert.throws(() => prepareImages([fixture(0), null, fixture(0)], n, n), {code:'same_view'});
});
test('ProCAD refuses two views that are the same picture to within noise', () => {
  /* The checkpoint reads a fixed -10/+10 pair and its output cannot tell the two apart, so a
     pair that is one picture twice would come back as a confident shape that means nothing.
     The shipped example pair correlates at 0.93 and the distinct fixtures below at 0.87, so
     this is the only case that crosses the line. */
  const noisy = Float32Array.from(fixture(0), (value, i) => value + (i % 97 === 0 ? 1 : 0));
  assert.throws(() => prepareImages([fixture(0), null, noisy], n, n),
    (error) => error.code === 'views_too_alike' && error.correlation >= 0.99);
  const [a, , c] = prepareImages([fixture(0), null, fixture(3)], n, n);
  assert.notDeepEqual(a, c, 'two genuinely different views are still prepared');
});
test('ProCAD still prepares distinct fixture views, without filling the absent view', () => {
  const [a,b,c] = prepareImages([fixture(0), null, fixture(3)], n, n);
  assert.equal(a.length, PIXELS*PIXELS);
  assert.equal(c.length, PIXELS*PIXELS);
  assert.equal(b, null);
  assert.notDeepEqual(a,c);
});
