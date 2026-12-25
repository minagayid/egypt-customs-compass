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

test('patent-only and mixed dossier exports retain exact EPO identity and scope', () => {
  const patents = [['A1', '2017-10-25'], ['B1', '2019-04-03']].map(([kind,date]) => ({
    number: 'EP3234479'+kind, kind, date, source: 'EPO Publication Server', retrieved: '2026-12-21',
    url: 'https://data.epo.org/publication-server/rest/v1.2/patents/EP3234479NW'+kind+'/document.html',
  }));
  const context = { dossierPatents: patents, patents: [], dossier: [], log: [], stamp: () => '2026-12-21', L: (_,d) => d, doiUrl: doi => 'https://doi.org/'+doi };
  vm.createContext(context);
  vm.runInContext(formats, context);
  for (const format of ['dossierText','dossierCsv','risText']) {
    const text = context[format]();
    assert.ok(!text.includes('Nothing in the dossier yet'));
    for (const row of patents) {
      for (const token of [row.number, row.date, row.url, row.source, 'metadata_only', 'not checked']) {
        assert.ok(text.includes(token), format + ': ' + token);
      }
    }
  }
  const [header, row] = context.dossierCsv().split('\r\n').map(s => s.slice(1,-1).split('","'));
  assert.equal(row[header.indexOf('first_author')], '');
  assert.equal(row[header.indexOf('source_url')], patents[0].url);
  assert.ok(context.risText().includes('UR  - '+patents[0].url));
  assert.ok(!context.risText().includes('AU  - '));
  context.dossier.push({title:'Fixture paper', author:'Example', doi:'10.1234/test'});
  assert.match(context.dossierText(), /Fixture paper/);
  assert.match(context.dossierCsv(), /10\.1234\/test/);
  assert.match(context.risText(), /AU  - Example/);
  assert.match(context.risText(), /ID  - EP3234479A1/);
});
