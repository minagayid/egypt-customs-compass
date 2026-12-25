// The patient panel: the cases this person filed, and which of two places they are in.
//
// The page must never look the same whether a case is stored on the server or only in this
// browser. That is the failure this test is written against: a list that reads identically either
// way is how a person comes to believe a case is saved when it is not.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const EN = read('atlas-homz/homzdoctor/me/index.html');
const AR = read('atlas-homz/ar/homzdoctor/me/index.html');
const JS = read('atlas-homz/homzdoctor/me.js');

test('the panel exists in both languages, each with its own direction and canonical', () => {
  assert.match(EN, /<html lang="en" dir="ltr" data-page="\/homzdoctor\/me\/">/);
  assert.match(AR, /<html lang="ar" dir="rtl" data-page="\/ar\/homzdoctor\/me\/">/);
  assert.match(EN, /<link rel="canonical" href="https:\/\/atlasworkbench\.pages\.dev\/homzdoctor\/me\/">/);
  assert.match(AR, /<link rel="canonical" href="https:\/\/atlasworkbench\.pages\.dev\/ar\/homzdoctor\/me\/">/);
  // Both are behind a session, so neither is offered to a search engine.
  for (const [name, html] of [['en', EN], ['ar', AR]]) {
    assert.match(html, /<meta name="robots" content="noindex/, name + ' is not noindex');
  }
});

test('the two sources are named separately, in both languages', () => {
  assert.match(EN, /<h2>Saved to your account<\/h2>/);
  assert.match(EN, /<h2>On this device<\/h2>/);
  assert.match(AR, /<h2>محفوظة في حسابك<\/h2>/);
  assert.match(AR, /<h2>على الجهاز ده<\/h2>/);
  // The sentence the person reads when nothing is stored server-side.
  assert.match(JS, /The cases listed here are on this device, not on the server\./);
  assert.match(JS, /الحالات اللي في الليستة دي على الجهاز ده، مش على السيرفر\./);
});

test('the panel asks the route that answers only about the account asking', () => {
  assert.match(JS, /fetch\('\/api\/homz\/case\?mine=1'/, 'it must ask for the caller\'s own cases');
  // It never builds a request from an id in the address bar: this page has no case ids to guess.
  assert.doesNotMatch(JS, /searchParams\.get\('id'\)/, 'the panel must not read a case id from the URL');
  assert.doesNotMatch(JS, /\/api\/homz\/case\?id=/, 'the panel must not request a case by id');
});

test('a deployment that does not bind cases says so instead of looking empty', () => {
  // 401 and a 404 from the route are both handled: signed out shows the sign-in offer, and a
  // deployment without ownership shows the device list with its own sentence, never an error.
  assert.match(JS, /response\.status === 401/);
  assert.match(JS, /!response\.ok/);
  assert.match(JS, /deviceOnly/);
});

test('the page holds no case data of its own', () => {
  for (const [name, html] of [['en', EN], ['ar', AR]]) {
    assert.doesNotMatch(html, /localStorage/, name + ' reads storage in the markup');
    assert.doesNotMatch(html, /api\/homz/, name + ' calls the API from the markup');
  }
});
