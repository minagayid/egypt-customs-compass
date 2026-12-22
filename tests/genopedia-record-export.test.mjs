import test from 'node:test';
import assert from 'node:assert/strict';
import {buildRecord} from '../atlas-genopedia/record-export.mjs';

const profile = {
  id: 'P04637',
  name: 'Cellular tumor antigen p53',
  genes: ['TP53'],
  organism: 'Homo sapiens',
  length: 8,
  mass: 43653.2,
  sequence: 'MEEPQSD',
  experimental: {status: 'ok', id: '1TUP', methods: ['X-ray'], resolution: 2.2, chainInfo: [{chain: 'A'}]},
  predicted: {status: 'ok', entry: 'AF-P04637-F1', mean: 72.345, points: [[1, 0, 0, 0, 90]]},
  structures: {pdb: {entries: [{id: '1TUP'}, {id: '2OCJ'}]}},
  rna: {status: 'ok', id: 'NM_000546.6', length: 2512, start: 213, end: 1367, exons: [{}, {}, {}], ensembl: 'ENST00000269305.9', genome: {status: 'ok', assembly: 'GRCh38', chromosome: '17', strand: -1}}
};

test('a record exports as JSON, text and FASTA, and every shape names its source', () => {
  const entry = buildRecord(profile, {caveat: 'Read the record for its caveats.', now: new Date('2026-12-22T12:00:00Z')});
  assert.ok(entry);
  const json = JSON.parse(entry.json);
  assert.equal(json.protein.accession, 'P04637');
  assert.equal(json.protein.massDa, 43653);
  assert.match(json.sources.protein, /uniprot\.org\/uniprotkb\/P04637\/entry/);
  assert.equal(json.retrieved, '2026-12-22T12:00:00Z');
  assert.ok(json.caveats.includes('Read the record for its caveats.'));
  assert.equal(json.structures.deposited.entry, '1TUP');
  assert.equal(json.structures.predicted.meanPLDDT, 72.35);
  assert.equal(json.transcript.assembly, 'GRCh38');
  assert.equal(json.transcript.strand, '-');
  assert.equal(json.structures.linkedEntries, 2);
});

test('the plain text carries the date, the source and the caveats in words', () => {
  const entry = buildRecord(profile, {caveat: 'Read the record for its caveats.', now: new Date('2026-12-22T12:00:00Z')});
  assert.match(entry.text, /Retrieved 2026-12-22T12:00:00Z from https:\/\/www\.uniprot\.org/);
  assert.match(entry.text, /Caveats/);
  assert.match(entry.text, /Read the record for its caveats\./);
  assert.match(entry.text, /predicted, not measured/);
  assert.match(entry.text, /transcript map, not a measured or predicted 3D RNA fold/);
});

test('the FASTA header names the source and the file carries the caveat', () => {
  const entry = buildRecord(profile, {caveat: 'Read the record for its caveats.'});
  const [header, caveat, sequence] = entry.fasta.split('\n');
  assert.match(header, /^>P04637 /);
  assert.match(header, /source=https:\/\/www\.uniprot\.org\/uniprotkb\/P04637\/entry/);
  assert.match(header, /length=8/);
  assert.match(caveat, /^; /);
  assert.equal(sequence, 'MEEPQSD');
});

test('a record with no accession does not produce a file', () => {
  assert.equal(buildRecord(null), null);
  assert.equal(buildRecord({}), null);
});

test('a missing structure is stated in the file rather than left blank', () => {
  const entry = buildRecord({...profile, experimental: {status: 'noCrossRef'}, predicted: {status: 'unavailable'}}, {});
  const json = JSON.parse(entry.json);
  assert.equal(json.structures.deposited, null);
  assert.equal(json.structures.predicted, null);
  assert.match(entry.text, /Deposited structure: none drawn for this record\./);
  assert.match(entry.text, /AlphaFold did not answer/);
});

test('curated function text travels with its attribution, in the JSON and in the text', () => {
  const withCurated = {...profile, curated: {
    function: 'Multifunctional transcription factor.',
    locations: ['Cytoplasm; Nucleus'],
    keywords: [{id: 'KW-0001', name: 'Apoptosis'}],
    source: {name: 'UniProt', licence: 'CC BY 4.0'}
  }};
  const entry = buildRecord(withCurated, {});
  const json = JSON.parse(entry.json);
  assert.equal(json.curated.function, 'Multifunctional transcription factor.');
  assert.deepEqual(json.curated.keywords, ['Apoptosis']);
  assert.match(json.curated.attribution, /UniProt, licensed CC BY 4\.0/);
  assert.equal(json.sources.curated, 'UniProt, CC BY 4.0');
  assert.match(entry.text, /What it does — UniProt, CC BY 4\.0, shown as written:/);
  assert.match(entry.text, /Attribution: Function, location and keywords from UniProt, licensed CC BY 4\.0/);
});

test('an unreadable curated fetch is named in the file, not left as a silent null', () => {
  const blind = {...profile, curated: {status: 'unavailable', function: null, locations: [], keywords: []}};
  const entry = buildRecord(blind);
  const json = JSON.parse(entry.json);
  assert.equal(json.curatedStatus, 'unavailable');
  assert.match(json.caveats.join(' '), /curated function text could not be read/);
  assert.match(entry.text, /curated function text could not be read/);
});

test('a record the source answered with no curated text carries no such caveat', () => {
  const none = {...profile, curated: {status: 'none', function: null, locations: [], keywords: []}};
  const entry = buildRecord(none);
  const json = JSON.parse(entry.json);
  assert.equal(json.curatedStatus, 'none');
  assert.doesNotMatch(json.caveats.join(' '), /curated function text could not be read/);
  assert.doesNotMatch(entry.text, /curated function text could not be read/);
});

test('a record with no curated text carries no attribution and no empty heading', () => {
  const entry = buildRecord(profile, {});
  const json = JSON.parse(entry.json);
  assert.equal(json.curated, null);
  assert.equal(json.sources.curated, null);
  assert.doesNotMatch(entry.text, /What it does/);
});
