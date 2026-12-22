// Scan retention is a rule the product has to keep, so it lives in code with tests
// rather than in a paragraph. The rule: a scan is kept while the case is open and for
// thirty days after it closes, deletion on request at any time, and deleting a case
// deletes its scan in the same operation.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';

// The module is a browser script with a CommonJS branch, the same shape as lab-order.js.
// Loading it in a small context exercises the code the page actually runs.
const source = readFileSync(new URL('../atlas-dentaloop/lab/scan-retention.js', import.meta.url), 'utf8');
const sandbox = { module: { exports: {} }, exports: {} };
sandbox.exports = sandbox.module.exports;
vm.runInNewContext(source, sandbox);
const R = sandbox.module.exports;

const order = (extra = {}) => ({ id: 'DL-ABC234', sent: '2026-12-01', closed_at: null, ...extra });

test('an open case has no expiry and never expires, however far ahead the clock runs', () => {
  const o = order();
  assert.equal(R.expiresAt(o), null);
  assert.equal(R.isExpired(o, '2030-01-01'), false);
  assert.equal(R.daysLeft(o, '2030-01-01'), null);
});

test('closing starts the clock at thirty days', () => {
  const closed = R.closeCase(order(), '2026-12-18');
  assert.equal(closed.closed_at, '2026-12-18');
  assert.equal(R.expiresAt(closed), '2027-01-17');
  assert.equal(R.RETENTION_DAYS, 30);
});

test('the expiry day is the last day it is kept, the day after it is gone', () => {
  const closed = R.closeCase(order(), '2026-12-18');
  assert.equal(R.isExpired(closed, '2027-01-17'), false, 'still there on the last day');
  assert.equal(R.isExpired(closed, '2027-01-18'), true, 'gone the day after');
  assert.equal(R.daysLeft(closed, '2026-12-18'), 30);
  assert.equal(R.daysLeft(closed, '2027-01-17'), 0);
});

test('closing twice does not restart the clock', () => {
  const once = R.closeCase(order(), '2026-12-18');
  const twice = R.closeCase(once, '2026-12-28');
  assert.equal(twice.closed_at, '2026-12-18', 'a late edit must not extend retention');
});

test('a delete plan always carries the case and its scan, files included', () => {
  const plan = R.deletePlan(order(), ['0', '1']);
  assert.equal(plan.delete_case, true);
  assert.equal(plan.case_key, 'case:DL-ABC234');
  assert.deepEqual([...plan.scan_keys], ['scan:DL-ABC234', 'scan:DL-ABC234:0', 'scan:DL-ABC234:1']);
  assert.ok(plan.scan_keys.includes('scan:DL-ABC234'), 'the scan record itself is in the plan');
});

test('deletion on request does not need the case to be closed first', () => {
  const plan = R.deletePlan(order({ closed_at: null }));
  assert.equal(plan.delete_case, true);
  assert.equal(plan.scan_keys.length, 1);
});

test('no page may claim a retention period while nothing is stored', () => {
  assert.equal(R.storesScans(), false, 'DentaLoop reads the STL in the browser and stores nothing today');
  assert.equal(R.mayClaimRetention(), false, 'so the page must not promise thirty days');
});

test('the page copy agrees: the scan is not uploaded and nothing is stored', () => {
  // The lab ships one i18n.js for every language; the Arabic tree's fork of it was deleted on
  // 22 December because the build wrote the shared file first and the fork over it.
  const en = readFileSync(new URL('../atlas-dentaloop/lab/i18n.js', import.meta.url), 'utf8');
  const ar = en;
  assert.equal(existsSync(new URL('../atlas-dentaloop/ar/lab/i18n.js', import.meta.url)), false,
    'the Arabic lab carries its own copy of the strings again; the build serves the shared one');
  assert.match(en, /stl_local:'The file is read in your browser only\. Nothing is uploaded or saved\.'/);
  assert.match(ar, /stl_local:'[^']*لا يُرفع ولا يُحفظ/);
});
