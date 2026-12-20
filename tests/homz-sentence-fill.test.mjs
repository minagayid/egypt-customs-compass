// QA on the live site, 19:59, through main: "a fictional 45 year old with a headache
// for one week" left the age band and the duration empty, although the page says
// they are read out of the sentence. The reader was on the server and the page never
// called it, so the form asked for three things the person had already said.
//
// These hold the reader in the browser, the hand-off between the reader and the
// person's own answers, and the two copies staying the same file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const APP = read('atlas-homz/homzdoctor/app.js');

test('the page runs the same reader the server runs', async () => {
  assert.equal(read('atlas-homz/homzdoctor/story-parse.mjs'), read('functions/api/homz/story-parse.mjs'),
    'the two copies of story-parse.mjs have drifted; copy the server file over the browser one');
  assert.equal(read('atlas-homz/homzdoctor/negation.mjs'), read('functions/api/homz/negation.mjs'),
    'the two copies of negation.mjs have drifted; copy the server file over the browser one');
  assert.match(APP, /import \{ readStory \} from '\.\/story-parse\.mjs'/);
  assert.match(APP, /fillFromSentence\(text\)/, 'the sentence is screened but never read');
});

test('the sentence QA typed fills the age band and the duration', async () => {
  const { readStory } = await import('../atlas-homz/homzdoctor/story-parse.mjs');
  const story = 'a fictional 45 year old with a headache for one week';
  const parsed = readStory(story);
  assert.equal(parsed.age && parsed.age.band, '18-64');
  assert.equal(parsed.duration && parsed.duration.band, 'd2');
});

test('an Arabic sentence fills them too', async () => {
  const { readStory } = await import('../atlas-homz/homzdoctor/story-parse.mjs');
  const parsed = readStory('عندي ٤٥ سنة، وجع في الركبة بقاله أسبوعين، ٧ من ١٠');
  assert.equal(parsed.age.band, '18-64');
  assert.equal(parsed.duration.band, 'd3');
  assert.equal(parsed.severity.value, 7);
});

test('a field the person touched is never overwritten by the reader', () => {
  // The mark the page keeps is data-hand on the group, set by the click listener and
  // by the change listener on the duration and the severity.
  assert.match(APP, /group\.dataset\.hand = '1'/, 'a chip click must end the reader for that group');
  assert.match(APP, /field\.dataset\.hand = '1'/, 'a hand-set duration or severity must end the reader');
  assert.match(APP, /!ageGroup\.dataset\.hand/);
  assert.match(APP, /!dur\.dataset\.hand/);
  assert.match(APP, /!sev\.dataset\.hand/);
});

test('nothing is invented when the sentence says nothing', async () => {
  const { readStory } = await import('../atlas-homz/homzdoctor/story-parse.mjs');
  const parsed = readStory('it hurts');
  assert.equal(parsed.age, undefined);
  assert.equal(parsed.duration, undefined);
  assert.equal(parsed.severity, undefined);
});
