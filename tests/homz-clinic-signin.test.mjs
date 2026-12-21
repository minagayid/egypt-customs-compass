// The clinician sign-in card has to tell the truth about the session, the retention and
// the attempt limit, and the numbers on it have to be the ones the server enforces.
// This reads the served markup and the server constants, so the page cannot drift from
// the code it describes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const EN = readFileSync(new URL('../atlas-homz/homzdoctor/clinic/index.html', import.meta.url), 'utf8');
const AR = readFileSync(new URL('../atlas-homz/ar/homzdoctor/clinic/index.html', import.meta.url), 'utf8');
const LIB = readFileSync(new URL('../functions/api/homz/_lib.mjs', import.meta.url), 'utf8');
const JS = readFileSync(new URL('../atlas-homz/homzdoctor/clinic.js', import.meta.url), 'utf8');

const SESSION_HOURS = Number(/export const SESSION_HOURS = (\d+)/.exec(LIB)[1]);
const DAY = 24 * 60 * 60 * 1000;
const CASE_DAYS = Number(/export const CASE_TTL = DAY \* (\d+)/.exec(LIB)[1]);
const ATTEMPT_LIMIT = Number(/tooManyAttempts\(env, key, limit = (\d+)\)/.exec(LIB)[1]);
const ATTEMPT_WINDOW_MIN = Math.round(Number(/expirationTtl: (\d+)/.exec(LIB)[1]) / 60);

test('the session and retention notice carries the numbers the server enforces', () => {
  assert.equal(SESSION_HOURS, 10);
  assert.equal(CASE_DAYS, 120);
  assert.match(EN, new RegExp(`signed in on this browser for ${SESSION_HOURS} hours`));
  assert.match(EN, new RegExp(`kept on the server for ${CASE_DAYS} days`));
  assert.match(AR, /10 ساعات/);
  assert.match(AR, /120 يوم/);
});

test('the page says wrong passwords are counted, in both languages', () => {
  assert.match(EN, /Wrong passwords are counted/);
  assert.match(AR, /الباسوردات الغلط بتتحسب/);
  assert.equal(ATTEMPT_LIMIT, 8);
  assert.equal(ATTEMPT_WINDOW_MIN, 10);
});

test('the sign-in error lives beside the fields, with a role a screen reader announces', () => {
  for (const page of [EN, AR]) {
    const box = /<p class="hd-alert" id="hd-signin-error" role="alert" hidden><\/p>/.exec(page);
    assert.ok(box, 'the inline error element is missing');
    // it sits after the password field and before the submit button
    const at = page.indexOf('id="hd-signin-error"');
    assert.ok(page.indexOf('id="hd-password"') < at, 'the error is not below the password field');
    assert.ok(at < page.indexOf('type="submit"'), 'the error is not above the submit button');
    assert.match(page, /id="hd-password"[^>]*aria-describedby="hd-signin-error"/);
  }
});

test('the script writes failures into that element and names the limit on a 401', () => {
  assert.match(JS, /function signInError\(message\)/);
  assert.match(JS, /\$\('hd-signin-error'\)/);
  assert.match(JS, /result\.status === 401/);
  assert.match(JS, /eight, then sign-in pauses for ten minutes/);
  assert.match(JS, /8 محاولات/);
});
