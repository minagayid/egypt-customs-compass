/* Browser-local sequence QC and imported alignment results.
 * Workflow adapted from minagayid/genopedia (4963819): no remote job submission,
 * no account duplication, no persistence and no claim of upstream validation.
 * NCBI XML identities are COUNTS; EBI JSON identity is already percent.
 */
export const MAX_BYTES=5_000_000,MAX_RECORDS=50000,MAX_HITS=500;
const nuc=/^[ACGTUNRYKMSWBDHV]+$/i, dna=/^[ACGTNRYKMSWBDHV]+$/i, protein=/^[ACDEFGHIKLMNPQRSTVWYOUXBZJ]+$/i;
const fail=()=>{throw new Error('invalid_input');};
const round=n=>Math.round(n*10)/10;
const boundedText=t=>{if(typeof t!=='string'||!t.trim()||t.length>MAX_BYTES)fail();return t.replace(/\r\n?/g,'\n');};
const cleanLabel=v=>typeof v==='string'&&v.trim()&&v.length<=1024&&!/[\u0000-\u001f\u007f]/.test(v)?v.trim():fail();
const int=(v,min=0,max=10_000_000)=>{if(typeof v==='string'&&!/^\d+$/.test(v))fail();if(typeof v!=='string'&&typeof v!=='number')fail();const n=Number(v);if(!Number.isSafeInteger(n)||n<min||n>max)fail();return n;};
const numeric=(v,min=0,max=Number.MAX_VALUE)=>{if(typeof v==='string'&&!/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(v))fail();if(typeof v!=='string'&&typeof v!=='number')fail();const n=Number(v);if(!Number.isFinite(n)||n<min||n>max)fail();return n;};
function baseCounts(s,counts){for(const x of s){counts.total++;if('ACGTU'.includes(x)){counts.known++;if(x==='G'||x==='C')counts.gc++;}else counts.ambiguous++;}}
function qc(counts){return {...counts,gcPercent:counts.known?round(100*counts.gc/counts.known):null};}
export function fastqQuality(text){
 const lines=boundedText(text).split('\n'); while(lines.length&&lines.at(-1)==='')lines.pop();
 if(lines.length%4||lines.length===0||lines.length/4>MAX_RECORDS)fail();
 const counts={total:0,known:0,gc:0,ambiguous:0};let quality=0,min=Infinity,max=-Infinity,q20=0,q30=0,minLength=Infinity,maxLength=0;
 for(let i=0;i<lines.length;i+=4){
  const [header,raw,plus,scores]=lines.slice(i,i+4), s=raw.toUpperCase();
  if(!header.startsWith('@')||!header.slice(1).trim()||!plus.startsWith('+')||(plus.slice(1).trim()&&plus.slice(1).trim()!==header.slice(1).trim())||!dna.test(s)||s.length!==scores.length||!scores.length||!/^[!-~]+$/.test(scores))fail();
  baseCounts(s,counts);minLength=Math.min(minLength,s.length);maxLength=Math.max(maxLength,s.length);
  for(const ch of scores){const q=ch.charCodeAt(0)-33;quality+=q;min=Math.min(min,q);max=Math.max(max,q);if(q>=20)q20++;if(q>=30)q30++;}
 }
 return {format:'FASTQ',reads:lines.length/4,minLength,maxLength,...qc(counts),encoding:'Phred+33 (selected)',meanPhred:round(quality/counts.total),minPhred:min,maxPhred:max,q20Percent:round(100*q20/counts.total),q30Percent:round(100*q30/counts.total)};
}
export function fastaQuality(text,molecule){
 if(!['DNA','RNA','protein'].includes(molecule))fail();
 const lines=boundedText(text).split('\n');let count=null,recordLength=0,total=0,minLength=Infinity,maxLength=0,records=0;
 const alphabet=molecule==='DNA'?dna:molecule==='RNA'?/^[ACGUNRYKMSWBDHV]+$/i:protein;
 const counts={total:0,known:0,gc:0,ambiguous:0};
 function finish(){if(count===null||recordLength===0)fail();records++;if(records>MAX_RECORDS)fail();minLength=Math.min(minLength,recordLength);maxLength=Math.max(maxLength,recordLength);total+=recordLength;recordLength=0;}
 for(const line of lines){if(!line.trim()||line.startsWith(';'))continue;if(line.startsWith('>')){if(count!==null)finish();if(!line.slice(1).trim())fail();count=1;continue;}if(count===null)fail();const s=line.replace(/\s/g,'').toUpperCase();if(!alphabet.test(s))fail();recordLength+=s.length;if(molecule!=='protein')baseCounts(s,counts);else {counts.total+=s.length;counts.known+=Array.from(s).filter(x=>'ACDEFGHIKLMNPQRSTVWY'.includes(x)).length;counts.ambiguous=counts.total-counts.known;}}
 finish();return {format:'FASTA',molecule,records,minLength,maxLength,totalResidues:total,known:counts.known,ambiguous:counts.ambiguous,gcPercent:molecule==='protein'?null:qc(counts).gcPercent};
}
function normaliseHsp(x,{identityType,queryLength=null}){
 const length=int(x.length,1),queryFrom=int(x.queryFrom,1),queryTo=int(x.queryTo,1),hitFrom=int(x.hitFrom,1),hitTo=int(x.hitTo,1);
 const span=Math.abs(queryTo-queryFrom)+1;
 if(span>length||Math.abs(hitTo-hitFrom)+1>length||(queryLength!==null&&(queryFrom>queryLength||queryTo>queryLength)))fail();
 const identityPercent=identityType==='count'?round(100*int(x.identity,0,length)/length):round(numeric(x.identity,0,100));
 if(typeof x.evalue==='string'&&x.evalue.length>100)fail();
 const n=numeric(x.evalue);
 const evalueText=typeof x.evalue==='string'?x.evalue:x.evalue===0?'0 / underflow':String(x.evalue);
 const evalue=n===0&&(typeof x.evalue==='number'||/[1-9]/.test(String(x.evalue).split(/[eE]/)[0]))?null:n;
 return {accession:cleanLabel(x.accession),title:typeof x.title==='string'?x.title.slice(0,512):'',identityPercent,alignmentLength:length,evalue,evalueText,bitScore:numeric(x.bitScore),queryFrom,queryTo,hitFrom,hitTo,queryCoveragePercent:queryLength?round(100*span/queryLength):null};
}
export function parseBlastTsv(text){
 const rows=[];let query=null,total=0;
 for(const line of boundedText(text).split('\n')){if(!line.trim()||line.startsWith('#'))continue;const fields=line.split('\t');if(fields.length!==12)fail();const [q,s,pident,len,mis,gaps,qstart,qend,sstart,send,evalue,bitscore]=fields;
 cleanLabel(q);if(query!==null&&query!==q)fail();query=q;total++;const al=int(len,1);int(mis,0,al);int(gaps,0,al);
 const row=normaliseHsp({accession:s,identity:pident,length:al,queryFrom:qstart,queryTo:qend,hitFrom:sstart,hitTo:send,evalue,bitScore:bitscore},{identityType:'percent'});
 if(rows.length<MAX_HITS)rows.push(row);
 }
 if(!total)fail();return {format:'BLAST outfmt 6 (12 columns)',source:'Imported file (not verified against provider)',total,shown:rows.length,rows};
}
export function parseEbiJson(text){
 const data=JSON.parse(boundedText(text),(key,value,context)=>key==='hsp_expect'&&typeof value==='number'&&typeof context?.source==='string'?context.source:value);if(!data||!Array.isArray(data.hits))fail();
 const queryLength=int(data.query_len,1),rows=[];let total=0;
 for(const hit of data.hits){if(!Array.isArray(hit.hit_hsps)||!hit.hit_hsps.length)fail();for(const h of hit.hit_hsps){total++;const row=normaliseHsp({accession:hit.hit_acc??hit.hit_id,title:hit.hit_desc,identity:h.hsp_identity,length:h.hsp_align_len,queryFrom:h.hsp_query_from,queryTo:h.hsp_query_to,hitFrom:h.hsp_hit_from,hitTo:h.hsp_hit_to,evalue:h.hsp_expect,bitScore:h.hsp_bit_score},{identityType:'percent',queryLength});if(rows.length<MAX_HITS)rows.push(row);}}
 return {format:'EBI BLAST JSON (percent identity)',source:'Imported file (not verified against provider)',total,shown:rows.length,rows};
}
export function parseNcbiXml(text,parser=globalThis.DOMParser){
 // Remove only the standard NCBI external declaration, never process DTDs/entities.
 let xml=boundedText(text).replace(/<!DOCTYPE\s+BlastOutput\s+PUBLIC\s+"-\/\/NCBI\/\/NCBI BlastOutput\/EN"\s+"https?:\/\/[^"]+"\s*>/,'');
 if(/<!\s*(?:DOCTYPE|ENTITY)|<\?xml-stylesheet/i.test(xml)||typeof parser!=='function')fail();
 const doc=new parser().parseFromString(xml,'application/xml');
 if(doc.querySelector('parsererror')||doc.documentElement?.tagName!=='BlastOutput')fail();
 const nodes=doc.querySelectorAll('Iteration');if(nodes.length!==1)fail();
 const tag=(n,k)=>n.querySelector(k)?.textContent?.trim();
 const queryLength=int(tag(nodes[0],'Iteration_query-len')??tag(doc,'BlastOutput_query-len'),1);
 const rows=[];let total=0;
 for(const hit of nodes[0].querySelectorAll('Hit')){const hsps=hit.querySelectorAll('Hsp');if(!hsps.length)fail();for(const h of hsps){total++;const row=normaliseHsp({accession:tag(hit,'Hit_accession')??tag(hit,'Hit_id'),title:tag(hit,'Hit_def'),identity:tag(h,'Hsp_identity'),length:tag(h,'Hsp_align-len'),queryFrom:tag(h,'Hsp_query-from'),queryTo:tag(h,'Hsp_query-to'),hitFrom:tag(h,'Hsp_hit-from'),hitTo:tag(h,'Hsp_hit-to'),evalue:tag(h,'Hsp_evalue'),bitScore:tag(h,'Hsp_bit-score')},{identityType:'count',queryLength});if(rows.length<MAX_HITS)rows.push(row);}}
 return {format:'NCBI BLAST XML (identity count)',source:'Imported file (not verified against provider)',total,shown:rows.length,rows};
}
export async function readBoundedFile(file){
 if(!file||!Number.isSafeInteger(file.size)||file.size<=0||file.size>MAX_BYTES)fail();
 const bytes=new Uint8Array(await file.arrayBuffer());if(bytes.length>MAX_BYTES||!bytes.length)fail();
 let output=bytes;
 if(bytes[0]===0x1f&&bytes[1]===0x8b){
  if(typeof DecompressionStream!=='function')fail();
  const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();const chunks=[];let total=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>MAX_BYTES)fail();chunks.push(value);}}
  finally{await reader.cancel().catch(()=>{});}
  output=new Uint8Array(total);let at=0;for(const c of chunks){output.set(c,at);at+=c.byteLength;}
 }
 return boundedText(new TextDecoder('utf-8',{fatal:true}).decode(output));
}
export const providerLinks=[
 ['NCBI BLAST','https://blast.ncbi.nlm.nih.gov/Blast.cgi'],
 ['EMBL-EBI BLAST','https://www.ebi.ac.uk/jdispatcher/sss/ncbiblast'],
 ['EMBL-EBI fair use','https://www.ebi.ac.uk/jdispatcher/docs/webservices/']
];
export function referenceLinks(accession){
 if(typeof accession!=='string'||!/^[A-Z0-9]{6,10}$/.test(accession))return [];
 return [
 ['InterPro',`https://www.ebi.ac.uk/interpro/protein/UniProt/${accession}/`],
 ['STRING',`https://string-db.org/network?identifiers=${accession}`],
 ['IntAct',`https://www.ebi.ac.uk/intact/search?query=${accession}`],
 ['Reactome',`https://reactome.org/content/query?q=${accession}`]
 ];
}
