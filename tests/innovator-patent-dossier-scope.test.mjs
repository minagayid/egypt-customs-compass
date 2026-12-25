import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const js = readFileSync(new URL('../atlas-pages/innovator.js', import.meta.url), 'utf8');
const extract = (name, next) => {
  const start = js.indexOf('  function ' + name + '(');
  const end = js.indexOf(next, start);
  assert.ok(start >= 0 && end > start);
  return js.slice(start, end).trimEnd();
};
const formats = [
  extract('patentDossierRows', '  function dossierText('),
  extract('dossierText', '  function logText('),
  extract('dossierCsv', '  /* A .ris file'),
  extract('risText', '  var risBtn'),
].join('\n');

const row = (number, kind) => ({
  publicationNumber: number, kind, dates: { publication: '2019-04-03' },
  source: 'EPO Linked Open Data', url: 'https://example.invalid/' + number,
});

function run(dossierPatents, patents, dossier = []) {
  const context = { dossierPatents, patents, dossier, log: [], stamp: () => '2026-12-25', L: (_, d) => d, doiUrl: (doi) => 'https://doi.org/' + doi };
  vm.createContext(context);
  vm.runInContext(formats, context);
  return context;
}

/* The defect this guards: a person ticked four papers, downloaded the RIS, and got
   twenty-three records because the last register search had written nineteen patent
   rows into the export. A search result is a candidate, not a choice. */
test('a register search does not write its own rows into the export', () => {
  const ctx = run([], [row('EP0328049B1', 'B1'), row('EP0328053B1', 'B1')]);
  for (const format of ['dossierText', 'dossierCsv', 'risText']) {
    const text = ctx[format]();
    /* The number alone is not the test: the explanation line names EP0328049B1 as its
       example. A row that was exported carries its own register link and state. */
    assert.ok(!text.includes('https://example.invalid/'), format + ' carried a patent nobody added');
    assert.ok(!text.includes('metadata_only'), format + ' carried a patent nobody added');
    assert.ok(!text.includes('TY  - PAT'), format + ' carried a patent block nobody added');
  }
});

test('the patents a person added are the ones the file carries', () => {
  const ctx = run([row('EP0328049B1', 'B1')], [row('EP0328049B1', 'B1'), row('EP0328053B1', 'B1')]);
  const ris = ctx.risText();
  assert.ok(ris.includes('ID  - EP0328049B1'));
  assert.ok(!ris.includes('EP0328053B1'), 'a patent that was not added reached the RIS');
  const csv = ctx.dossierCsv();
  assert.ok(csv.includes('EP0328049B1'));
  assert.ok(!csv.includes('EP0328053B1'), 'a patent that was not added reached the CSV');
  assert.ok(ctx.dossierText().includes('EP0328049B1'));
  assert.ok(!ctx.dossierText().includes('EP0328053B1'));
});

test('the export reads the dossier, the add path writes it, and the count agrees with it', () => {
  const rows = js.slice(js.indexOf('function patentDossierRows'), js.indexOf('function dossierText'));
  assert.ok(rows.includes('dossierPatents.map'), 'patentDossierRows must read the dossier, not the search rows');
  assert.match(js, /var patents = \[\], dossierPatents = readArr\(PSTORE\)/);
  assert.match(js, /dossierPatents\.push\(pt\);\s*writeArr\(PSTORE, dossierPatents\)/);
  assert.ok(!/patents\.push\(record\)/.test(js), 'a register row must not be pushed straight into the dossier');
  assert.match(js, /var n = dossier\.length \+ dossierPatents\.length/, 'the count must be what the file will carry');
  assert.match(js, /function wirePatentAddButtons\(\)/, 'a patent row needs its own add control');
});
