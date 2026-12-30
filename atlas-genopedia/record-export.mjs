'use strict';
/* What leaves the page when someone exports a record.
   The page's honesty has to travel with the file: every export names the source
   it came from, when it was read, and the same caveats the page prints. Nothing
   here adds a fact the page does not already show. */

import {exportSequence} from './search-export.mjs';
import {proteinProperties} from './sequence.mjs';

const UNIPROT = 'https://www.uniprot.org/uniprotkb';
const RCSB = 'https://www.rcsb.org/structure';
const ALPHAFOLD = 'https://alphafold.ebi.ac.uk/entry';
const NCBI = 'https://www.ncbi.nlm.nih.gov/nuccore';
const ENSEMBL = 'https://www.ensembl.org/Homo_sapiens/Transcript/Summary?t=';

function clean(value) {
  return typeof value === 'string' ? value : value == null ? '' : String(value);
}

/* UniProt's curated function and location text travels with its attribution.
   An export that dropped the attribution would be worse than no export. */
function curatedBlock(curated) {
  if (!curated || typeof curated !== 'object') return null;
  const fn = typeof curated.function === 'string' && curated.function.trim() ? curated.function.trim() : null;
  const locations = Array.isArray(curated.locations) ? curated.locations.filter(x => typeof x === 'string' && x.trim()).map(x => x.trim()) : [];
  const keywords = Array.isArray(curated.keywords) ? curated.keywords.map(k => clean(k && k.name)).filter(Boolean) : [];
  if (!fn && !locations.length && !keywords.length) return null;
  return {
    function: fn,
    locations,
    keywords,
    attribution: 'Function, location and keywords from UniProt, licensed CC BY 4.0. Shown as written, not paraphrased.'
  };
}

/* The sequence in the file against the sequence the record carried. Identical is
   the normal case; a difference is worth naming rather than shipping. */
function sequenceMatch(exported, served) {
  const a = clean(exported), b = clean(served);
  if (!b) return { state: 'unchecked', note: 'The record carried no sequence to compare against.' };
  if (a === b) return { state: 'identical', residues: a.length, note: 'Compared character for character with the sequence served in the same answer.' };
  let at = 0;
  while (at < a.length && at < b.length && a[at] === b[at]) at += 1;
  return { state: 'differs', residues: a.length, firstMismatchAt: at + 1, note: 'The sequence in this file is not the one the record served.' };
}

/* One record, as the three shapes a person can actually send: a FASTA for a
   sequence tool, a JSON for a script, and a plain text for an email. */
