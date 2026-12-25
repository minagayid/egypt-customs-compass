// The page's two public-domain data files: what the lookup may do with them.
//
// The contract from the data side is narrow on purpose: one fetch each from /data/homzdoctor/,
// no index, no server, no key, conditions match on a prefix of `t`, drugs on a prefix of `b`
// or `g`. These hold that contract, hold the abstention where a prefix cannot reach, and hold
// the one line that is a decision rather than a mechanic: the label's dosage-directions field
// is never read, because a page that decides urgency and also quotes a label's directions is
// prescribing with extra steps.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  attribution, findLabels, findTopics, forget, label, loadLabels, loadTopics, normalise, plain, topic,
} from '../atlas-homz/homzdoctor/data-lookup.mjs';

const topics = JSON.parse(readFileSync(new URL('./fixtures/homzdoctor/medlineplus.json', import.meta.url), 'utf8'));
const drugs = JSON.parse(readFileSync(new URL('./fixtures/homzdoctor/drugs.json', import.meta.url), 'utf8'));

const titles = (text, limit) => findTopics(topics, text, limit).map((hit) => hit.t);

test('a one-word prefix is not a topic name, so a stray word cannot suggest a cancer', () => {
  /* On the served page, "Fictional test: my lower right tooth has ached for three days, and the
     gum next to it is swollen" offered "Testicular Cancer", because the word "test" is a prefix
     of "Testicular". On a dental page that is harm rather than noise: it frightens the person and
     it makes every other suggestion untrustworthy. A single word now has to be a whole word of the
     title; a longer phrase may still open it, so "gum" and "gum disease" both reach Gum Disease. */
  const found = titles('Fictional test: my lower right tooth has ached for three days, and the gum next to it is swollen and tender when I bite.');
  assert.ok(!found.some((title) => /testic/i.test(title)), 'a stray word suggested: ' + found.join(', '));
  assert.ok(found.some((title) => /gum/i.test(title)), 'the real match went missing: ' + found.join(', '));
  assert.deepEqual(titles('my gum hurts'), ['Gum Disease'], 'a whole first word still matches');
  assert.deepEqual(titles('the gum is swollen'), ['Gum Disease']);
});
const brands = (text, limit) => findLabels(drugs, text, limit).map((hit) => hit.b);

test('attribution comes from the file, not from the page', () => {
  assert.equal(attribution(topics).line, 'MedlinePlus (U.S. National Library of Medicine) · public domain · retrieved 2026-12-19');
  assert.equal(attribution(drugs).line, 'openFDA drug labels (U.S. Food and Drug Administration) · public domain · retrieved 2026-12-21');
  assert.equal(attribution({}).line, '');
});

test('a condition named in the sentence finds its topic', () => {
  assert.equal(titles('my knee has hurt on stairs for two weeks')[0], 'Knee Injuries and Disorders');
  assert.equal(titles('sore throat and fever for three days')[0], 'Sore Throat');
  assert.equal(titles('my tooth hurts at night')[0], 'Tooth Decay');
  assert.ok(titles('gum bleeding when I brush').includes('Gum Disease'));
});

test('a function word does not drag in a topic', () => {
  // "for two weeks" used to find "Foreign Bodies", because "for" starts "foreign".
  assert.deepEqual(titles('for two weeks'), []);
  assert.deepEqual(titles('the same as before'), []);
});

test('the lookup is a prefix, and it abstains rather than guess', () => {
  // "toothache" is one word and no topic title starts with it. A synonym table is a different
  // piece of work with its own review, so the page shows nothing instead of something close.
  assert.deepEqual(titles('toothache'), []);
  assert.deepEqual(titles('my tummy hurts'), []);
});

test('the longest phrase that matches wins, and the limit is honoured', () => {
  const hits = titles('sore throat and fever', 2);
  assert.equal(hits.length, 2);
  assert.equal(hits[0], 'Sore Throat');
  assert.equal(titles('sore throat and fever', 1).length, 1);
  // Two topics share a first word, and both are worth showing.
  assert.deepEqual(titles('knee', 2), ['Knee Injuries and Disorders', 'Knee Replacement']);
});

test('a medicine finds its label by brand or by generic name', () => {
  assert.equal(brands('Ibuprofen 400 mg')[0], 'Ibuprofen');
  assert.equal(brands('ibuprofen')[0], 'Ibuprofen');
  assert.ok(brands('acetaminophen').includes('Acetaminophen'));
  assert.ok(brands('TYLENOL Extra Strength').includes('TYLENOL Extra Strength'));
  // One per line, with a dose after the name, which is how the field asks for it.
  assert.ok(brands('TYLENOL Extra Strength\namoxicillin 500').includes('TYLENOL Extra Strength'));
});

test('the label never carries the dosage directions', () => {
  for (const entry of drugs.labels) {
    const shown = label(entry);
    assert.deepEqual(Object.keys(shown), ['brand', 'generic', 'manufacturer', 'product', 'indications', 'warnings']);
    const rendered = JSON.stringify(shown);
    const directions = plain(entry.d).slice(0, 40);
    if (directions.length > 20) {
      assert.ok(!rendered.includes(directions), 'the dosage directions reached the page: ' + entry.b);
    }
    assert.ok(!('dosage' in shown) && !('d' in shown));
  }
});

test('the summary and the label text are plain text, not markup', () => {
  assert.equal(plain('<p>Hello <a href="x">world</a>.</p>'), 'Hello world.');
  assert.equal(plain('a &amp; b &lt;c&gt;'), 'a & b <c>');
  assert.equal(plain(['one', 'two']), 'one, two');
  const shown = topic(topics.topics[0]);
  assert.ok(!/[<>]/.test(shown.summary), shown.summary.slice(0, 120));
});

test('a topic link is kept only when it is MedlinePlus own', () => {
  assert.equal(topic({ t: 'X', s: 'y', u: 'https://medlineplus.gov/x.html' }).url, 'https://medlineplus.gov/x.html');
  assert.equal(topic({ t: 'X', s: 'y', u: 'javascript:alert(1)' }).url, '');
  assert.equal(topic({ t: 'X', s: 'y' }).url, '');
});

test('a missing or broken file says so instead of pretending', async () => {
  forget();
  let calls = 0;
  const ok = async () => { calls += 1; return { ok: true, json: async () => topics }; };
  const first = await loadTopics(ok);
  const second = await loadTopics(ok);
  assert.equal(first.ok, true);
  assert.equal(second.ok, true);
  assert.equal(calls, 1, 'the file was fetched more than once');

  forget();
  const missing = await loadTopics(async () => ({ ok: false, status: 404 }));
  assert.deepEqual(missing, { ok: false, reason: 'http-404' });

  forget();
  const wrong = await loadTopics(async () => ({ ok: true, json: async () => ({ topics: 'nope' }) }));
  assert.deepEqual(wrong, { ok: false, reason: 'shape' });

  forget();
  const broken = await loadLabels(async () => { throw new Error('offline'); });
  assert.deepEqual(broken, { ok: false, reason: 'network' });
});

test('normalise folds what a person types', () => {
  assert.equal(normalise('  Sore   Throat! '), 'sore throat');
  assert.equal(normalise('Ibuprofen 400mg'), 'ibuprofen 400mg');
});
