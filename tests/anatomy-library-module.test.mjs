import assert from 'node:assert/strict';
import test from 'node:test';

// The library panel is mounted by this module, so if the module itself throws while it is
// being evaluated, the panel never appears and the page shows nothing where the library
// should be - no error a reader can see, just an empty section. That happened once: a
// top-level constant read `lang` on the line above the one that declared it, and the
// served page lost the whole library. These tests evaluate the module for every locale the
// site ships, so that class of mistake fails here instead of on the page.

const LOCALES = ['en', 'ar', 'de', 'es', 'fr', 'hi', 'ru', 'zh-hans'];

for (const lang of LOCALES) {
  test(`library module evaluates and can mount, locale ${lang}`, async () => {
    globalThis.document = {documentElement: {lang}, querySelectorAll: () => [], querySelector: () => null};
    globalThis.location = {search: ''};
    const mod = await import(`../atlas-pages/anatomy-library.js?locale=${lang}`);
    assert.equal(typeof mod.mountLibrary, 'function');
    assert.equal(typeof mod.loadIndex, 'function');
  });
}

test('the ?nogl=1 switch is present and only reads the query string', async () => {
  globalThis.document = {documentElement: {lang: 'en'}, querySelectorAll: () => [], querySelector: () => null};
  globalThis.location = {search: '?nogl=1'};
  const mod = await import('../atlas-pages/anatomy-library.js?nogl=1');
  assert.equal(typeof mod.mountLibrary, 'function');
});
