// The DentaLoop lab queue with nothing in it says so, in the place the cases would be.
//
// A lab opening the queue with no claim link saw the link sentence, then a blank strip where the
// cases belong, then the footer: a page that reads as failed rather than a queue nobody has
// opened, and the first thing a lab sees. The "no cases have arrived" sentence existed in the
// bundle and was wired to the empty list, but a visitor without a link never reaches the list at
// all, so nothing rendered it. Both states are proved here by running the page's own script
// against a small document and a fetch that answers, and reading what lands in the list.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = readFileSync(join(root, 'atlas-dentaloop/lab/queue/queue.js'), 'utf8');

/* Just enough document for this page: the elements it writes into, and nothing else. */
function makePage() {
  const nodes = new Map();
  const element = (id) => {
    const el = {
      id, textContent: '', innerHTML: '', className: '', hidden: false, children: [],
      appendChild(child) { this.children.push(child); child.parentNode = this; return child; },
      insertBefore(child) { this.children.unshift(child); child.parentNode = this; return child; },
      querySelectorAll() { return []; },
      setAttribute() {}, getAttribute() { return null; },
    };
    nodes.set(id, el);
    return el;
  };
  for (const id of ['q-h', 'q-sub', 'q-refnote', 'q-status', 'q-cases', 'q-foot']) element(id);
  const holder = element('q-main');
  nodes.get('q-cases').parentNode = holder;
  const document = {
    documentElement: { lang: 'en' },
    title: '',
    getElementById: (id) => nodes.get(id) || null,
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: (tag) => element('made-' + tag),
  };
  return { document, nodes };
}

/* Run the page once, with the answer the server would give this visitor. */
async function render({ hash = '', answer }) {
  const page = makePage();
  const sandbox = {
    document: page.document,
    location: { search: '', hash, pathname: '/dentaloop/lab/queue/', href: 'https://example.test/dentaloop/lab/queue/' + hash },
    URL, URLSearchParams,
    setTimeout: () => 0,
    fetch: () => Promise.resolve({ status: answer.status, json: () => Promise.resolve(answer.body) }),
    console,
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(SOURCE, sandbox);
  // The page asks the server once on load; let that answer land.
  await new Promise((resolve) => setImmediate(resolve));
  return page.nodes;
}

const OPEN_EMPTY = { status: 200, body: { ok: true, lab: { kind: 'reference', name: 'Reference lab' }, cases: [] } };
const NO_LINK = { status: 401, body: { ok: false, code: 'need_token', message: 'This queue opens with the claim link the lab was sent.' } };

test('a queue that opened and has no cases says so, where the cases would be', async () => {
  const nodes = await render({ hash: '#t=claim-token', answer: OPEN_EMPTY });
  const list = nodes.get('q-cases').innerHTML;
  assert.match(list, /No cases have arrived yet\./, 'the empty queue does not say it is empty');
  assert.match(list, /A case recorded in the last minute/, 'the empty queue does not say a case may still be on its way');
});

test('a visitor with no link is told the queue is not opened, where the cases would be', async () => {
  const nodes = await render({ answer: NO_LINK });
  const list = nodes.get('q-cases').innerHTML;
  assert.match(list, /This queue has not been opened yet/, 'the list area is still blank for a visitor with no link');
  assert.match(list, /Open the whole claim link the lab was sent/, 'the blank state does not say what opens the queue');
  assert.match(nodes.get('q-status').textContent, /The claim link is the only key to this queue/, 'the link sentence above it is gone');
  assert.notEqual(nodes.get('q-status').className, 'q-bad', 'a visitor who never had a link is shown an error tone');
});

test('the two states are two sentences, not one sentence used twice', async () => {
  const opened = (await render({ hash: '#t=claim-token', answer: OPEN_EMPTY })).get('q-cases').innerHTML;
  const unopened = (await render({ answer: NO_LINK })).get('q-cases').innerHTML;
  assert.notEqual(opened, unopened, 'an unopened queue and an empty queue say the same thing');
});

test('the opening sentence no longer says "this lab" twice in one breath', async () => {
  const nodes = await render({ answer: NO_LINK });
  const sub = nodes.get('q-sub').textContent;
  assert.ok(sub.length > 40, 'the queue has no opening sentence');
  assert.doesNotMatch(sub, /this lab/i, 'the opening sentence still says "this lab"');
  assert.match(sub, /addressed here/, 'the opening sentence does not say where the cases were addressed');
});
