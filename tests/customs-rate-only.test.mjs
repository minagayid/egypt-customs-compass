// The United Kingdom and Canada answer a line with the rate it publishes and no total, because
// the taxes they add at import vary by place. These tests are about that answer, and about the
// one rule the model owner set: when the classifier is unsure it offers lines, never an answer.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { handleEstimate } from '../lib/customs/handler.mjs';
import { createClassifier } from '../lib/customs/classify.mjs';
import { createLocalStore } from '../lib/customs/store-local.mjs';
import { chaptersDir } from './helpers/tariff-archive.mjs';

const root = path.resolve(import.meta.dirname, '..');

function deps(jurisdiction) {
  const dir = jurisdiction.toLowerCase();
  const headings = JSON.parse(fs.readFileSync(path.join(root, 'data', 'customs', `headings-${dir}.json`), 'utf8')).headings;
  /* GB and CA ship as archives, so on a fresh checkout there is no chapters directory to read. */
  const store = createLocalStore({ egDir: chaptersDir(dir), headings });
  const classifier = createClassifier({ headings, aliases: {}, bilingual: {}, getChapter: store });
  return { classifier, getChapterFor: () => store, env: {} };
}

test('a UK description returns the published rate and no total', async () => {
  const answer = await handleEstimate({ input: 'wine of fresh grapes', kind: 'text', jurisdiction: 'GB' }, deps('GB'));
  assert.equal(answer.ok, true);
  assert.equal(answer.jurisdiction, 'GB');
  assert.equal(answer.label, 'Published rate');
  assert.equal(answer.estimate, null, 'no landed cost is computed for the UK');
  assert.match(answer.line.code, /^2204/);
  assert.ok(answer.rates.parts.length > 0, 'the rate the line prints is there');
  assert.match(answer.headline, /2204/);
});

test('the UK answer says which taxes it does not compute', async () => {
  const answer = await handleEstimate({ input: 'wine of fresh grapes', kind: 'text', jurisdiction: 'GB' }, deps('GB'));
  const text = (answer.excludes || []).join(' | ');
  assert.match(text, /consumption tax/i);
  assert.match(text, /anti-dumping/i);
  assert.ok((answer.notes || []).some((n) => /not an assessment/i.test(n)));
});

test('a UK description that fits several lines offers them instead of picking one', async () => {
  const answer = await handleEstimate({ input: 'electric motor of an output of 750 W', kind: 'text', jurisdiction: 'GB' }, deps('GB'));
  assert.equal(answer.ok, true);
  assert.equal(answer.needs_choice, true, 'an unsure classifier offers lines');
  assert.ok((answer.candidates || []).length >= 2);
  assert.equal(answer.line, undefined);
});

test('a Canadian description offers lines rather than an answer when it is unsure', async () => {
  const answer = await handleEstimate({ input: 'cheddar cheese', kind: 'text', jurisdiction: 'CA' }, deps('CA'));
  assert.equal(answer.ok, true);
  assert.equal(answer.needs_choice, true);
  for (const candidate of answer.candidates) assert.match(candidate.code, /^0406/);
});

test('a Canadian code returns its rate and no total', async () => {
  const answer = await handleEstimate({ input: '04069011', kind: 'code', jurisdiction: 'CA' }, deps('CA'));
  assert.equal(answer.ok, true);
  assert.equal(answer.label, 'Published rate');
  assert.equal(answer.estimate, null);
  assert.match(answer.line.code, /^04069011/);
});

test('the two countries this page cannot answer still say so', async () => {
  for (const country of ['US', 'EU']) {
    const answer = await handleEstimate({ input: '850110', kind: 'code', jurisdiction: country }, deps('GB'));
    assert.equal(answer.ok, false);
    assert.equal(answer.error.code, 'jurisdiction_not_ready');
  }
});
