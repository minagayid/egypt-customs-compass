// Every rule change tonight was checked the same way: screen every sentence in the test suite with
// the old table and the new one, and count what moved. That measurement is what turned a risky
// matcher edit into a one-line report, and it was run by hand each time, which means it will not be
// run by the next person.
//
// So it is a standing test. The levels are recorded in tests/fixtures/homz-sentence-levels.json; a
// change that moves any sentence fails here with the two lists, escalated and de-escalated, and the
// only way past it is to look at them and update the snapshot on purpose:
//
//   HOMZ_CORPUS_UPDATE=1 node --test tests/homz-sentence-corpus.test.mjs
//
// The snapshot is the record of what the table decides today, not a claim that it is right. A
// de-escalation is the direction that hides a case, so the failure message prints those first.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';

import { screen } from '../functions/api/homz/redflags.mjs';
import { readableByPatternList } from '../lib/homz/language-guard.mjs';
import { corpus } from './homz-sentences.mjs';

const TESTS = new URL('../tests/', import.meta.url);
const SNAPSHOT = new URL('./fixtures/homz-sentence-levels.json', import.meta.url);

test('no sentence in the suite changed level without somebody saying so', () => {
  /* Only sentences the pattern list can read are screened. A French sentence that appears in a
     test name is not a routine case: it is one the list cannot read, and recording a level for it
     is the false claim this change removes. */
  const all = corpus();
  const sentences = all.filter((text) => readableByPatternList(text).readable);
  const now = {};
  for (const text of sentences) now[text] = screen(text).level;

  if (process.env.HOMZ_CORPUS_UPDATE === '1') {
    writeFileSync(SNAPSHOT, JSON.stringify({ count: sentences.length, levels: now }, null, 1) + '\n');
    return;
  }

  const recorded = JSON.parse(readFileSync(SNAPSHOT, 'utf8')).levels;
  const rank = { routine: 0, urgent: 1, emergency: 2 };
  const escalated = [];
  const deEscalated = [];
  const added = [];
  for (const text of sentences) {
    if (!(text in recorded)) { added.push(text + ' → ' + now[text]); continue; }
    if (recorded[text] === now[text]) continue;
    const row = recorded[text] + ' → ' + now[text] + '  ' + text;
    if (rank[now[text]] > rank[recorded[text]]) escalated.push(row); else deEscalated.push(row);
  }
  const gone = Object.keys(recorded).filter((text) => !(text in now)).map((text) => text + ' (removed)');

  assert.deepEqual(deEscalated, [], 'sentences that used to flag and no longer do — the direction that hides a case');
  assert.deepEqual(escalated, [], 'sentences that now flag harder');
  assert.deepEqual(added, [], 'sentences in the suite that the snapshot has never seen');
  assert.deepEqual(gone, [], 'sentences the snapshot has that the suite no longer has');
});
