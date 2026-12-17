// The case list on the device: the audit's R-02.
//
// Before this, one case was remembered and "Start a new case" forgot it, so a
// prepared case became unreachable and undeletable while the page said it kept
// up to ten. These tests pin the list itself and the rule that a row only leaves
// the list once the server has agreed.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MAX_CASES, addCase, deleteDecision, findCase, makeEntry, removeCase, rowFor, updateStatus,
} from '../atlas-homz/homzdoctor/cases-list.mjs';

const entry = (id, over = {}) => makeEntry({ id, token: 'tok-' + id, headline: 'case ' + id, created_at: '2026-12-18T00:00:00.000Z', ...over });

test('a case needs both an id and a token to be remembered', () => {
  assert.equal(makeEntry({ id: 'a' }), null);
  assert.equal(makeEntry({ token: 't' }), null);
  assert.equal(makeEntry({ id: 'a', token: 't' }).status, 'waiting');
});

test('a new case goes to the top and a repeat replaces it', () => {
  let list = [];
  list = addCase(list, entry('a'));
  list = addCase(list, entry('b'));
  assert.deepEqual(list.map((x) => x.id), ['b', 'a']);
  list = addCase(list, entry('a', { status: 'approved' }));
  assert.deepEqual(list.map((x) => x.id), ['a', 'b']);
  assert.equal(list[0].status, 'approved');
});

test('the list stops at ten and keeps the newest', () => {
  let list = [];
  for (let i = 0; i < 14; i++) list = addCase(list, entry('c' + i));
  assert.equal(list.length, MAX_CASES);
  assert.equal(list[0].id, 'c13');
  assert.equal(list[9].id, 'c4');
});

test('start a new case no longer loses the old one', () => {
  // The bug: the page removed the only stored id, so the case was still on the
  // server but the page could not open or delete it again.
  let list = [];
  list = addCase(list, entry('first'));
  list = addCase(list, entry('second'));
  assert.equal(findCase(list, 'first').id, 'first');
  assert.equal(list.length, 2);
});

test('removing one leaves the rest', () => {
  let list = [entry('a'), entry('b')];
  list = removeCase(list, 'a');
  assert.deepEqual(list.map((x) => x.id), ['b']);
  assert.equal(findCase(list, 'a'), null);
});

test('a status change is reflected in the row', () => {
  let list = [entry('a')];
  list = updateStatus(list, 'a', 'approved');
  assert.equal(rowFor(list[0], { lang: 'en' }).statusLabel, 'reviewed');
  assert.equal(rowFor(list[0], { lang: 'ar' }).statusLabel, 'اتراجعت');
});

test('a row only leaves the list when the server agreed', () => {
  assert.equal(deleteDecision({ ok: true, status: 200 }), 'removed');
  assert.equal(deleteDecision({ ok: false, status: 404 }), 'already_gone');
  assert.equal(deleteDecision({ ok: false, status: 500 }), 'kept');
  assert.equal(deleteDecision({ ok: false, status: 403 }), 'kept');
  assert.equal(deleteDecision(null), 'kept');
});

test('the row shows the date, the words and the status in both languages', () => {
  const row = rowFor(entry('a', { headline: 'وجع في الركبة' }), { lang: 'ar', currentId: 'a' });
  assert.equal(row.when, '2026-12-18');
  assert.equal(row.headline, 'وجع في الركبة');
  assert.equal(row.isCurrent, true);
  assert.equal(rowFor(entry('b'), { lang: 'en' }).statusLabel, 'waiting for review');
});

test('an entry with no words still draws something a person can read', () => {
  const row = rowFor(entry('a', { headline: '' }), { lang: 'en' });
  assert.equal(row.headline, 'A case with no words');
  assert.equal(rowFor(entry('a', { headline: '' }), { lang: 'ar' }).headline, 'حالة بدون عنوان');
});
