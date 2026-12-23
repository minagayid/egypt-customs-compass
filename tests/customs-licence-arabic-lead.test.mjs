/* The licence paragraph quotes Article 141 in the law's own English words, and it stays
   that way on every locale. On the Arabic page it used to arrive with nothing around it,
   so a reader who does not read English met a wall of it exactly where the page is being
   careful about the law. One Arabic sentence now says what the paragraph is for, and the
   citation under it is left exactly as worded. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = readFileSync(new URL('../atlas-pages/customs.js', import.meta.url), 'utf8');
const build = readFileSync(new URL('../scripts/build-atlas-pages.py', import.meta.url), 'utf8');

// The Arabic sentence is rendered on the Arabic page, and it comes before the citation.
const inline = /L\('licence_ar_lead', '([^']+)'\)/.exec(page);
assert.ok(inline, 'the page carries the Arabic lead as an L() string');
const lead = inline[1];

const arStart = page.indexOf("if (LANG === 'ar') {\n      html += '<br><span class=\"cc-licence-lead\"");
assert.ok(arStart > 0, 'the Arabic branch is in the licence line');
const arBranch = [page.slice(arStart, arStart + 1200)];
assert.match(arBranch[0], /licence_ar_lead/, 'on Arabic the lead is printed');
assert.ok(arBranch[0].indexOf('licence_ar_lead') < arBranch[0].indexOf('store.release.licence'),
  'the Arabic sentence comes before the citation');

// The citation itself is untouched: same store fields, marked as English and left to right.
assert.match(arBranch[0], /dir="ltr" lang="en"/, 'the citation is marked English and ltr');
assert.ok(arBranch[0].includes('esc(store.release.attribution)'), 'the attribution is still the store value');
assert.ok(arBranch[0].includes('esc(store.release.licence)'), 'the licence is still the store wording');

// Every other locale still prints the licence line exactly as before.
assert.match(page, /\} else \{\n      html \+= '<br>' \+ esc\(store\.release\.attribution\) \+ ' · ' \+ esc\(store\.release\.licence\);/,
  'the non-Arabic path is unchanged');

// The sentence is Arabic and carries no digits, so it cannot break the Latin-digits rule.
assert.match(lead, /[\u0600-\u06FF]/, 'the lead is written in Arabic');
assert.doesNotMatch(lead, /[\u0660-\u0669\u06F0-\u06F9]/, 'the lead carries no Arabic-Indic or Persian digits');

// The i18n table and the inline fallback say the same thing, so the two cannot drift.
const dictEntry = /I18N\['customs'\]\['ar'\]\.update\(dict\(licence_ar_lead='([^']+)'\)\)/.exec(build);
assert.ok(dictEntry, 'the Arabic table carries the lead');
assert.equal(dictEntry[1], lead, 'the table and the inline fallback are the same sentence');

console.log('licence lead: one Arabic sentence above the English citation on the Arabic page');
