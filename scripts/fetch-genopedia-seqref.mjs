#!/usr/bin/env node
/* Build the GenoPedia sequence-analysis reference set.

   The panel compares a pasted sequence against reviewed human proteins with an
   exact substring search, in the browser. That needs the sequences themselves,
   so this script writes one gzip file plus a small provenance file. It is a
   build-time step, run once per UniProt release, not a runtime fetch from the
   page to UniProt.

   Usage: node scripts/fetch-genopedia-seqref.mjs [--check]
   --check only verifies the committed files match the current UniProt release.
*/
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync} from 'node:fs';

const QUERY='reviewed:true AND organism_id:9606';
const SOURCE=`https://rest.uniprot.org/uniprotkb/stream?query=${encodeURIComponent(QUERY)}&format=fasta`;
const OUT='atlas-genopedia/seqref.tsv.gz', META='atlas-genopedia/seqref.json';
const check=process.argv.includes('--check');

const response=await fetch(SOURCE,{headers:{'User-Agent':'GenoPedia build (atlasworkbench.pages.dev)'}});
if(!response.ok)throw new Error(`UniProt returned ${response.status}`);
const release=response.headers.get('x-uniprot-release');
const releaseDate=response.headers.get('x-uniprot-release-date');
const fasta=await response.text();

const records=[];
let accession=null,buffer=[];
const flush=()=>{
  if(!accession)return;
  const sequence=buffer.join('');
  if(!/^[A-Z]+$/.test(sequence))throw new Error(`unexpected residues in ${accession}`);
  records.push([accession,sequence]);
};
for(const line of fasta.split('\n')){
  if(line.startsWith('>')){flush();buffer=[];const parts=line.slice(1).split('|');accession=parts.length>1?parts[1]:parts[0].split(/\s/)[0];}
  else if(line.trim())buffer.push(line.trim());
}
flush();
records.sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0);
const tsv=records.map(([id,sequence])=>`${id}\t${sequence}`).join('\n')+'\n';
const gz=gzipSync(Buffer.from(tsv,'utf8'),{level:9});
const meta={release,date:releaseDate,entries:records.length,
  residues:records.reduce((sum,[,sequence])=>sum+sequence.length,0),
  source:SOURCE,retrieved:new Date().toISOString().slice(0,10),
  sha256:createHash('sha256').update(gz).digest('hex'),
  note:'Accession and sequence only, one record per line, tab separated, gzip. Reviewed human UniProtKB entries (Swiss-Prot).'};

if(check){
  const current=JSON.parse(readFileSync(META,'utf8'));
  const same=current.release===release&&current.entries===records.length;
  console.log(same?`up to date: release ${release}, ${records.length} entries`
    :`stale: committed ${current.release}/${current.entries}, UniProt now ${release}/${records.length}`);
  process.exit(same?0:1);
}
writeFileSync(OUT,gz);
writeFileSync(META,JSON.stringify(meta,null,1)+'\n');
console.log(`wrote ${OUT} (${records.length} entries, ${(gz.length/1048576).toFixed(1)} MB, release ${release})`);
