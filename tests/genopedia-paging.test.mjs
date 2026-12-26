import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mergePage} from '../atlas-genopedia/paging.mjs';

/* Two pages of a paged search, and the two things the register asks for: the
   rows across pages are unique, and a late answer cannot put an old page over a
   newer one. */

const page = (ids) => ids.map(id => ({id, name: id}));

test('a repeated row is not shown twice', () => {
  /* UniProt's paging is not stable while its index moves, so page two can carry a
     row page one already had. */
  const first = page(['P1', 'P2', 'P3']);
  const second = page(['P3', 'P4']);
  const merged = mergePage(first, second, 'cursor-1', 'cursor-2');
  assert.deepEqual(merged.rows.map(r => r.id), ['P1', 'P2', 'P3', 'P4']);
  assert.deepEqual(merged.added.map(r => r.id), ['P4']);
  assert.equal(merged.nextCursor, 'cursor-2');
});

test('two pages have different ids and the count matches what is shown', () => {
  const first = page(['A', 'B', 'C', 'D']);
  const second = page(['E', 'F']);
  const merged = mergePage(first, second, 'c1', 'c2');
  assert.equal(merged.rows.length, 6);
  assert.equal(new Set(merged.rows.map(r => r.id)).size, 6, 'every row has its own id');
  assert.deepEqual(merged.rows.map(r => r.id), ['A', 'B', 'C', 'D', 'E', 'F']);
});

test('a cursor that does not move ends the list', () => {
  const merged = mergePage(page(['A']), page(['B']), 'same', 'same');
  assert.equal(merged.nextCursor, null, 'the same cursor twice must not be asked again');
  const ended = mergePage(page(['A']), page(['B']), 'c1', null);
  assert.equal(ended.nextCursor, null, 'no cursor from the source means no more pages');
});

test('the three lists on the page keep their own id namespaces', () => {
  const page_ = readFileSync(new URL('../atlas-genopedia/profile.mjs', import.meta.url), 'utf8');
  /* A reviewed result, an unreviewed link and a property row can name the same
     accession. They used to share one id, so the same protein could appear as two
     elements with one id - and a page cannot count rows it cannot identify. */
  assert.match(page_, /id:`result-\$\{p\.id\}`/, 'reviewed results lost their id');
  assert.match(page_, /id=`unreviewed-\$\{p\.id\}`/, 'unreviewed links share the reviewed id');
  assert.match(page_, /id:`prop-result-\$\{c\.id\}`/, 'property rows share the reviewed id');
  const ids = [...page_.matchAll(/id:[`']([a-z-]+)-\$\{/g)].map(m => m[1]);
  assert.equal(new Set(ids).size, ids.length, `two lists still share an id prefix: ${ids.join(', ')}`);
});

test('a late answer cannot overwrite a newer one', () => {
  const page_ = readFileSync(new URL('../atlas-genopedia/profile.mjs', import.meta.url), 'utf8');
  /* Every async path that writes to the page compares the turn it started with
     the current one. Delay A then choose B shows B only. */
  const guards = page_.match(/turn!==generation/g) ?? [];
  assert.ok(guards.length >= 4, `only ${guards.length} late-answer guards in the page`);
  assert.match(page_, /const turn=\+\+generation/, 'the search does not take a turn');
  assert.match(page_, /if\(turn!==generation\)return;/, 'the search writes without checking its turn');
});
