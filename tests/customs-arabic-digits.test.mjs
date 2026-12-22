/* A code and an amount written in Arabic-Indic digits are the same code and the same
   amount. On the served page a code typed as ٨٧٠٢٢٠٠٠١٠ was dispatched as a description
   ("this was read as a product"), and an amount typed as ١٠٠٠ disappeared because a
   number input refuses those digits. These hold both halves. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { kindOf } from '../lib/customs/handler.mjs';

// The route reads a code in either set of digits as a code.
assert.equal(kindOf({ input: '6109100000', kind: 'text' }), 'code');
assert.equal(kindOf({ input: '٦١٠٩١٠٠٠٠٠', kind: 'text' }), 'code');
assert.equal(kindOf({ input: '۶۱۰۹۱۰۰۰۰۰', kind: 'text' }), 'code');
assert.equal(kindOf({ input: '٦١٠٩.١٠.٠٠.٠٠', kind: 'text' }), 'code');
// Words are still words, in either script.
assert.equal(kindOf({ input: 'wireless earbuds', kind: 'text' }), 'text');
assert.equal(kindOf({ input: 'سماعات لاسلكية', kind: 'text' }), 'text');

// The page normalises the same digits before it decides, and the amount parser already
// reads ٠-٩, so the only thing that stopped ١٠٠٠ was the number input refusing it.
const page = readFileSync(new URL('../atlas-pages/customs.js', import.meta.url), 'utf8');
assert.match(page, /\\u0660-\\u0669/, 'the page folds Arabic-Indic digits before the code test');
assert.match(page, /\\u06F0-\\u06F9/, 'and Persian digits too');
const markup = readFileSync(new URL('../scripts/build-atlas-pages.py', import.meta.url), 'utf8');
for (const id of ['cc-inv', 'cc-frt', 'cc-ins']) {
  assert.match(markup, new RegExp(`<input id="${id}" type="text" inputmode="decimal"`),
    `${id} is a text field with a decimal keypad, so Arabic-Indic digits survive`);
}

// The auto-reprice hands its stamp to the guard instead of a null, and the guard rejects
// a stamp with no line on it.
assert.match(page, /askPost\(\{ input: digitsOnly, kind: 'code'[^;]*stamp \|\| null/,
  'the reprice passes its stamp on');
assert.match(page, /if \(stamp && \(!stamp\.row \|\| stamp\.row !== selected\)\)/,
  'a stamp with no line is refused');

console.log('arabic digits: codes and amounts survive either digit set; the reprice keeps its guard');