export function buildRecord(profile, options = {}) {
  if (!profile || typeof profile !== 'object') return null;
  const id = clean(profile.id);
  if (typeof profile.id !== 'string' || !/^(?:[OPQ][0-9][A-Z0-9]{3}[0-9]|[A-NR-Z][0-9](?:[A-Z][A-Z0-9]{2}[0-9]){1,2})$/.test(id)) return null;
  const when = options.now instanceof Date ? options.now : new Date();
  const stamp = value => clean(value).replace(/\.\d+Z$/, 'Z');
  /* Two different moments: when the record was read from the source, and when this
     file left the page. Printing one as the other hides how old the copy is. */
  const retrieved = stamp(options.retrieved) || stamp(profile.fetchedAt) || null;
  const exportedAt = when.toISOString().replace(/\.\d+Z$/, 'Z');
  /* A version that the source did not report is not the same fact as a version we
     could not read, and neither is a null. Say which one it is. */
  const versionOf = (reported) => reported == null || reported === ''
    ? { value: null, state: 'not-reported-by-source' }
    : { value: clean(reported), state: 'reported' };
  const caveat = clean(options.caveat);
  const sequence = exportSequence(profile)?.sequence ?? "";

  const pdb = profile.experimental && profile.experimental.status === 'ok' ? {
    entry: clean(profile.experimental.id),
    method: Array.isArray(profile.experimental.methods) ? profile.experimental.methods.join(' / ') : null,
    resolution: Number.isFinite(profile.experimental.resolution) ? profile.experimental.resolution : null,
    chains: Array.isArray(profile.experimental.chainInfo) ? profile.experimental.chainInfo.length : null,
    url: profile.experimental.id ? `${RCSB}/${profile.experimental.id}` : null
  } : null;
  const predicted = profile.predicted && profile.predicted.status === 'ok' ? {
    entry: clean(profile.predicted.entry),
    meanPLDDT: Number.isFinite(profile.predicted.mean) ? Math.round(profile.predicted.mean * 100) / 100 : null,
    residues: Array.isArray(profile.predicted.points) ? profile.predicted.points.length : null,
    url: profile.predicted.entry ? `${ALPHAFOLD}/${id}` : null,
    licence: 'AlphaFold DB (EMBL-EBI / Google DeepMind): CC BY 4.0'
  } : null;
  const rna = profile.rna && profile.rna.status === 'ok' ? {
    refseq: clean(profile.rna.id),
    length: Number.isFinite(profile.rna.length) ? profile.rna.length : null,
    codingStart: Number.isFinite(profile.rna.start) ? profile.rna.start : null,
    codingEnd: Number.isFinite(profile.rna.end) ? profile.rna.end : null,
    exons: Array.isArray(profile.rna.exons) ? profile.rna.exons.length : null,
    assembly: profile.rna.genome?.status === 'ok' ? clean(profile.rna.genome.assembly) : null,
    chromosome: profile.rna.genome?.status === 'ok' ? clean(profile.rna.genome.chromosome) : null,
    strand: profile.rna.genome?.status === 'ok' ? (profile.rna.genome.strand < 0 ? '-' : '+') : null,
    url: profile.rna.id ? `${NCBI}/${profile.rna.id}` : null,
    ensembl: profile.rna.ensembl ? `${ENSEMBL}${clean(profile.rna.ensembl).split('.')[0]}` : null,
    note: 'This is a transcript map, not a measured or predicted 3D RNA fold.'
  } : null;
  const entries = Array.isArray(profile.structures?.pdb?.entries) ? profile.structures.pdb.entries.length : null;

  const curatedState = profile.curated?.status ?? 'unavailable';
  /* Properties computed from the sequence travel with the sequence, each with
     the method that produced it. */
  const computed = sequence ? proteinProperties(sequence) : null;
  const props = Number.isFinite(computed?.pI) && Number.isFinite(computed?.gravy) ? computed : null;
  const variantsState = profile.variants?.status ?? 'unavailable';
  const variantList = Array.isArray(profile.variants?.shown) ? profile.variants.shown : [];
  const variantsBlock = variantsState === 'ok' ? {
    total: Number.isFinite(profile.variants.total) ? profile.variants.total : null,
    /* "UniProt lists 12 of 40" and "UniProt did not say how many" are different
       facts. A null total with no state read as a limit of zero. */
    totalState: Number.isFinite(profile.variants.total) ? 'known' : 'unknown',
    shown: variantList.length,
    truncated: Number.isFinite(profile.variants.total) ? variantList.length < profile.variants.total : null,
    source: 'UniProt, CC BY 4.0',
    callSource: 'UniProt natural variants, as recorded in the entry',
    url: profile.variants.source?.url ?? null,
    list: variantList.map(v => ({
      isVariant: true,
      position: v.pos,
      change: `${clean(v.from)}${v.pos}${clean(v.to)}`,
      significance: v.significance || null,
      callSource: 'UniProt natural variants',
      identifiers: Array.isArray(v.ids) ? v.ids.map(x => `${clean(x.db)}:${clean(x.id)}`) : []
    }))
  } : null;
  const facts = {
    accession: id,
    name: clean(profile.name) || null,
    genes: Array.isArray(profile.genes) ? profile.genes.map(clean).filter(Boolean) : [],
    organism: clean(profile.organism) || null,
    reviewed: profile.reviewed === true ? true : undefined,
    length: Number.isFinite(profile.length) ? profile.length : null,
    massDa: Number.isFinite(profile.mass) ? Math.round(profile.mass) : null
  };
  Object.keys(facts).forEach(key => facts[key] === undefined && delete facts[key]);

  const record = {
    format: 'GenoPedia record',
    formatVersion: 1,
    retrieved,
    protein: facts,
    sequence: sequence ? { length: sequence.length, residues: sequence } : null,
    structures: {
      deposited: pdb,
      predicted,
      linkedEntries: entries
    },
    transcript: rna,
    curated: curatedBlock(profile.curated),
    curatedStatus: curatedState,
    properties: props ? {
      isoelectricPoint: Math.round(props.pI * 100) / 100,
      gravy: Math.round(props.gravy * 1000) / 1000,
      method: 'Computed from the sequence above: pI from the EMBOSS pKa set, GRAVY from Kyte–Doolittle.'
    } : null,
    variants: variantsBlock,
    variantsStatus: variantsState,
    /* Each source with its type, its address, the snapshot it was read at and the
       version the source itself reported - or the fact that it reported none. */
    sources: [
      { type: 'protein record', name: 'UniProt', url: `${UNIPROT}/${id}/entry`, retrieved, version: versionOf(profile.release ?? profile.entryVersion) },
      curatedBlock(profile.curated) ? { type: 'curated annotation', name: 'UniProt (CC BY 4.0)', url: `${UNIPROT}/${id}/entry#function`, retrieved, version: versionOf(profile.release ?? profile.entryVersion) } : null,
      pdb ? { type: 'structure', name: 'RCSB PDB', url: pdb.url, retrieved, version: versionOf(null) } : null,
      predicted ? { type: 'structure', name: 'AlphaFold DB', url: predicted.url, retrieved, version: versionOf(null) } : null,
      rna ? { type: 'transcript', name: 'NCBI RefSeq, joined to Ensembl for the genomic position', url: rna.url ?? null, retrieved, version: versionOf(profile.rna?.version ?? profile.rna?.id) } : null
    ].filter(Boolean),
    /* Did the sequence in this file match the one the source served in the same
       answer? A file that carries residues nobody compared is not evidence. */
    sequenceMatch: sequence ? sequenceMatch(sequence, clean(options.servedSequence ?? profile.sequence)) : null,
    exportedAt,
    caveats: [
      caveat,
      profile.sequence && !sequence ? 'Sequence omitted because the source record failed export validation.' : '',
      'Deposited structures can contain mutations, extra chains or missing residues; check the linked PDB entry before comparing with the canonical sequence.',
      'The two structure panels are drawn at independent scales and are not aligned.',
      'An annotation match says a record carries that annotation, not that the protein does that job for a patient.',
      curatedState === 'unavailable'
        ? 'UniProt’s curated function text could not be read when this record was fetched; the rest of the record is unaffected.'
        : '',
      variantsState === 'unavailable'
        ? 'UniProt’s variant list could not be read when this record was fetched; the rest of the record is unaffected.'
        : '',
      'A variant entry records that a change has been seen and how UniProt describes it. It is not a diagnosis, and a variant absent from this list is not evidence about any person.'
    ].filter(Boolean)
  };

  const json = `${JSON.stringify(record, null, 2)}\n`;

  const lines = [];
  lines.push(`GenoPedia record — ${facts.name || id}`);
  lines.push(`Retrieved ${retrieved ?? 'at an unknown time'} from ${UNIPROT}/${id}/entry`);
  lines.push(`Exported ${exportedAt} by GenoPedia, format version ${record.formatVersion}`);
  lines.push('');
  lines.push(`Accession: ${id}`);
  if (facts.name) lines.push(`Name: ${facts.name}`);
  if (facts.genes.length) lines.push(`Gene: ${facts.genes.join(', ')}`);
  if (facts.organism) lines.push(`Organism: ${facts.organism}`);
  if (facts.length) lines.push(`Length: ${facts.length} aa`);
  if (facts.massDa) lines.push(`Mass: ${facts.massDa} Da`);
  if (sequence) {
    lines.push(`Sequence: ${sequence.length} residues, available as a separate FASTA export from GenoPedia`);
    if (record.sequenceMatch) lines.push(`Sequence match: ${record.sequenceMatch.state} - ${record.sequenceMatch.note}`);
  }
  lines.push('Sources:');
  for (const source of record.sources) {
    const version = source.version.state === 'reported' ? source.version.value : 'no version reported by the source';
    lines.push(`- ${source.type}: ${source.name}, ${source.url ?? 'no address'} (${version}), read ${source.retrieved ?? 'at an unknown time'}`);
  }
  const curated = curatedBlock(profile.curated);
  if (curated) {
    lines.push('');
    lines.push('What it does — UniProt, CC BY 4.0, shown as written:');
    if (curated.function) lines.push(curated.function);
    if (curated.locations.length) {
      lines.push('');
      lines.push('Where it sits:');
      for (const line of curated.locations) lines.push(`- ${line}`);
    }
    if (curated.keywords.length) lines.push('', `Keywords: ${curated.keywords.join(', ')}`);
    lines.push(`Attribution: ${curated.attribution}`);
  }
  lines.push('');
  if (pdb) {
    lines.push(`Deposited structure: ${pdb.entry}${pdb.method ? ` (${pdb.method})` : ''}${pdb.resolution ? `, ${pdb.resolution} A` : ''}`);
    lines.push(`  ${pdb.url}`);
  } else {
    lines.push('Deposited structure: none drawn for this record.');
  }
  if (predicted) {
    lines.push(`Predicted structure: ${predicted.entry}, mean pLDDT ${predicted.meanPLDDT ?? 'unknown'} over ${predicted.residues ?? 'unknown'} residues — predicted, not measured.`);
    if (predicted.url) lines.push(`  ${predicted.url}`);
    lines.push(`  ${predicted.licence}`);
  } else {
    lines.push('Predicted structure: unavailable in this record.');
  }
  if (Number.isFinite(entries)) lines.push(`Linked deposited entries: ${entries}`);
  if (rna) {
    lines.push(`Transcript: ${rna.refseq}, ${rna.length} nt, coding ${rna.codingStart}-${rna.codingEnd}, ${rna.exons} exons`);
    if (rna.assembly) lines.push(`  ${rna.assembly}, chromosome ${rna.chromosome}, strand ${rna.strand}`);
    lines.push(`  ${rna.url}`);
    lines.push(`  ${rna.note}`);
  }
  if (props) {
    lines.push('');
    lines.push(`Isoelectric point: ${Math.round(props.pI * 100) / 100} (EMBOSS pKa set)`);
    lines.push(`GRAVY: ${Math.round(props.gravy * 1000) / 1000} (Kyte–Doolittle)`);
  }
  if (variantsBlock) {
    lines.push('');
    lines.push(`Variants — UniProt, CC BY 4.0: ${variantsBlock.total ?? 'unknown number of'} natural variants recorded; ${variantsBlock.shown} listed here.`);
    for (const v of variantsBlock.list) {
      lines.push(`- ${v.change}${v.significance ? `: ${v.significance}` : ''}${v.identifiers.length ? ` [${v.identifiers.join(', ')}]` : ''}`);
    }
    if (variantsBlock.url) lines.push(`  ${variantsBlock.url}`);
  } else if (variantsState === 'none') {
    lines.push('');
    lines.push('Variants: UniProt records no natural variants for this protein.');
  }
  lines.push('');
  lines.push('Caveats');
  for (const item of record.caveats) lines.push(`- ${item}`);
  const text = `${lines.join('\n')}\n`;

  const header = [`>${id}`, facts.name ? `name=${facts.name.replace(/\s+/g, '_')}` : '', facts.organism ? `organism=${facts.organism.replace(/\s+/g, '_')}` : '',
    facts.length ? `length=${facts.length}` : '', `source=${UNIPROT}/${id}/entry`, `retrieved=${retrieved ?? 'unknown'}`].filter(Boolean).join(' ');
  const wrapped = sequence ? sequence.match(/.{1,60}/g).join('\n') : '';
  const fasta = sequence ? `${header}\n; ${caveat || 'Sequence as recorded by UniProt; see the record for its caveats.'}\n${wrapped}\n` : '';

  return {
    json,
    text,
    fasta,
    record,
    filenames: { json: `${id}.genopedia.json`, text: `${id}.genopedia.txt`, fasta: `${id}.fasta` }
  };
}
