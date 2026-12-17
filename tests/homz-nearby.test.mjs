import test from 'node:test';
import assert from 'node:assert/strict';

import { readOverpass } from '../functions/api/homz/nearby.js';

// A busy Overpass instance answers 502 with an HTML page and a broken mirror
// answers 200 with an XML error, so a 2xx status does not mean there are
// hospitals in the answer. Only JSON with an elements array is usable.
test('rejects the "at capacity" page a busy Overpass instance returns', () => {
  assert.equal(readOverpass('<html><body># 502 Gateway Timeout</body></html>'), null);
});

test('rejects an XML error served with 200', () => {
  assert.equal(readOverpass('<?xml version="1.0"?><html><body>runtime error</body></html>'), null);
});

test('rejects JSON without an elements array', () => {
  assert.equal(readOverpass({ version: 0.6 }), null);
  assert.equal(readOverpass({ elements: 'none' }), null);
  assert.equal(readOverpass(null), null);
});

test('accepts JSON with an elements array, empty or not', () => {
  assert.deepEqual(readOverpass({ elements: [] }), []);
  assert.deepEqual(readOverpass({ elements: [{ id: 1 }] }), [{ id: 1 }]);
});
