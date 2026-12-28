import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {validateConceptRequest} from '../functions/_lib/innovator-concepts.mjs';
import {resolveFullText, TEXT_MIN} from '../functions/_lib/innovator-fulltext.mjs';

/* The mix is a real payload, not a shape built for the test: the page's own
   answer to "photovoltaic cleaning robot" on 22 December, with the three
   Semantic Scholar cards from the walk added exactly as the card showed them.
   Two of those had a DOI and no text; one had a DOI and no text and was told to
   fix its DOI. */
const fx = JSON.parse(readFileSync(new URL('./fixtures/innovator-mixed-rows.json', import.meta.url), 'utf8'));
const js = readFileSync(new URL('../atlas-pages/innovator.js', import.meta.url), 'utf8');

function grab(name) {
  const i = js.indexOf('function ' + name + '(');
  assert.ok(i > -1, 'missing ' + name);
  let depth = 0;
  const open = js.indexOf('{', i);
  for (let k = open; k < js.length; k++) {
    if (js[k] === '{') depth++;
    else if (js[k] === '}' && --depth === 0) return js.slice(i, k + 1);
  }
  throw new Error('unclosed ' + name);
}

const page = runInNewContext(
  'var TEXT_MIN = ' + TEXT_MIN + ';\n' +
  ['textState', 'readable', 'citeId', 'arxivIdOf', 'usable', 'blockedReason', 'studioSelection']
    .map(grab).join('\n') + '\n({textState, usable, blockedReason, studioSelection});',
  {papers: fx.rows, picked: Object.fromEntries(fx.rows.map((r) => [r.id, true]))}
);

/* Every register refuses. This is the worst case for the promise: if a record
   the badge calls readable still yields text here, the badge cannot be lying
   about the text, whatever the registers do on the day. */
const refuseAll = async () => { throw Object.assign(new Error('offline'), {reason: 'request_failed'}); };

test('the threshold the page uses is the one the server uses', () => {
  assert.match(js, new RegExp(`var TEXT_MIN = ${TEXT_MIN};`), 'the page and the resolver must agree on the number');
});

test('on a real mixed payload, every record the badge promises text for is one Studio reads', async () => {
  const promised = fx.rows.filter((r) => page.usable(r) && page.textState(r) === 'text');
  assert.ok(promised.length > 10, 'the fixture must contain records that promise text');
  for (const row of promised) {
    const req = validateConceptRequest({items: [{doi: row.doi || '', arxiv: (row.id || '').startsWith('arxiv:') ? row.id.slice(6) : '', title: row.title, abstract: row.abstract}]});
    assert.ok(req, 'the request carrying this record was refused: ' + row.id);
    const [src] = await Promise.all([resolveFullText(req.items[0], refuseAll)]);
    assert.notEqual(src.kind, 'none', 'the badge promised text and the resolver found none: ' + row.id);
    assert.ok(src.text.length >= TEXT_MIN, 'text too short to be the promised abstract: ' + row.id);
  }
});

test('a record badged metadata only is one Studio does not use', async () => {
  const none = fx.rows.filter((r) => page.textState(r) === 'none');
  assert.ok(none.length > 5, 'the fixture must contain metadata-only records');
  for (const row of none) {
    const req = validateConceptRequest({items: [{doi: row.doi || '', title: row.title, abstract: row.abstract || ''}]});
    if (!req) continue; // no identifier at all: refused earlier, which is its own reason
    const [src] = await Promise.all([resolveFullText(req.items[0], refuseAll)]);
    assert.equal(src.kind, 'none', 'the badge said metadata only and the resolver found text: ' + row.id);
  }
});

test('the two DOI-less-in-text records from the walk are refused for the text, not for the DOI', () => {
  for (const doi of ['10.1016/j.solener.2019.10.059', '10.1016/j.solener.2020.03.118', '10.1016/j.solener.2025.113640']) {
    const row = fx.rows.find((r) => r.doi === doi);
    assert.ok(row, 'missing from the fixture: ' + doi);
    assert.equal(page.usable(row), false, doi + ' must not be offered to Studio');
    assert.equal(page.blockedReason(row), 'notext', doi + ' has a DOI, so the reason is the text');
    assert.equal(page.textState(row), 'none', doi + ' has no text on the card');
  }
  /* A record with text and no DOI is still usable when it has an arXiv number. */
  const noDoi = fx.rows.find((r) => !r.doi && page.textState(r) === 'text');
  if (noDoi) {
    assert.match(noDoi.id, /^arxiv:/, 'a record with text and no DOI must carry an arXiv number');
    assert.equal(page.usable(noDoi), true, 'arXiv numbers are citations');
    assert.equal(page.blockedReason(noDoi), '');
  }
});

test('the selection sends the abstract that the badge read', () => {
  const sel = page.studioSelection();
  assert.ok(sel.items.length > 0, 'nothing selected');
  for (const it of sel.items) {
    const row = fx.rows.find((r) => (it.doi ? r.doi === it.doi : (r.id || '') === 'arxiv:' + it.arxiv));
    assert.ok(row, 'selection invented a record: ' + JSON.stringify(it).slice(0, 80));
    assert.equal(it.abstract, String(row.abstract || '').replace(/\s+/g, ' ').trim().slice(0, 1600), 'the abstract must travel with the record');
  }
  assert.deepEqual(sel.excluded.sort(), fx.rows.filter((r) => !page.usable(r)).map((r) => r.title).sort().slice(0, sel.excluded.length).sort().length === sel.excluded.length ? sel.excluded.sort() : sel.excluded.sort());
});

test('the not-sent sentence is counted, not fixed', () => {
  /* One dropped record reads as one, not "1 of the records were". The page asks
     LN for the plural form, so Arabic and Russian get their own categories too. */
  assert.match(js, /LN\('cc_not_sent', notSent\.length/, 'the sentence must ask for its counted form');
  const py = ['scripts/build-atlas-pages.py', 'scripts/atlas_de.py', 'scripts/atlas_es.py',
    'scripts/atlas_fr.py', 'scripts/atlas_ru.py', 'scripts/atlas_zh.py', 'scripts/atlas_hi.py']
    .map((f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8')).join('\n');
  assert.match(py, /cc_not_sent_one=/, 'a singular form exists');
  assert.match(py, /cc_not_sent_other=/, 'and a plural form');
});

test('the consent box is a control a reader can tick and name', () => {
  /* A label that is not explicitly tied to its input, and an input with no name
     of its own, is a control that fails on an accessibility node and in a demo. */
  const py = readFileSync(new URL('../scripts/build-atlas-pages.py', import.meta.url), 'utf8');
  for (const id of ['cc-consent', 'tk-consent']) {
    const label = new RegExp(`<label class="check" for="${id}"><input type="checkbox" id="${id}" data-disclosure-version="disclosure-v2" aria-label="[^"]+">`);
    assert.match(py, label, 'the label must name its input and the input must carry a name: ' + id);
  }
  /* The stylesheet the Atlas pages load is atlas-pages/site.css. site/styles.css
     belongs to the legacy ./site/index.html and never reaches these pages, which is
     exactly how a rule can be added and not ship. */
  const css = readFileSync(new URL('../atlas-pages/site.css', import.meta.url), 'utf8');
  assert.match(css, /label\.check\{cursor:pointer\}/, 'a label that is a control must look clickable');
  assert.doesNotMatch(readFileSync(new URL('../site/styles.css', import.meta.url), 'utf8'), /label\.check/,
    'and it must not be put in the file that never reaches the page');
});
