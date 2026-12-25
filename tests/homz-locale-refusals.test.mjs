// No refusal reaches a reader in a language they did not ask for.
//
// The served German page showed "Set how bad it is on the 0 to 10 scale." in English, in the middle
// of a German form. The cause is a class, not a sentence: the server answered with an English
// message and every page printed it verbatim. The server now answers with a code, and the page
// holds the sentence for each of the eight languages it serves.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { BadInput, validateIntake, validateLabs } from '../functions/api/homz/_lib.mjs';

const LANDING = readFileSync(new URL('../atlas-pages/homzdoctor.js', import.meta.url), 'utf8');
const LOCALES = ['en', 'ar', 'de', 'es', 'fr', 'ru', 'hi', 'zh-hans'];

/** Every table of per-locale sentences in the landing script, by name. */
function table(name) {
  const start = LANDING.indexOf('const ' + name + ' = {');
  assert.notEqual(start, -1, name + ' is missing from the landing script');
  let depth = 0;
  let at = LANDING.indexOf('{', start);
  const from = at;
  for (; at < LANDING.length; at += 1) {
    if (LANDING[at] === '{') depth += 1;
    else if (LANDING[at] === '}') { depth -= 1; if (depth === 0) break; }
  }
  return LANDING.slice(from, at + 1);
}


/** locale -> sentence, from a one-level table body. */
function sentences(body) {
  const row = {};
  for (const loc of LOCALES) {
    const key = "'" + loc + "'";
    const re = new RegExp("(?:" + key + "|" + loc + "):\\s*'((?:[^'\\\\]|\\\\.)*)'");
    const hit = body.match(re);
    if (hit) row[loc] = hit[1];
  }
  return row;
}

/** The rows of a two-level table: code -> locale -> sentence. */
function rows(block) {
  const out = {};
  const re = /(\w+):\s*\{([\s\S]*?)\n\s*\}/g;
  let m;
  while ((m = re.exec(block))) {
    const body = m[2];
    const row = {};
    for (const loc of LOCALES) {
      const key = /^[a-z-]+$/.test(loc) ? loc : "'" + loc + "'";
      const hit = body.match(new RegExp('(?:\'|")?' + loc.replace('-', '\\-') + '(?:\'|")?:\\s*\'((?:[^\'\\\\]|\\\\.)*)\''));
      if (hit) row[loc] = hit[1];
    }
    out[m[1]] = row;
  }
  return out;
}

test('every refusal code has a sentence in all eight locales', () => {
  const tableRows = rows(table('REFUSALS'));
  const codes = Object.keys(tableRows);
  assert.ok(codes.length >= 8, 'the refusal table lost rows: ' + codes.join(', '));
  const missing = [];
  for (const [code, row] of Object.entries(tableRows)) {
    for (const loc of LOCALES) if (!row[loc]) missing.push(code + '/' + loc);
  }
  assert.deepEqual(missing, [], 'these refusals would fall back for a reader: ' + missing.join(', '));
});

test('and no locale is the English sentence in disguise', () => {
  const tableRows = rows(table('REFUSALS'));
  const english = Object.fromEntries(Object.entries(tableRows).map(([code, row]) => [code, row.en]));
  const leaks = [];
  for (const [code, row] of Object.entries(tableRows)) {
    for (const loc of LOCALES) {
      if (loc === 'en') continue;
      if (row[loc] === english[code]) leaks.push(code + '/' + loc);
      // A Latin-script locale may legitimately share words; the non-Latin ones may not.
      if (['ar', 'ru', 'hi', 'zh-hans'].includes(loc) && !/[\u0600-\u06FF\u0400-\u04FF\u0900-\u097F\u4E00-\u9FFF]/.test(row[loc])) {
        leaks.push(code + '/' + loc + ' (no script of its own)');
      }
    }
  }
  assert.deepEqual(leaks, [], 'these refusals reach a reader in the wrong language: ' + leaks.join(', '));
});

test('the generic fallback is localised too, so an unknown code is never English', () => {
  const block = table('GENERIC_REFUSAL');
  const row = sentences(block);
  for (const loc of LOCALES) assert.ok(row[loc], 'the generic refusal has no ' + loc + ' sentence');
  assert.notEqual(row.de, row.en, 'the German fallback is the English sentence');
});

test('the server answers with a code, so a page can translate it', () => {
  const codes = new Set();
  const grab = (fn) => {
    try { fn(); } catch (error) { if (error instanceof BadInput) codes.add(error.code); else throw error; }
  };
  // Only the refusals that exist on every tree this patch can land on: the severity clamp is fixed
  // by the H-02 patch, so a 999 is not a refusal here yet and the test must not depend on it.
  grab(() => validateIntake({ main: 'x', age: '18-64', duration: 'd2' }));
  grab(() => validateIntake({ age: '18-64', duration: 'd2', severity: 3 }));
  grab(() => validateLabs([{ name: 'wbc', value: 'nine', unit: '10^9/L' }]));
  for (const code of codes) assert.notEqual(code, 'bad_input', 'a refusal came back with no code of its own');
  assert.deepEqual([...codes].sort(), ['lab_row', 'main_required', 'severity_required']);
});

test('the page never prints the server sentence', () => {
  // The English sentence the server sends is for the logs. If the page ever falls back to it, this
  // test is what fails rather than a German visitor.
  assert.equal(/data\.message/.test(LANDING), false, 'the landing prints the server message verbatim');
  assert.match(LANDING, /refusalText\(data\.error\)/);
});

test('the sweep: every per-locale table on the landing covers all eight, and none falls back', () => {
  // The class, not the one sentence. Any table in the landing script that is keyed by locale is
  // checked here, so the next sentence added in English only fails in this test rather than on a
  // German page.
  const names = [...LANDING.matchAll(/const ([A-Z][A-Z_]+) = \{/g)].map((m) => m[1]);
  // IN_ENGLISH is the note for the six languages the case service does not write in: it exists for
  // exactly those six, so it is not a gap. Every other per-locale table must carry all eight.
  const SIX_ONLY = new Set(['IN_ENGLISH']);
  const report = [];
  const problems = [];
  for (const name of names) {
    const block = table(name);
    const present = LOCALES.filter((loc) => new RegExp("(?:'" + loc + "'|\\b" + loc + ")\\s*:").test(block));
    if (present.length < 3) continue; // not a per-locale table
    const missing = LOCALES.filter((loc) => !present.includes(loc));
    report.push(name + ': ' + present.length + '/8');
    if (missing.length && !SIX_ONLY.has(name)) problems.push(name + ' missing ' + missing.join(', '));
    const english = sentences(block).en;
    if (english) {
      for (const loc of LOCALES) {
        if (loc === 'en') continue;
        const row = sentences(block)[loc];
        if (row && row === english) problems.push(name + '/' + loc + ' is the English sentence');
      }
    }
  }
  assert.ok(report.length >= 2, 'the sweep found no per-locale tables: ' + report.join(', '));
  assert.deepEqual(problems, [], 'per-locale tables with a gap: ' + problems.join('; ') + ' — sweep: ' + report.join(', '));
});
