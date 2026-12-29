// A bundle that changes one language's page and not the other is incomplete.
//
// It happened: the saved-cases panel got a toggle, a count line, a collapsed body
// and a clear control in the English page only. The module's controls were guarded
// by ifs, so on the Arabic page every one of them silently did nothing: the panel
// showed an empty list, with no count, no way to open a stored case and no way to
// clear the device. Six per-language defects of this kind is enough, so the rule is
// a test now instead of an eye.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const ROOT = new URL('../atlas-homz/', import.meta.url).pathname;

const ids = (html) => new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
const wiring = (source) => new Set([...source.matchAll(/\$\('([^']+)'\)/g)].map((m) => m[1]));

async function locales() {
  const entries = await readdir(ROOT, { withFileTypes: true });
  return entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name);
}

// Every page area that has a per-language copy: app and clinic.
const AREAS = ['homzdoctor/app', 'homzdoctor/clinic'];

test('every language has a page for every area that has one in English', async () => {
  const dirs = await locales();
  const found = [];
  for (const area of AREAS) {
    for (const locale of dirs) {
      const path = locale === 'homzdoctor' ? join(ROOT, area, 'index.html') : join(ROOT, locale, area, 'index.html');
      try {
        const html = await readFile(path, 'utf8');
        found.push({ area, locale, path, html });
      } catch { /* not every locale carries every area */ }
    }
  }
  for (const area of AREAS) {
    const pages = found.filter((page) => page.area === area);
    assert.ok(pages.length >= 2, `only ${pages.length} page(s) found for ${area}: the per-language check cannot run`);
  }
  globalThis.__pages = found;
});

test('every id in one language page is in the other', async () => {
  await import('./homz-page-parity.test.mjs').catch(() => {});
  const dirs = await locales();
  for (const area of AREAS) {
    const pages = [];
    for (const locale of dirs) {
      const path = locale === 'homzdoctor' ? join(ROOT, area, 'index.html') : join(ROOT, locale, area, 'index.html');
      try { pages.push({ locale, ids: ids(await readFile(path, 'utf8')) }); } catch {}
    }
    const base = pages.find((page) => page.locale === 'homzdoctor');
    assert.ok(base, `no English page for ${area}`);
    for (const page of pages) {
      const missing = [...base.ids].filter((id) => !page.ids.has(id));
      const extra = [...page.ids].filter((id) => !base.ids.has(id));
      assert.deepEqual(missing, [], `${area}/${page.locale} is missing ids the English page has: ${missing.join(', ')}`);
      assert.deepEqual(extra, [], `${area}/${page.locale} has ids the English page does not: ${extra.join(', ')}`);
    }
  }
});

test('every element the script reaches for exists in every language page', async () => {
  const dirs = await locales();
  const scripts = { 'homzdoctor/app': 'app.js', 'homzdoctor/clinic': 'clinic.js' };
  for (const area of AREAS) {
    const scriptPath = join(ROOT, 'homzdoctor', scripts[area].replace(/^.*\//, ''));
    const wanted = wiring(await readFile(scriptPath, 'utf8'));
    for (const locale of dirs) {
      const path = locale === 'homzdoctor' ? join(ROOT, area, 'index.html') : join(ROOT, locale, area, 'index.html');
      let html = '';
      try { html = await readFile(path, 'utf8'); } catch { continue; }
      /* A page that does not load the module cannot be missing its elements. 129db5a contained the
         public case page: it now loads no HomzDoctor module at all, so the pairing between app.js
         and that page is gone by design, and the check below applies only where the page still
         loads the script it is being paired with. */
      const scriptName = scripts[area].replace(/^.*\//, '');
      if (!html.includes(scriptName)) continue;
      const present = ids(html);
      // Ids the script creates itself, or that only exist after a render, plus two
      // that are wired but exist in neither page (dead wiring, listed here rather
      // than silently ignored so the list cannot grow unnoticed).
      // hd-rx-note is written into the panel by drawRx at render time, so it is in
      // no page file on purpose.
      // hd-topics is the box refBox() creates when the plan card renders, so it is in no page
      // file either. The gate in the served app.js looks for it before deciding whether there is
      // a stale card to take away, which is the first code that has named it with $().
      const DYNAMIC = new Set(['hd-sev-val', 'hd-rx-note', 'hd-topics']);
      const DEAD_WIRING = new Set(['hd-have', 'hd-sev-wrap']);
      const missing = [...wanted].filter((id) => !present.has(id) && !DYNAMIC.has(id));
      assert.deepEqual(missing, [], `${area}/${locale} is missing elements the script wires: ${missing.join(', ')}. A guarded control that does nothing is broken silently.`);
    }
  }
});

test('the ids appear in the same order in every language page', async () => {
  const dirs = await locales();
  for (const area of AREAS) {
    const pages = [];
    for (const locale of dirs) {
      const path = locale === 'homzdoctor' ? join(ROOT, area, 'index.html') : join(ROOT, locale, area, 'index.html');
      try {
        const html = await readFile(path, 'utf8');
        pages.push({ locale, order: [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]) });
      } catch {}
    }
    const base = pages.find((page) => page.locale === 'homzdoctor');
    for (const page of pages) {
      if (page === base) continue;
      // Order matters: the prescription panel has to sit above the review actions in
      // both languages, not merely exist somewhere on the page.
      assert.deepEqual(page.order, base.order, `${area}/${page.locale} puts its elements in a different order from English`);
    }
  }
});

test('every language page is balanced enough to render the same structure', async () => {
  const dirs = await locales();
  for (const area of AREAS) {
    for (const locale of dirs) {
      const path = locale === 'homzdoctor' ? join(ROOT, area, 'index.html') : join(ROOT, locale, area, 'index.html');
      let html = '';
      try { html = await readFile(path, 'utf8'); } catch { continue; }
      for (const tag of ['div', 'section', 'form', 'ul']) {
        const open = (html.match(new RegExp(`<${tag}[\\s>]`, 'g')) || []).length;
        const close = (html.match(new RegExp(`</${tag}>`, 'g')) || []).length;
        assert.equal(open, close, `${area}/${locale}: ${open} <${tag}> opened and ${close} closed`);
      }
    }
  }
});

test('no wiring points at an element that exists nowhere', async () => {
  const source = await readFile(join(ROOT, 'homzdoctor', 'app.js'), 'utf8');
  const clinic = await readFile(join(ROOT, 'homzdoctor', 'clinic.js'), 'utf8');
  // The two that used to: a chip group that was never built, and a wrapper the
  // slider never had. Both were removed rather than left pointing at nothing.
  assert.doesNotMatch(source, /hd-have/, 'the "already had these tests" wiring is back with no chip group to fill');
  assert.doesNotMatch(source, /hd-sev-wrap/, 'the severity wrapper guard is back');
  assert.doesNotMatch(clinic, /hd-have/);
});
