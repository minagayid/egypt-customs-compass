/* One Arabic answer in three came back with the whole object written inside the echo string, the
 * inner quotes escaped: {"echo": "… يومين","severity_class":"routine",…}. Parsed literally, that is
 * one key with a long value, the level is missing, and the page says the reading did not finish -
 * for a complete answer. These tests pin the repair and, just as importantly, that it leaves a
 * normal answer alone and refuses to invent a level that is not there.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { extractJson } from '../functions/api/homz/model.mjs';

import { readFileSync } from 'node:fs';

const story = 'زوري بيوجعني وسخونية بقالي يومين';
/* The raw answer the served route actually received on 26 December, captured from the provider and
   kept verbatim: the object written inside the echo, the inner quotes escaped, and a training
   artefact - assistant_REFLECTION_REMOVED_ - trailing it. A hand-written approximation of this
   passed while the real one did not, which is why it is a fixture now. */
const raw = readFileSync(new URL('./fixtures/homz-ar-double-encoded.txt', import.meta.url), 'utf8');

test('the captured double-encoded answer is put back together', () => {
  const data = extractJson(raw);
  assert.equal(data.severity_class, 'urgent');
  assert.equal(data.echo, story);
  assert.ok(data.differential.length > 0, 'no differential survived the repair');
  assert.ok(data.tests.length > 0, 'no tests survived the repair');
});

test('a normal answer is untouched', () => {
  const good = JSON.stringify({ echo: story, severity_class: 'urgent', summary: 's', differential: [{ condition: 'c', why: 'w', dangerous: false }], tests: [] });
  const data = extractJson(good);
  assert.equal(data.severity_class, 'urgent');
  assert.equal(data.differential.length, 1);
});

test('an answer with no level is still refused, not repaired into one', () => {
  const noLevel = '{"echo": "' + story + '\\",\\"summary\\":\\"ملخص\\"}';
  const data = extractJson(noLevel);
  assert.ok(!data || data.severity_class === undefined, 'a level was invented: ' + JSON.stringify(data));
});

test('text that is not JSON at all is still null', () => {
  assert.equal(extractJson('I cannot help with that.'), null);
});

/* The marker is a control token from the base model's training. Wherever it lands in a field it
   would be printed - in a summary, a condition name, a test name or the echo - as a fragment of the
   model's plumbing in the middle of a medical answer. The JSON repair handles one path; this is the
   last point every displayed string passes through, so it is stripped there too. */
test('a control token inside a displayed field never reaches the page', async () => {
  const { shapeInitial } = await import('../functions/api/homz/assess.js');
  const shaped = shapeInitial({
    echo: 'زوري بيوجعني assistant_REFLECTION_REMOVED_',
    severity_class: 'routine',
    summary: 'ملخص assistant_REFLECTION_REMOVED_{',
    differential: [{ condition: 'التهاب الحلق<|endoftext|>', why: 'ألم', dangerous: false }],
    tests: [{ test: 'مسحة الحلق', kind: 'lab', excludes: [], why: 'يفرق' }],
  });
  const shown = JSON.stringify(shaped);
  assert.doesNotMatch(shown, /REFLECTION_REMOVED/);
  assert.doesNotMatch(shown, /endoftext/);
  assert.equal(shaped.echo, 'زوري بيوجعني');
});
