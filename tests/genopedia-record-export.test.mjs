import test from 'node:test';
import assert from 'node:assert/strict';
import {buildRecord} from '../atlas-genopedia/record-export.mjs';

const profile = {
  id: 'P04637',
  name: 'Cellular tumor antigen p53',
  genes: ['TP53'],
  organism: 'Homo sapiens',
  length: 7,
  fetchedAt: '2026-12-22T12:00:00Z',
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
  assert.match(json.sources.find(x => x.type === 'protein record').url, /uniprot\.org\/uniprotkb\/P04637\/entry/);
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
  assert.match(header, /length=7/);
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
  assert.match(entry.text, /Predicted structure: unavailable in this record\./);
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
  assert.equal(json.sources.find(x => x.type === 'curated annotation').name, 'UniProt (CC BY 4.0)');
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
  assert.equal(json.sources.find(x => x.type === 'curated annotation'), undefined);
  assert.doesNotMatch(entry.text, /What it does/);
});

/* #166: a file that leaves the page has to carry where it came from, which
   snapshot, when it left, and whether its sequence was actually compared - and it
   has to survive the round trip through JSON with every field intact. */
test('every export names its sources, its versions, both times and the sequence match', () => {
  const profile = {
    id: 'P69905', name: 'HBA_HUMAN', genes: ['HBA1'], organism: 'Homo sapiens', reviewed: true,
    length: 50, sequence: 'MVLSPADKTNVKAAWGKVGAHAGEYGAALERMFLSFPTTKTYFPHFDLSH',
    fetchedAt: '2026-12-26T05:00:00.400Z',
    release: '2026_04',
    variants: { status: 'ok', total: 40, shown: [{ pos: 2, from: 'V', to: 'A', significance: 'x', ids: [{ db: 'dbSNP', id: 'rs1' }] }], source: { url: 'https://www.uniprot.org/uniprotkb/P69905/entry' } },
    structures: { pdb: { entries: [] } }
  };
  const built = buildRecord(profile, { now: new Date('2026-12-26T06:00:00Z') });
  const read = JSON.parse(built.json);

  assert.equal(read.exportedAt, '2026-12-26T06:00:00Z', 'the export time is missing');
  assert.equal(read.retrieved, '2026-12-26T05:00:00Z', 'the retrieval time is the export time');
  assert.ok(read.sources.length >= 1, 'no sources listed');
  const protein = read.sources.find(s => s.type === 'protein record');
  assert.ok(protein, 'the protein source is not typed');
  assert.equal(protein.version.state, 'reported');
  assert.equal(protein.version.value, '2026_04', 'the version the source reported was dropped');
  for (const source of read.sources) {
    assert.ok(source.type && source.name, 'a source has no type or name');
    assert.equal(source.retrieved, read.retrieved, 'a source has no retrieval time');
    assert.ok(source.version && ['reported', 'not-reported-by-source'].includes(source.version.state), 'a source has no version state');
  }
  assert.equal(read.sequenceMatch.state, 'identical');
  assert.equal(read.sequenceMatch.residues, profile.sequence.length);
  /* The variant list is a list of variants, and it says where the call came from. */
  assert.equal(read.variants.totalState, 'known');
  assert.equal(read.variants.truncated, true);
  assert.equal(read.variants.callSource, 'UniProt natural variants, as recorded in the entry');
  assert.equal(read.variants.list[0].isVariant, true);
  assert.equal(read.variants.list[0].callSource, 'UniProt natural variants');
  /* Field by field through the text export too: the same facts, in words. */
  assert.match(built.text, /Exported 2026-12-26T06:00:00Z/);
  assert.match(built.text, /Retrieved 2026-12-26T05:00:00Z/);
  assert.match(built.text, /Sequence match: identical/);
  assert.match(built.text, /protein record: UniProt, .*\(2026_04\)/);
});

test('a sequence that does not match the one served says so', () => {
  const built = buildRecord({ id: 'P04637', length: 5, sequence: 'MKKAA' }, { now: new Date('2026-12-26T06:00:00Z'), servedSequence: 'MKKAB' });
  const read = JSON.parse(built.json);
  assert.equal(read.sequenceMatch.state, 'differs');
  assert.equal(read.sequenceMatch.firstMismatchAt, 5);
});

test('an unknown variant total is not a limit of zero', () => {
  const built = buildRecord({ id: 'P04637', length: 5, sequence: 'MKKAA', variants: { status: 'ok', shown: [{ pos: 1, from: 'M', to: 'A' }] } }, { now: new Date('2026-12-26T06:00:00Z') });
  const read = JSON.parse(built.json);
  assert.equal(read.variants.total, null);
  assert.equal(read.variants.totalState, 'unknown');
  assert.equal(read.variants.truncated, null);
});

test('missing retrieval times and invalid sequence metadata remain explicit', () => {
  const record = buildRecord({...profile, fetchedAt: undefined, length: 8});
  assert.equal(JSON.parse(record.json).retrieved, null);
  assert.equal(record.fasta, '');
  assert.equal(buildRecord({...profile, id: 'P1'}), null);
});
