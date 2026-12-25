/* A citation the page cannot check is not a citation.
 *
 * On 26 December the served talk route answered a question about protecting an idea and carried
 * "cited":["doi:10.1000/xyz123"] - the placeholder DOI from the prompt's own example, written by
 * the model, printed by the page as if it were a reference. The filter that was supposed to stop
 * it read `!allowed.size || allowed.has(id)`, so with no records ticked the check switched itself
 * off. These tests pin the rule the other way round: nothing can be cited that was not given.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { buildTalkMessages, parseTalk } from '../functions/_lib/innovator-talk.mjs';

const reply = (cited) => JSON.stringify({
  reply: 'Write a dated description and keep a record of who has seen it.',
  cited,
  missing: [],
  ready: false,
  brief: { problem: '', field: '', parts: [], constraints: [], users: '' },
});

test('a fabricated DOI is dropped when no record was offered', () => {
  const out = parseTalk(reply(['doi:10.1000/xyz123']), []);
  assert.equal(out.ok, true);
  assert.deepEqual(out.turn.cited, []);
});

test('a fabricated DOI is dropped when records were offered, and the real one kept', () => {
  const offered = ['doi:10.1234/real.2026.001'];
  const out = parseTalk(reply(['doi:10.1234/real.2026.001', 'doi:10.1000/xyz123']), offered);
  assert.equal(out.ok, true);
  assert.deepEqual(out.turn.cited, ['doi:10.1234/real.2026.001']);
});

test('a record cited twice is listed once', () => {
  const offered = ['doi:10.1234/real.2026.001'];
  const out = parseTalk(reply([offered[0], offered[0]]), offered);
  assert.deepEqual(out.turn.cited, [offered[0]]);
});

test('the prompt shows an empty cited list and says what may go in it', () => {
  const system = buildTalkMessages({ messages: [{ role: 'user', content: 'how do I protect an idea?' }], language: 'en' })
    .map((m) => m.content).join('\n');
  assert.doesNotMatch(system, /doi:10\.xxxx/);
  assert.match(system, /cited stays empty/);
  assert.match(system, /Never write a doi, a patent number or a reference of your own/);
});
