// A 200 whose body the page cannot parse used to reject the promise with a TypeError, and on the
// session probe and the pending Google connect nothing caught it, so the page sat there with no
// sentence on it. readAnswer() is the fix, and this file tests what it does rather than that it
// exists: the functions are taken out of the shipped page and called with real response objects,
// so a change to their behaviour changes these results.
//
// What this file does NOT cover, and cannot without a DOM: that the session probe releases the
// held card and prints the sentence. The page is one IIFE with no exports and the repository has no
// DOM implementation, so that half is asserted structurally at the bottom and named as such.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../atlas-pages/account.js', import.meta.url), 'utf8');

/** The text of a top-level function in the page, found by its name and closed by brace counting. */
function functionText(name) {
  const start = source.indexOf('function ' + name + '(');
  assert.notEqual(start, -1, name + ' is in the shipped page');
  let depth = 0;
  for (let i = source.indexOf('{', start); i < source.length; i += 1) {
    if (source[i] === '{') depth += 1;
    if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(start, i + 1);
    }
  }
  throw new Error('unterminated function ' + name);
}

/** Build the two functions with a language to read, and hand back what they do. */
function page(lang) {
  const cfg = { lang };
  const build = new Function('cfg', functionText('readAnswer') + '\n' + functionText('unreadableAnswer') +
    '\nreturn { readAnswer: readAnswer, unreadableAnswer: unreadableAnswer };');
  return build(cfg);
}

const json = (body, status = 200, ok = true) => ({
  ok, status, json: () => Promise.resolve(body),
});
const notJson = (status = 200, ok = true) => ({
  ok, status, json: () => Promise.reject(new SyntaxError('Unexpected token < in JSON at position 0')),
});

test('a body that reads is passed through with its status', async () => {
  const { readAnswer } = page('en');
  const answer = await readAnswer(json({ signed_in: true }));
  assert.deepEqual(answer, { ok: true, status: 200, data: { signed_in: true }, unreadable: false });
});

test('a 200 whose body is not JSON is an answer, not a throw', async () => {
  const { readAnswer } = page('en');
  const answer = await readAnswer(notJson(200));
  assert.equal(answer.unreadable, true, 'the page is told it could not read the reply');
  assert.equal(answer.ok, false, 'and it is not treated as a success');
  assert.equal(answer.status, 200, 'the status is kept so a caller can say what came back');
  assert.equal(answer.data, null);
});

test('no response at all is a failed answer, not an unreadable one', async () => {
  const { readAnswer } = page('en');
  const answer = await readAnswer(null);
  assert.equal(answer.unreadable, false);
  assert.equal(answer.ok, false);
});

test('the sentence is in the language the page is in, and the Arabic one is Arabic', async () => {
  const english = page('en').unreadableAnswer();
  const arabic = page('ar').unreadableAnswer();
  assert.match(english, /could not read/);
  assert.notEqual(english, arabic, 'the Arabic page does not print the English sentence');
  assert.equal(/[A-Za-z]/.test(arabic), false, 'the Arabic sentence carries no Latin letters');
});

test('both chains a person can reach go through it, and the held card is released on the way', () => {
  /* The structural half, named as structural: the session probe and the pending Google connect are
     the two chains that used to drop an unreadable body on the floor. */
  const meProbe = source.indexOf("fetch('/api/auth/me'");
  const googlePending = source.indexOf("fetch('/api/auth/google-link-pending");
  assert.ok(meProbe > 0 && googlePending > 0, 'both chains are in the page');
  for (const at of [meProbe, googlePending]) {
    const chain = source.slice(at, at + 900);
    assert.match(chain, /\.then\(readAnswer\)/, 'the chain reads its answer through readAnswer');
    assert.match(chain, /answer\.unreadable/, 'and handles the unreadable case');
  }
  const probe = source.slice(meProbe, meProbe + 900);
  const release = probe.indexOf('releaseCard()');
  const say = probe.indexOf('say(unreadableAnswer())');
  assert.ok(release !== -1, 'the held card is released on an unreadable answer');
  assert.ok(release < say, 'and it is released before the sentence is printed');
});
