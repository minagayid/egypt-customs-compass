// The "what might this be" card put "Head and Neck Cancer" on a headache.
//
// The matcher is a prefix run over the MedlinePlus titles: a one-word window may open any title
// that starts with it, and ties are broken alphabetically. So the word "head" in "my head hurts on
// one side and light makes it worse" opened Head and Neck Cancer, Head Injuries, Head Lice and
// Headache at the same window length, and the alphabet put the cancer first.
//
// This holds the guardrail and the things it must not break: a title that names a cancer is still
// reachable by its own phrase, and the ordinary body-part sentences still match what they matched
// before.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { findTopics } from '../atlas-homz/homzdoctor/data-lookup.mjs';

const topics = JSON.parse(readFileSync(new URL('../data/homzdoctor/medlineplus.json', import.meta.url), 'utf8'));
const titles = (text) => findTopics(topics, text, 3).map((hit) => hit.t);

test('a single body word does not open a cancer title', () => {
  const got = titles('my head hurts on one side and light makes it worse');
  assert.ok(!got.some((t) => /cancer/i.test(t)), 'a headache still reaches a cancer topic: ' + JSON.stringify(got));
  assert.ok(got.includes('Head Injuries'), 'the guardrail took the ordinary topics with it: ' + JSON.stringify(got));
});

test('the same guardrail holds for the other body words', () => {
  for (const [text, wanted] of [
    ['my skin is itchy', 'Skin Aging'],
    ['my throat feels scratchy', 'Throat Disorders'],
    ['stomach ache after eating', 'Eating Disorders'],
  ]) {
    const got = titles(text);
    assert.ok(!got.some((t) => /cancer/i.test(t)), text + ' reached a cancer topic: ' + JSON.stringify(got));
    assert.ok(got.includes(wanted), text + ' lost its ordinary topic: ' + JSON.stringify(got));
  }
});

test('a title that names a cancer is still reachable by its own phrase', () => {
  // The guardrail is about one generic word, not about hiding the topic.
  assert.ok(titles('skin cancer').includes('Skin Cancer'));
  assert.ok(titles('head and neck cancer').includes('Head and Neck Cancer'));
});

test('the sentences that were right before are still right', () => {
  const sore = titles('sore throat and mild fever');
  assert.equal(sore[0], 'Sore Throat', 'the longest phrase no longer wins: ' + JSON.stringify(sore));
  assert.ok(sore.includes('Fever'), 'fever fell out: ' + JSON.stringify(sore));
  const ear = titles('my ear is blocked and I can hear less');
  assert.deepEqual(ear.slice(0, 2), ['Ear Disorders', 'Ear Infections']);
  assert.deepEqual(titles('one-sided throbbing headache with light sensitivity').slice(0, 1), ['Headache']);
  assert.ok(titles('back pain for a week').includes('Back Pain'));
});

test('the guardrail is written down where it is applied', () => {
  const src = readFileSync(new URL('../atlas-homz/homzdoctor/data-lookup.mjs', import.meta.url), 'utf8');
  assert.match(src, /if \(len === 1 && \/cancer\/i\.test\(topic\.t\)\) continue;/,
    'the one-word cancer guardrail is gone');
  assert.match(src, /guardrail, not a fix/, 'the reason the guardrail exists is not written next to it');
});
