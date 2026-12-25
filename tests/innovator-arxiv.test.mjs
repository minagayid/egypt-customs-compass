import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const js = read('atlas-pages/innovator.js');
const srv = read('functions/_lib/innovator-concepts.mjs');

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

const pageFns = 'var TEXT_MIN = 80;\n' + [grab('textState'), grab('readable'), grab('arxivIdOf'), grab('citeId'), grab('usable')].join('\n');

test('usable means readable and citable: a DOI or an arXiv number', () => {
  const usable = runInNewContext(pageFns + '\nusable;', {});
  const long = 'An abstract long enough to be worth sending to a model. '.repeat(3);
  assert.equal(usable({doi: '10.1/x', abstract: long}), true, 'DOI, text readable');
  assert.equal(usable({id: 'arxiv:2304.01234', abstract: long}), true, 'arXiv id, text readable, no DOI');
  assert.equal(usable({id: 'arxiv:2304.01234', oa: {url: 'x'}}), true, 'arXiv id, open copy, text unknown until sent');
  assert.equal(usable({abstract: long}), false, 'readable but nothing to cite');
  assert.equal(usable({doi: '10.1/x'}), false, 'citable but nothing to read');
  assert.equal(usable({id: 'openalex:W1', abstract: long}), false, 'another identifier is not a citation');
});

test('badge, filter and Studio selection all call that one function', () => {
  /* The badge: usable -> yes, readable but not usable -> nocite, else no. */
  assert.match(js, /usable\(p\)[\s\S]{0,160}?iv_read_yes/);
  assert.match(js, /iv_read_unknown/, 'an open copy with no text is not promised as readable');
  assert.match(js, /readable\(p\)[\s\S]{0,80}?iv_read_nocite/);
  assert.match(js, /iv_read_no/);
  /* The filter. */
  assert.match(js, /if \(onlyReadable && !usable\(p\)\) return;/);
  /* The refusal names the unreadable-but-ticked records. */
  assert.match(js, /var blank = papers\.filter\(function \(p\) \{ return picked\[p\.id\] && !usable\(p\); \}\);/);
  assert.match(js, /function blockedReason\(p\)/, 'the refusal names which thing a record lacks');

  /* And the selection sends exactly what usable accepts, for every shape of record. */
  const long = 'An abstract long enough to be worth sending to a model. '.repeat(3);
  const corpus = [
    {id: 'doi:10.1/a', doi: '10.1/a', abstract: long, title: 'A'},
    {id: 'arxiv:2304.01234', oa: {url: 'x'}, title: 'B'},
    {id: 'openalex:W2', abstract: long, title: 'C'},
    {id: 'crossref:10.1/d', doi: '10.1/d', title: 'D'},
    {id: 'europepmc:5', title: 'E'}
  ];
  const picked = {};
  for (const p of corpus) picked[p.id] = true;
  const sel = runInNewContext(
    pageFns + '\n' + grab('studioSelection') + '\n({usable: usable, selection: studioSelection()});',
    {papers: corpus, picked}
  );
  const usable = sel.usable;
  const selection = sel.selection;
  const usableIds = corpus.filter(usable).map((p) => p.id).sort().join('|');
  const sentIds = selection.items.map((it) => (it.doi ? 'doi:' + it.doi : 'arxiv:' + it.arxiv)).sort().join('|');
  assert.equal(sentIds, usableIds, 'Studio is sent exactly the records the badge calls usable');
  assert.equal(selection.items.find((it) => it.arxiv).arxiv, '2304.01234', 'bare number, no prefix');
  assert.equal([...selection.excluded].sort().join('|'), 'C|D|E', 'the rest are named, not silently dropped');
});

test('the server takes an arXiv number where it used to demand a DOI', () => {
  assert.match(srv, /export function normalizeArxiv/);
  /* 0012 lets a record that came from a file travel too, so the guard names three ids. */
  assert.match(srv, /if \(!doi && !arxiv && !text\) return null;/);
  assert.match(srv, /const id = doi \? `doi:\$\{doi\}` : arxiv \? `arxiv:\$\{arxiv\}` : textId\(title, text\);/);
  const src = srv.match(/export function normalizeArxiv[\s\S]*?\n}/)[0].replace('export ', '');
  const norm = runInNewContext(src + '\nnormalizeArxiv;', {});
  assert.equal(norm('2304.01234'), '2304.01234');
  assert.equal(norm('arxiv:2304.01234v2'), '2304.01234v2');
  assert.equal(norm(' 2304.01234 '), '2304.01234');
  assert.equal(norm('10.1000/xyz'), '', 'a DOI is not an arXiv number');
  assert.equal(norm(''), '');
  assert.equal(norm(null), '');
});

test('the consent line says what actually leaves the page: DOIs and arXiv numbers', () => {
  const files = ['scripts/build-atlas-pages.py', 'scripts/atlas_de.py', 'scripts/atlas_es.py',
    'scripts/atlas_fr.py', 'scripts/atlas_ru.py', 'scripts/atlas_zh.py', 'scripts/atlas_hi.py'];
  for (const f of files) {
    const lines = read(f).match(/iv_disclose='[^']*'/g) || [];
    assert.ok(lines.length > 0, 'no iv_disclose in ' + f);
    for (const line of lines) assert.match(line, /arXiv/, 'the consent line in ' + f + ' does not name arXiv numbers');
  }
});
