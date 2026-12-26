/* One Arabic answer in three came back with the whole object written inside the echo string, the
 * inner quotes escaped: {"echo": "… يومين","severity_class":"routine",…}. Parsed literally, that is
 * one key with a long value, the level is missing, and the page says the reading did not finish -
 * for a complete answer. These tests pin the repair and, just as importantly, that it leaves a
 * normal answer alone and refuses to invent a level that is not there.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { extractJson } from '../functions/api/homz/model.mjs';

const story = 'زوري بيوجعني وسخونية بقالي يومين';

test('an answer double-encoded inside its own echo is put back together', () => {
  const broken = '{"echo": "' + story + '\\",\\"severity_class\\":\\"routine\\",\\"summary\\":\\"ملخص\\",\\"differential\\":[],\\"tests\\":[]}';
  const data = extractJson(broken);
  assert.equal(data.severity_class, 'routine');
  assert.equal(data.echo, story);
  assert.deepEqual(data.differential, []);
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
