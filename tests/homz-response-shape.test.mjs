// A response the page did not expect is refused before a single field of it is read.
//
// A failed assessment reached the patient as a raw TypeError: the page read into a body that had no
// case, and the exception's own message - "Cannot read properties of undefined (reading ...)" - was
// printed in the error line of a medical page. The rule now: the body is validated first, and the
// sentence a person sees on a failure is the page's own, in their language.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { readCaseResponse, readAssessmentResponse, isDrawableCase, RESPONSE_COPY } from '../atlas-homz/homzdoctor/response.mjs';

const APP = readFileSync(new URL('../atlas-homz/homzdoctor/app.js', import.meta.url), 'utf8');
const good = { id: 'abc', status: 'demo', intake: { story: 'x' } };

test('a body with no case, or with half a case, is refused before it is drawn', () => {
  for (const body of [null, undefined, {}, { case: null }, { case: 'x' }, { case: [] }, { case: {} }, { case: { id: 'x' } }, { case: { id: 'x', status: 'demo' } }]) {
    const read = readCaseResponse(body, 'en');
    assert.equal(read.ok, false, 'this body was accepted: ' + JSON.stringify(body));
    assert.ok(read.message.length > 20, 'the refusal has no sentence');
    assert.equal(/undefined|TypeError|Cannot read/i.test(read.message), false, 'the refusal is a runtime message: ' + read.message);
  }
});

test('a complete case is returned, and its fields are the ones that were sent', () => {
  const read = readCaseResponse({ case: good, demo: true, notice: 'n' }, 'en');
  assert.equal(read.ok, true);
  assert.equal(read.case.id, 'abc');
  assert.equal(read.demo, true);
  assert.equal(read.notice, 'n');
});

test('an assessment body is held to the same rule', () => {
  assert.equal(readAssessmentResponse({ assessment: { status: 'model' } }, 'en').ok, true);
  assert.equal(readAssessmentResponse({}, 'en').ok, false);
  assert.equal(readAssessmentResponse({ assessment: {} }, 'en').ok, false);
  assert.equal(readAssessmentResponse({ assessment: null }, 'en').ok, false);
  // A case sent alongside an assessment must still be drawable.
  assert.equal(readAssessmentResponse({ assessment: { status: 'model' }, case: {} }, 'en').ok, false);
  assert.equal(readAssessmentResponse({ assessment: { status: 'model' }, case: good }, 'en').ok, true);
});

test('the refusal is in the reader\'s language, both of them', () => {
  const en = readCaseResponse({}, 'en').message;
  const ar = readCaseResponse({}, 'ar').message;
  assert.notEqual(en, ar);
  assert.match(ar, /[\u0600-\u06FF]/);
  assert.equal(/[A-Za-z]{3,}/.test(ar), false, 'the Arabic refusal carries English words');
  for (const key of Object.keys(RESPONSE_COPY)) {
    assert.ok(RESPONSE_COPY[key].en && RESPONSE_COPY[key].ar, key + ' is missing a language');
  }
});

test('the page validates before reading, on every path that draws a case', () => {
  // Creation, polling, the first assessment and the narrowing all go through the reader.
  assert.ok((APP.match(/readCaseResponse\(/g) || []).length >= 2, 'a path reads data.case without validating');
  assert.ok((APP.match(/readAssessmentResponse\(/g) || []).length >= 2, 'an assessment path reads the body unvalidated');
  assert.equal(/showCase\(data\.case\)/.test(APP), false, 'a path still draws data.case directly');
  // And the runtime's own message can never be printed to a person.
  assert.match(APP, /error && error\.userMessage && error\.message/);
});

test('the drawable check is the one the reader uses', () => {
  assert.equal(isDrawableCase(good), true);
  assert.equal(isDrawableCase({ id: ' ', status: 'demo', intake: {} }), false);
  assert.equal(isDrawableCase({ id: 'x', status: ' ', intake: {} }), false);
  assert.equal(isDrawableCase({ id: 'x', status: 'demo', intake: [] }), false);
});
