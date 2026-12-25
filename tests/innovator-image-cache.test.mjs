// Twenty-nine image generations cost 5,011 of the 10,000 free neurons on 25 December -
// more than a hundred and sixty-six text calls - because every view of a concept asked
// for a new picture. These are the guards that make an image cost once: the same concept
// is drawn once, the day has a ceiling, and a refusal says which ceiling it hit.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { IMAGE_DAY_CAP, imageBudget, imageCacheKey, imageDayKey } from '../functions/_lib/innovator-image.mjs';

const route = readFileSync(new URL('../functions/api/innovator/image.js', import.meta.url), 'utf8');

test('the same concept and seed is the same key, and a different one is not', () => {
  const a = imageCacheKey('a concept prompt about a cooling fin', 42);
  const b = imageCacheKey('a concept prompt about a cooling fin', 42);
  const c = imageCacheKey('a concept prompt about a cooling fin', 43);
  const d = imageCacheKey('a different prompt about a cooling fin', 42);
  assert.equal(a, b, 'the same concept gets the same key');
  assert.notEqual(a, c, 'a different seed is a different picture');
  assert.notEqual(a, d, 'a different prompt is a different picture');
  assert.match(a, /^img:v1:/);
});

test('the day key is the UTC day, so the ceiling resets once', () => {
  assert.equal(imageDayKey(new Date('2026-12-25T23:59:00Z')), 'img:count:2026-12-25');
  assert.equal(imageDayKey(new Date('2026-12-26T00:01:00Z')), 'img:count:2026-12-26');
});

test('the day has a ceiling and it is counted, not guessed', () => {
  assert.equal(imageBudget(0).allowed, true);
  assert.equal(imageBudget(IMAGE_DAY_CAP - 1).allowed, true);
  assert.equal(imageBudget(IMAGE_DAY_CAP).allowed, false);
  assert.equal(imageBudget(IMAGE_DAY_CAP).left, 0);
  assert.equal(imageBudget('7').used, 7, 'a count read back as text still counts');
  assert.equal(imageBudget(null).used, 0);
});

test('the route keeps a drawn picture and counts it, and a refusal costs nothing', () => {
  assert.match(route, /imageCacheKey\(prompt, seed\)/, 'the route does not key the cache by the concept');
  assert.match(route, /cached: true/, 'the answer does not say a picture came from the cache');
  assert.match(route, /imageBudget\(count\)/, 'the route does not apply the daily ceiling');
  assert.match(route, /if \(canStore && image && image\.dataUrl\)/, 'a refusal must not be stored or counted');
  assert.match(route, /allowance_used/, 'the ceiling refusal does not name itself');
});

test('the answer says a picture was kept, so the page can say it is not being redrawn', () => {
  assert.match(route, /kind: kept\.kind/, 'a cached answer does not carry its kind');
  assert.match(route, /IMAGE_KEEP_DAYS/, 'nothing bounds how long a picture is kept');
});
