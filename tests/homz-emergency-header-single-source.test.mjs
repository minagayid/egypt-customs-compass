// One page, one state, one sentence. The pre-submit emergency box in app.js used to carry its own
// inline Arabic and English header, so the patient page said "This sounds like an emergency" in the
// box and "Treat this as an emergency" in the banner below it - two sentences for one state, and the
// box's copy was invisible to every copy-table check because it never went near the table.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../atlas-homz/homzdoctor/app.js', import.meta.url), 'utf8');
const render = readFileSync(new URL('../atlas-homz/homzdoctor/render.js', import.meta.url), 'utf8');

test('the emergency box takes its header from the copy table, like the banner does', () => {
  assert.match(app, /\$\{esc\(emergency \? t\('triageEmergencyHeader'\) : t\('triageUrgent'\)\)\}/,
    'the box header comes from the table');
});

test('the box carries no inline copy for that header in either language', () => {
  assert.equal(app.includes('This sounds like an emergency'), false, 'the English literal is gone');
  assert.equal(app.includes('الكلام ده شكله طارئ'), false, 'and the Arabic literal with it');
});

test('the table has the header in both languages, once each', () => {
  assert.equal(render.split("triageEmergencyHeader: 'Treat this as an emergency'").length - 1, 1);
  assert.equal(render.split("triageEmergencyHeader: 'اتعامل مع الحالة دي كطارئ'").length - 1, 1);
});
