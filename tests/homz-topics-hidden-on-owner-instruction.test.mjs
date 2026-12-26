// The owner's decision of 26 December: the reference card that names a condition from one sentence
// is off, on both pages, until the section asks for the tests and imaging the case needs and waits
// for those results. A condition from a sentence, before any test exists, is the wrong shape.
//
// This holds the hide where it was made and the reason beside it, so it cannot be quietly re-enabled
// or quietly deleted: the flag and the check are asserted in both files, and the comment has to say
// why, because the next person to read it will otherwise see an arbitrary switch.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const LANDING = readFileSync(new URL('../atlas-pages/homzdoctor.js', import.meta.url), 'utf8');
const CASE = readFileSync(new URL('../atlas-homz/homzdoctor/app.js', import.meta.url), 'utf8');

test('the landing page draws no reference card', () => {
  assert.match(LANDING, /var TOPICS_HIDDEN = true;/, 'the landing page flag is gone or flipped');
  const fn = LANDING.slice(LANDING.indexOf('function drawCards()'));
  const head = fn.slice(0, fn.indexOf('ensureTopicsBox'));
  assert.match(head, /if \(TOPICS_HIDDEN\) return;/, 'drawCards no longer checks the flag before it builds the box');
});

test('the case page draws no reference card', () => {
  assert.match(CASE, /const TOPICS_HIDDEN = true;/, 'the case page flag is gone or flipped');
  const fn = CASE.slice(CASE.indexOf('async function showTopics()'));
  const head = fn.slice(0, fn.indexOf('refBox'));
  assert.match(head, /if \(TOPICS_HIDDEN\) return;/, 'showTopics no longer checks the flag before refBox');
});

test('both files say why it is off', () => {
  for (const [name, src] of [['landing', LANDING], ['case', CASE]]) {
    assert.match(src, /owner's instruction of 26 December/, name + ' no longer records the decision');
    assert.match(src, /tests and imaging/, name + ' no longer records what has to happen first');
  }
});
