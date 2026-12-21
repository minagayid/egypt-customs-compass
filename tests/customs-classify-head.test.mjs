// The product in a sentence is its head noun, not the first word the schedule
// happens to use. "gouda cheese in vacuum packs" was answered as a vacuum pump
// because "vacuum" was the only word that matched, while the cheese was never
// asked about. These tests hold the rule: packaging cannot name the product, a
// state word decides between two otherwise equal lines, and a sentence whose
// head noun reaches nothing is refused rather than settled on the nearest score.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createClassifier, headToken } from '../lib/customs/classify.mjs';
import { createLocalStore } from '../lib/customs/store-local.mjs';

const base = path.join(process.cwd(), 'data/customs');
const headings = JSON.parse(fs.readFileSync(path.join(base, 'headings.json'), 'utf8'));
const aliases = JSON.parse(fs.readFileSync(path.join(base, 'aliases.json'), 'utf8'));
const bilingual = JSON.parse(fs.readFileSync(path.join(base, 'bilingual.json'), 'utf8'));
const getChapter = createLocalStore({
  egDir: path.join(process.cwd(), 'data/tariffs/eg/chapters'),
  headings: headings.headings,
});
const clf = createClassifier({ headings: headings.headings, aliases, bilingual, getChapter });

const codes = (r) => (r.candidates || []).map((c) => String(c.code));
const top = (r) => codes(r)[0] || '';

test('the head noun is the product, not the packaging', () => {
  assert.equal(headToken('gouda cheese in vacuum packs, 5 kg'), 'cheese');
  assert.equal(headToken('olive oil in 1 litre bottles'), 'oil');
  assert.equal(headToken('lithium battery packs for laptops'), 'battery');
  assert.equal(headToken('cotton t-shirts, 200 pieces'), 't-shirts');
});

test('cheese in vacuum packs is cheese, never a vacuum pump', async () => {
  const r = await clf.byText('gouda cheese in vacuum packs, 5 kg');
  assert.notEqual(top(r).slice(0, 4), '8414', 'a vacuum pump is not a cheese');
  assert.ok(codes(r).some((c) => c.startsWith('0406')), `cheese lines expected, got ${codes(r).slice(0, 5)}`);
  assert.ok(!codes(r).some((c) => c.startsWith('8414')), 'no pump line in the list at all');
});

test('a word on its own still reaches its chapter and asks', async () => {
  const r = await clf.byText('cheese');
  assert.equal(r.status, 'ambiguous', 'one word is not a settled line');
  assert.ok(codes(r).some((c) => c.startsWith('0406')));
});

test('a state word decides between two otherwise equal lines', async () => {
  const frozen = await clf.byText('frozen strawberries');
  assert.equal(top(frozen), '0811100000', 'frozen fruit is the frozen line, not the fresh one');
  assert.equal(frozen.status, 'single');
});

test('a state word does not make the fresh line disappear', async () => {
  const fresh = await clf.byText('fresh strawberries');
  assert.equal(top(fresh), '0810100000');
});

test('packaging and quantity cannot carry an answer on their own', async () => {
  const tshirt = await clf.byText('cotton t-shirts, 200 pieces');
  assert.equal(top(tshirt).slice(0, 4), '6109');
  const battery = await clf.byText('lithium battery packs for laptops');
  assert.equal(top(battery).slice(0, 4), '8507');
});

test('a product the schedule does not carry is refused, not guessed', async () => {
  const r = await clf.byText('wooden cable reels');
  assert.equal(r.status, 'no_match');
  assert.equal(r.head, 'reels');
  assert.match(r.reason || '', /nothing in the schedule is described as "reels"/);
});

test('a trade name the schedule itself prints is used, not guessed', async () => {
  /* 0406901020 prints [شيدر - جودة - ايدام] in its own Arabic, so gouda has a
     line in this schedule. It is the processed-cheese line, which is what the
     authority published; the reader still confirms it. */
  const gouda = await clf.byText('gouda cheese in vacuum packs, 5 kg');
  assert.equal(top(gouda), '0406901020');
  const cheddar = await clf.byText('cheddar cheese, 10 kg');
  assert.equal(top(cheddar), '0406901020');
});

test('a product with a real head noun still answers', async () => {
  const sink = await clf.byText('stainless steel kitchen sink');
  assert.equal(top(sink).slice(0, 4), '7324', 'sinks are the sink line, not flat-rolled steel');
  const oil = await clf.byText('olive oil in 1 litre bottles');
  assert.equal(top(oil).slice(0, 4), '1509');
});

test('a cleaner is still a cleaner', async () => {
  const r = await clf.byText('vacuum cleaner');
  assert.equal(top(r).slice(0, 4), '8508', 'dropping the packaging word must not lose the appliance');
});
