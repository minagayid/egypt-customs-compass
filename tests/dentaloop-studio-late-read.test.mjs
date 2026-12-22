/* The studio reads a scan asynchronously, and the reader can change their mind while it reads.
   The defect this holds: choose file A, choose file B, B lands, then A's slower read lands and puts
   A's geometry back over B's - so the page shows a crown designed from a file the reader replaced.
   Clearing the panel had the same hole: a read in flight would repopulate it after the removal.

   The guard is a token taken when a file is chosen and checked after every await, with clearResult
   cancelling whatever is in flight. This test drives that guard directly, and holds the wiring by
   reading the served source: a test that only drove the token would pass even if useFile stopped
   checking it. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const MODULE = new URL('../atlas-dentaloop/assets/crown-studio.js', import.meta.url);

function load() {
  globalThis.window = globalThis;
  globalThis.document = { querySelector: () => null, createElement: () => ({ getContext: () => null, style: {} }), addEventListener: () => {}, readyState: 'complete', documentElement: { lang: 'en' } };
  globalThis.requestAnimationFrame = () => 0;
  globalThis.devicePixelRatio = 1;
  globalThis.location = { pathname: '/', search: '', href: 'http://x/' };
  Object.defineProperty(globalThis, 'navigator', { value: { language: 'en', userAgent: 'node' }, configurable: true });
  globalThis.localStorage = { getItem: () => null, setItem: () => {} };
  globalThis.HTMLCanvasElement = class {};
  vm.runInThisContext(fs.readFileSync(MODULE, 'utf8'), { filename: 'crown-studio.js' });
  return globalThis.AtlasCrownStudio;
}

test('a read that finishes after the reader has chosen again is not current', () => {
  const studio = load();
  const first = studio.LOADS.next();      // the reader chooses file A
  const second = studio.LOADS.next();     // then chooses file B before A resolves
  assert.equal(studio.LOADS.current(second), true, 'the later choice is the current one');
  assert.equal(studio.LOADS.current(first), false, 'the earlier read must not land over it');
});

test('clearing the panel cancels a read that is still in flight', () => {
  const studio = load();
  const token = studio.LOADS.next();
  assert.equal(studio.LOADS.current(token), true);
  studio.LOADS.cancel();                  // the reader clears the panel
  assert.equal(studio.LOADS.current(token), false, 'a read in flight must not repopulate a cleared panel');
});

test('useFile checks the token after every await, and clearResult cancels', () => {
  const src = fs.readFileSync(MODULE, 'utf8');
  const useFile = src.slice(src.indexOf('async function useFile'), src.indexOf('root._csLoadFile'));
  const awaits = (useFile.match(/await /g) || []).length;
  const checks = (useFile.match(/LOADS\.current\(token\)/g) || []).length;
  assert.ok(awaits >= 1, 'useFile reads asynchronously');
  assert.ok(checks >= awaits, `every await in useFile is followed by a token check (${awaits} awaits, ${checks} checks)`);
  const clear = src.slice(src.indexOf('function clearResult'), src.indexOf('function design('));
  assert.match(clear, /LOADS\.cancel\(\)/, 'clearResult cancels reads in flight');
});
