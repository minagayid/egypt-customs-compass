import {parseCifBinary} from 'molstar/lib/mol-io/reader/cif/binary/parser.js';
import {parseCifText} from 'molstar/lib/mol-io/reader/cif/text/parser.js';

const BASE='https://rest.uniprot.org/uniprotkb';
const FILTER='(reviewed:true AND organism_id:9606)';
const REVIEWED='UniProtKB reviewed (Swiss-Prot)';
const UNREVIEWED='UniProtKB unreviewed (TrEMBL)';
const HUMAN='organism_id:9606';
const allowSearch=(u,scope)=>allowed(u)||(scope==='all'&&ACC.test(primary(u))&&u.entryType===UNREVIEWED&&u.organism?.taxonId===9606);
const HORSE='P68082';
const QUICKGO='https://www.ebi.ac.uk/QuickGO/services';
const GO=/^GO:\d{7}$/;
const ACC=/^(?:[OPQ][0-9][A-Z0-9]{3}[0-9]|[A-NR-Z][0-9](?:[A-Z][A-Z0-9]{2}[0-9]){1,2})$/;
const CURSOR=/^[A-Za-z0-9_-]{1,256}$/;
const PDB=/^[0-9][A-Z0-9]{3}$/;
const NM=/^NM_[0-9]{6,9}\.[0-9]+$/;
const NP=/^NP_[0-9]{6,9}\.[0-9]+$/;
const ENST=/^ENST[0-9]+\.[0-9]+$/;
const AA=['ALA','CYS','ASP','GLU','PHE','GLY','HIS','ILE','LYS','LEU','MET','ASN','PRO','GLN','ARG','SER','THR','VAL','TRP','TYR','SEC','PYL'];
const LETTERS='ACDEFGHIKLMNPQRSTVWYOU';
const MAX_POINTS=6000, MAX_CHAINS=24;
const METHODS={'X-ray':/X-RAY DIFFRACTION/i,EM:/ELECTRON MICROSCOPY/i,NMR:/^SOLUTION NMR$|^SOLID-STATE NMR$/i,Neutron:/NEUTRON DIFFRACTION/i,'Electron crystallography':/ELECTRON CRYSTALLOGRAPHY/i,'Fiber diffraction':/FIBER DIFFRACTION/i};
const primary=u=>u?.primaryAccession;
const allowed=u=>ACC.test(primary(u))&&u.entryType===REVIEWED&&(u.organism?.taxonId===9606||(primary(u)===HORSE&&u.organism?.taxonId===9796));
const short=(x,n=400)=>typeof x==='string'?x.slice(0,n):'';
const name=u=>short(u.proteinDescription?.recommendedName?.fullName?.value || u.proteinDescription?.submissionNames?.[0]?.fullName?.value || primary(u));
const genes=u=>(u.genes??[]).map(g=>short(g.geneName?.value,64)).filter(Boolean).slice(0,8);
const summary=u=>({id:primary(u),name:name(u),genes:genes(u),organism:short(u.organism.scientificName),taxon:u.organism.taxonId,reviewed:u.entryType===REVIEWED});
const prop=(r,k)=>r?.properties?.find(p=>p.key===k)?.value;
const state=(status,more={})=>({status,...more});
class Upstream extends Error {constructor(status,wait=0,stage=null){super(status);this.status=status;this.wait=wait;this.stage=stage;}}
function retryAfter(res){const h=res.headers.get('Retry-After');const n=h&&/^\d+$/.test(h)?+h:Math.ceil((Date.parse(h)-Date.now())/1000);return Number.isFinite(n)?Math.max(3,n):60;}
function searchUrl(query,size,fields,cursor=null){const p=new URLSearchParams({query,size:String(size),format:'json'});if(fields)p.set('fields',fields);if(cursor)p.set('cursor',cursor);return `${BASE}/search?${p}`;}
function nextSearchCursor(headers,requestUrl,previous){
  const link=headers.get('Link')?.match(/<([^<>]+)>\s*;\s*rel="?next"?(?=[\s,;]|$)/i)?.[1];
  if(!link)return null;
  try{
    const from=new URL(requestUrl),next=new URL(link),cursor=next.searchParams.get('cursor');
    if(next.origin!==from.origin||next.pathname!==from.pathname||next.username||next.password||next.searchParams.getAll('query').length!==1||next.searchParams.getAll('cursor').length!==1||next.searchParams.get('query')!==from.searchParams.get('query'))return null;
    return CURSOR.test(cursor??'')&&cursor!==previous?cursor:null;
  }catch{return null;}
}
const peak = new Map(); // Per-isolate cooldown; edge deployments also need ingress rate limiting.
let lastNcbi=0;
async function get(url,fetcher,mode='json',max=2_500_000,ncbiGate=null){
  const host=new URL(url).hostname;
  if(mode==='gb'){
    // Never fan out several EFetch calls for one profile. Pace starts in this instance.
    const now=Date.now(), start=Math.max(now,lastNcbi+400);
    if(start-now>1800)throw new Upstream('limited',3);
    lastNcbi=start;
    if(start>now)await new Promise(r=>setTimeout(r,start-now));
  }
  const remaining=Math.ceil(((peak.get(host)||0)-Date.now())/1000);
  if(remaining>0)throw new Upstream('limited',remaining);
  if(mode==='gb'&&ncbiGate)await ncbiGate('admit');
  // Workers rejects redirect:'error' outright, so a redirect is not followed here:
  // 'manual' returns the 3xx and the check below treats it as an unusable answer.
  const res=await fetcher(url,{redirect:'manual',signal:AbortSignal.timeout(8500),headers:{'User-Agent':'GenoPedia/1.0',Accept:mode==='json'?'application/json':'*/*'}});
  if(res.status>=300&&res.status<400)throw new Upstream('unavailable');
  if(res.status===429 || (res.status===503&&res.headers.has('Retry-After'))){const wait=retryAfter(res);peak.set(host,Date.now()+wait*1000);if(mode==='gb'&&ncbiGate)await ncbiGate('cooldown',wait).catch(()=>{});throw new Upstream('limited',wait);}
  if(res.status===404 || res.status===410)throw new Upstream('missing');
  if(!res.ok || !res.body)throw new Upstream('unavailable');
  const size=+(res.headers.get('Content-Length')||0);
  if(size>max){await res.body.cancel();throw new Upstream('tooLarge');}
  const reader=res.body.getReader();let total=0;const chunks=[];
  for(;;){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>max){await reader.cancel();throw new Upstream('tooLarge');}chunks.push(value);}
  const buffer=new Uint8Array(total);let offset=0;
  for(const chunk of chunks){buffer.set(chunk,offset);offset+=chunk.length;}
  const body=mode==='binary'?buffer:new TextDecoder().decode(buffer);
  return {body:mode==='json'?JSON.parse(body):body,headers:res.headers};
}
async function panel(fn,more={}){try{return await fn();}catch(error){return state(error instanceof Upstream?error.status:'unavailable',{...more,...(error.stage?{stage:error.stage}:{}),...(error.wait?{retryAfter:error.wait}:{})});}}
const field=(block,cat,k)=>block.categories[cat]?.getField(k);
const strs=(block,cat,k)=>field(block,cat,k)?.toStringArray()??[];
async function blockFrom(data,binary){
  const reader=(binary?parseCifBinary:parseCifText)(data); const decoded=await reader.run();
  if(decoded.isError||decoded.result.blocks.length!==1)throw new Upstream('unverified');
  return decoded.result.blocks[0];
}
function trace(block,accepted=null,confidence=false){
  const cat=block.categories.atom_site;
  if(!cat||cat.rowCount>100_000)throw new Upstream('tooLarge');
  const f=k=>cat.getField(k);
  const [atom,auth,chain,seq,alt,model,comp,x,y,z,b,group]=['label_atom_id','auth_asym_id','label_asym_id','label_seq_id','label_alt_id','pdbx_PDB_model_num','label_comp_id','Cartn_x','Cartn_y','Cartn_z','B_iso_or_equiv','group_PDB'].map(f);
  if(!atom||!chain||!seq||!comp||!x||!y||!z||(accepted&&!auth)||(confidence&&!b))throw new Upstream('unverified');
  const chains=new Map(); let count=0;
  for(let i=0;i<cat.rowCount;i++){
    if(atom.str(i)!=='CA'||(group&&group.str(i)!=='ATOM')||(model&&model.int(i)!==1)||(alt?.str(i)&&alt.str(i)!=='A'))continue;
    const id=chain.str(i);if(accepted&&!accepted.has(auth.str(i)))continue;
    const j=seq.int(i), pts=[x.float(i),y.float(i),z.float(i)],score=confidence?b.float(i):null;
    if(!id||j<1||!pts.every(Number.isFinite)||(confidence&&(!Number.isFinite(score)||score<0||score>100)))throw new Upstream('unverified');
    if(!chains.has(id))chains.set(id,new Map());
    const target=chains.get(id);if(target.has(j))continue;
    if(++count>MAX_POINTS||chains.size>MAX_CHAINS)throw new Upstream('tooLarge');
    const residue=LETTERS[AA.indexOf(comp.str(i))]||'X';
    target.set(j,{p:[j,...pts.map(n=>+n.toFixed(3)),...(confidence?[+score.toFixed(3)]:[])],residue});
  }
  if(!count)throw new Upstream('unverified');
  return [...chains.values()].map(c=>[...c.values()].sort((a,b)=>a.p[0]-b.p[0]));
}
// Compare the *deposited polymer* with the published UniProt range. Do not
// align constructs ourselves or treat missing mutation annotations as wild type.
export function depositedIdentity(block,accession,canonical,chainIds){
  const langs=(cat,k)=>strs(block,cat,k);
  const author=langs('entity_poly','pdbx_strand_id'),polys=langs('entity_poly','entity_id'),seq=langs('entity_poly','pdbx_seq_one_letter_code_can');
  const ids=langs('entity','id'),desc=langs('entity','pdbx_description'),mut=langs('entity','pdbx_mutation');
  const [strands,accessions,start,end,refStart,refEnd]=['pdbx_strand_id','pdbx_db_accession','seq_align_beg','seq_align_end','db_align_beg','db_align_end'].map(k=>langs('struct_ref_seq',k));
  const byChain=(values,chain)=>typeof values==='string'&&values.split(',').some(c=>c.trim()===chain);
  const chainInfo=[...chainIds].map(chain=>{
    const p=author.findIndex(value=>byChain(value,chain)), entity=ids.indexOf(polys[p]);
    const sequence=seq[p]?.replace(/\s/g,'')??'';
    const mutation=Boolean(mut[entity]&&!/^[-?.]|^(?:no|none)$/i.test(mut[entity]));
    const maps=strands.map((value,i)=>accessions[i]===accession&&byChain(value,chain)?i:-1).filter(i=>i!==-1);
    const j=maps[0],a=+start[j],b=+end[j],x=+refStart[j],y=+refEnd[j];
    const valid=maps.length===1&&/^[A-Z]+$/.test(sequence)&&[a,b,x,y].every(Number.isSafeInteger)&&a>0&&b>=a&&b<=sequence.length&&x>0&&y>=x&&y<=canonical.length;
    let match='matchUnverified';
    if(valid&&b-a===y-x){
      if(sequence.slice(a-1,b)!==canonical.slice(x-1,y)){
        const exactElsewhere=canonical.includes(sequence.slice(a-1,b));
        match=exactElsewhere?'matchUnverified':'sequenceDiffers';
      }
      else match=a===1&&b===sequence.length&&x===1&&y===canonical.length?'fullMatch':'mappedMatch';
    }
    return {chain,construct:short(desc[entity],150),mutation,match,constructLength:sequence.length||null,...(valid?{refStart:x,refEnd:y,refLength:canonical.length}:{} )};
  });
  const title=short(langs('struct','title')[0],240);
  const major=langs('pdbx_audit_revision_history','major_revision').at(-1),minor=langs('pdbx_audit_revision_history','minor_revision').at(-1),date=langs('pdbx_audit_revision_history','revision_date').at(-1);
  const revision=/^\d+$/.test(major??'')&&/^\d+$/.test(minor??'')?`${major}.${minor}`:null;
  return {title,revision,date:/^\d{4}-\d{2}-\d{2}$/.test(date??'')?date:null,entryMutant:/\b(?:mutants?|mutations?)\b/i.test(title),chainInfo};
}
/* What the protein does and where it sits, as UniProt curates it. Shown as
   written, never paraphrased: the comment is the source's own words, and the
   page names UniProt and its licence next to them. Disease association is
   deliberately not read here. */
/* Natural variants as UniProt records them, with UniProt's own wording for the
   significance ("in Li-Fraumeni syndrome", "conflicting interpretations"). A
   large record lists over a thousand, so the count is always stated and the
   panel shows a stated first page rather than pretending the list is short. */
const VARIANT_LIMIT=40;
export function variantsOf(u){
  const source={name:'UniProt',licence:'CC BY 4.0',url:`https://www.uniprot.org/uniprotkb/${encodeURIComponent(u?.primaryAccession??'')}/variant-viewer`};
  if(!u||!Array.isArray(u.features))return {status:'unavailable',total:null,shown:[],limit:VARIANT_LIMIT,source};
  const list=u.features.filter(f=>f?.type==='Natural variant');
  if(!list.length)return {status:'none',total:0,shown:[],limit:VARIANT_LIMIT,source};
  const shown=[];
  for(const f of list){
    if(shown.length>=VARIANT_LIMIT)break;
    const pos=f?.location?.start?.value;
    const from=f?.alternativeSequence?.originalSequence;
    const to=(f?.alternativeSequence?.alternativeSequences??[])[0];
    if(!Number.isSafeInteger(pos)||typeof from!=='string'||typeof to!=='string')continue;
    const ids=(Array.isArray(f.featureCrossReferences)?f.featureCrossReferences:[])
      .filter(x=>x?.database&&x?.id).slice(0,3).map(x=>({db:String(x.database),id:String(x.id)}));
    shown.push({pos,from,to,significance:typeof f.description==='string'?f.description.trim():null,ids,id:f.featureId??null});
  }
  return {status:'ok',total:list.length,shown,limit:VARIANT_LIMIT,source};
}
export function curatedComments(u){
  if(!u||!Array.isArray(u.comments))return {status:'unavailable',function:null,locations:[],keywords:[],
    source:{name:'UniProt',licence:'CC BY 4.0',url:`https://www.uniprot.org/uniprotkb/${encodeURIComponent(u?.primaryAccession??'')}/entry`}};
  const comments=u.comments;
  const text=value=>typeof value==='string'?value.normalize('NFC').trim():'';
  const functionText=comments.filter(c=>c?.commentType==='FUNCTION')
    .flatMap(c=>Array.isArray(c.texts)?c.texts:[]).map(t=>text(t?.value)).filter(Boolean);
  /* The comment text as written, not a merged list of place names: UniProt
     writes isoform-specific locations into separate comments, and merging them
     would lose which isoform sits where. */
  const locations=[];
  for(const c of comments.filter(c=>c?.commentType==='SUBCELLULAR LOCATION')){
    const parts=(Array.isArray(c.subcellularLocations)?c.subcellularLocations:[])
      .map(entry=>{
        const name=text(entry?.location?.value);
        if(!name)return '';
        const topology=text(entry?.topology?.value),orientation=text(entry?.orientation?.value);
        return [name,topology,orientation].filter(Boolean).join(', ');
      }).filter(Boolean);
    if(!parts.length)continue;
    const molecules=(Array.isArray(c.molecules)?c.molecules:[]).map(m=>text(m?.value)).filter(Boolean);
    const label=molecules.length?`${molecules.join(' / ')}: `:'';
    const line=`${label}${parts.join('; ')}`;
    if(!locations.includes(line))locations.push(line);
  }
  const keywords=(Array.isArray(u?.keywords)?u.keywords:[])
    .map(k=>({id:text(k?.id),name:text(k?.name)})).filter(k=>k.name).slice(0,24);
  const joined=functionText.join(' ').replace(/\s+/g,' ').trim();
  const source={name:'UniProt',licence:'CC BY 4.0',url:`https://www.uniprot.org/uniprotkb/${encodeURIComponent(u?.primaryAccession??'')}/entry`};
  /* Three states, never a bare absence: 'ok' (there is curated text), 'none'
     (UniProt holds none for this record) and 'unavailable' (we could not read
     it). A reader and an exported file can tell all three apart. */
  const hasAny=Boolean(joined)||locations.length>0||keywords.length>0;
  return {
    status:hasAny?'ok':'none',
    function:joined?joined.slice(0,4000):null,
    locations:locations.slice(0,6),
    keywords,
    source
  };
}
async function experiment(accession,canonical,refs,fetcher){
  const candidates=refs.filter(r=>r.database==='PDB'&&PDB.test(r.id));
  if(!candidates.length)return state('noCrossRef');
  const first=candidates.find(r=>Object.hasOwn(METHODS,prop(r,'Method'))&&prop(r,'Chains')&&prop(r,'Chains')!=='-');
  if(!first)return state('unsupported',{id:candidates[0].id});
  const id=first.id;
  return panel(async()=>{
    const chainIds=new Set(prop(first,'Chains').split(',').flatMap(spec=>spec.split('=')[0].trim().split('/')).filter(c=>/^[A-Za-z0-9]{1,8}$/.test(c)));
    if(!chainIds.size)return state('unverified',{id});
    const {body}=await get(`https://files.rcsb.org/download/${id}.cif`,fetcher,'cif',6_000_000);
    const block=await blockFrom(body,false),methods=strs(block,'exptl','method');
    if(!strs(block,'entry','id').includes(id)||!methods.some(m=>METHODS[prop(first,'Method')].test(m))||methods.some(m=>/theoretical|predict/i.test(m)))return state('unverified',{id});
    const strandColumn=strs(block,'struct_ref_seq','pdbx_strand_id'), accessionColumn=strs(block,'struct_ref_seq','pdbx_db_accession');
    const matching=new Set(strandColumn.flatMap((strand,i)=>accessionColumn[i]===accession?strand.split(',').map(a=>a.trim()):[]));
    if([...chainIds].some(c=>!matching.has(c)))return state('unverified',{id});
    const chains=trace(block,chainIds).map(c=>c.map(a=>a.p));
    const resolution=field(block,'refine','ls_d_res_high')?.float(0)||field(block,'em_3d_reconstruction','resolution')?.float(0)||null;
    return state('ok',{id,methods:methods.map(m=>short(m,100)).slice(0,5),resolution,chains,...depositedIdentity(block,accession,canonical,chainIds)});
  },{id});
}
const SOURCE_LABEL={PDB:'RCSB PDB',EMDB:'EMDB',AlphaFoldDB:'AlphaFold DB',BMRB:'BMRB',SMR:'SWISS-MODEL'};
/* What the record itself says exists, from its own cross-references. No network
   call: this is a list of links, not a second opinion on the coordinates. */
export function inventory(refs){
  const by={};
  for(const r of refs)if(SOURCE_LABEL[r.database]&&typeof r.id==='string')(by[r.database]??=[]).push(r);
  const pdb=(by.PDB??[]).filter(r=>PDB.test(r.id)).map(r=>{
    const value=k=>{const v=prop(r,k);return v&&v!=='-'?short(v,40):null;};
    return {id:r.id,method:value('Method'),resolution:value('Resolution'),chains:value('Chains')};
  });
  const methods={};
  for(const e of pdb){const k=e.method??'method not stated';methods[k]=(methods[k]??0)+1;}
  const others=Object.entries(by).filter(([k])=>k!=='PDB').map(([k,v])=>({source:SOURCE_LABEL[k],count:v.length}));
  return {pdb:{total:pdb.length,methods,entries:pdb.slice(0,500)},others};
}
async function prediction(u,fetcher){
  const id=primary(u),entry=`AF-${id}-F1`,mirror=`AF_AF${id}F1`;
  return panel(async()=>{
    const {body}=await get(`https://alphafold.ebi.ac.uk/api/prediction/${id}`,fetcher);
    if(!Array.isArray(body))return state('unavailable');
    if(!body.length)return state('missing');
    const p=body.find(r=>r.entryId===entry&&r.isComplex===false);
    if(!p)return state('unsupported');
    if(p.uniprotAccession!==id||p.sequence!==u.sequence.value||!Number.isInteger(p.latestVersion))return state('unverified');
    return panel(async()=>{
      const {body:coords}=await get(`https://models.rcsb.org/${mirror}.bcif`,fetcher,'binary',7_000_000);
      const b=await blockFrom(coords,true);
      const revision=strs(b,'pdbx_audit_revision_history','major_revision').at(-1);
      if(b.header!==mirror||!strs(b,'database_2','database_code').includes(entry)||+revision!==p.latestVersion)return state('unverified',{entry});
      const chains=trace(b,null,true);
      if(chains.length!==1||chains[0].some((r,i)=>r.p[0]!==i+1)||chains[0].map(r=>r.residue).join('')!==p.sequence)return state('unverified',{entry});
      const points=chains[0].map(r=>r.p),mean=points.reduce((s,a)=>s+a[4],0)/points.length;
      return state('ok',{entry,mirror,revision:+revision,mean,points,canonicalMatch:true,coverage:points.length});
    },{entry,mirror,stage:'mirror'});
  });
}
const CODONS={TTT:'F',TTC:'F',TTA:'L',TTG:'L',CTT:'L',CTC:'L',CTA:'L',CTG:'L',ATT:'I',ATC:'I',ATA:'I',ATG:'M',GTT:'V',GTC:'V',GTA:'V',GTG:'V',TCT:'S',TCC:'S',TCA:'S',TCG:'S',CCT:'P',CCC:'P',CCA:'P',CCG:'P',ACT:'T',ACC:'T',ACA:'T',ACG:'T',GCT:'A',GCC:'A',GCA:'A',GCG:'A',TAT:'Y',TAC:'Y',TAA:'*',TAG:'*',CAT:'H',CAC:'H',CAA:'Q',CAG:'Q',AAT:'N',AAC:'N',AAA:'K',AAG:'K',GAT:'D',GAC:'D',GAA:'E',GAG:'E',TGT:'C',TGC:'C',TGA:'*',TGG:'W',CGT:'R',CGC:'R',CGA:'R',CGG:'R',AGT:'S',AGC:'S',AGA:'R',AGG:'R',GGT:'G',GGC:'G',GGA:'G',GGG:'G'};
const translateCds=cds=>{let out='';for(let i=0;i+3<=cds.length;i+=3)out+=CODONS[cds.slice(i,i+3)]??'X';return out;};
export function readGenbank(raw){
  const id=/^VERSION\s+(NM_[\d]+\.[\d]+)/m.exec(raw)?.[1];
  const length=+(/^LOCUS\s+\S+\s+(\d+)\s+bp/m.exec(raw)?.[1]);
  const features=raw.split(/^ {5}(?=\S)/m).filter(x=>/^CDS\s/.test(x));
  if(!id||!Number.isSafeInteger(length)||features.length!==1)return null;
  const feature=features[0];
  const [,a,b]=/^CDS\s+(\d+)\.\.(\d+)\s*\r?\n/.exec(feature)??[];
  const protein=/^\s+\/protein_id="(NP_[\d]+\.[\d]+)"/m.exec(feature)?.[1];
  const translation=/^\s+\/translation="([A-Z\s]+)"/m.exec(feature)?.[1]?.replace(/\s/g,'');
  const start=+a,end=+b;
  if(!protein||!translation||!(start>=1)||!(end<=length)||!(end>=start))return null;
  // The coding sequence itself, from the record's own ORIGIN block. Only the CDS
  // is kept: this is the annotated reading frame, not the whole mRNA.
  const origin=/^ORIGIN\s*\n([\s\S]*?)\/\//m.exec(raw)?.[1]??'';
  const bases=origin.replace(/[^A-Za-z]/g,'').toUpperCase();
  const cds=bases.slice(start-1,end);
  if(cds.length!==end-start+1||!/^[ACGT]+$/.test(cds)||cds.length%3!==0)return null;
  // The letters must translate to the protein the record annotates, or the block
  // is not shown at all.
  if(translateCds(cds).replace(/\*$/,'')!==translation)return null;
  const exons=[];
  for(const m of raw.matchAll(/^ {5}exon\s+([^\n]+)/gm)){
    const spec=m[1].trim().replace(/^complement\(|\)$/g,'');
    const parts=/^join\(([^)]+)\)$/.exec(spec)?.[1]??spec;
    for(const part of parts.split(',')){
      const mm=/^<?(\d+)\.\.>?(\d+)$/.exec(part.trim());
      if(mm)exons.push([+mm[1],+mm[2]]);
    }
  }
  exons.sort((x,y)=>x[0]-y[0]);
  // Overlapping or touching exon intervals are not a map: they are a malformed
  // record, and drawing them would show the same bases twice under two numbers.
  const ordered=exons.every(([x],i)=>i===0||x>exons[i-1][1]);
  const valid=ordered&&exons.length>0&&exons.length<=200&&exons.every(([x,y])=>x>=1&&y>=x&&y<=length);
  return {id,length,start,end,protein,translation,cds,exons:valid?exons:[]};
}
/* The genomic home of the transcript, from Ensembl, keyless. This is the one
   source in the RNA panel that is a join rather than a link: it names the
   assembly and the chromosome the exon coordinates sit on. If Ensembl does not
   answer, the panel keeps the RefSeq exon map and says so; it does not invent a
   coordinate. */
async function genomeOf(enst,fetcher){
  if(!enst)return state('noCrossRef');
  try{
    // Ensembl rejects a versioned id here (400); the version is reported back in the reply.
    const bare=String(enst).replace(/\.\d+$/,'');
    const {body}=await get(`https://rest.ensembl.org/lookup/id/${encodeURIComponent(bare)}?expand=1;content-type=application/json`,fetcher,'json',1_500_000);
    const exons=Array.isArray(body?.Exon)?body.Exon:[];
    if(!body?.assembly_name||!body?.seq_region_name||!exons.length)return state('unavailable',{stage:'ensembl'});
    const starts=exons.map(e=>Number(e.start)).filter(Number.isFinite),ends=exons.map(e=>Number(e.end)).filter(Number.isFinite);
    if(!starts.length||!ends.length)return state('unavailable',{stage:'ensembl'});
    return state('ok',{assembly:String(body.assembly_name),chromosome:String(body.seq_region_name),strand:body.strand===-1?-1:1,
      exons:exons.length,start:Math.min(...starts),end:Math.max(...ends),version:body.version??null});
  }catch(error){return state(error instanceof Upstream?error.status:'unavailable',{stage:'ensembl'});}
}
/* The annotated transcript is fetched once and kept. A map that depends on a
   live NCBI call at page time disappears whenever NCBI throttles, and a
   rate-limit line where a map should be reads as a broken page. The kept copy
   carries the day it was read, and the panel says that day. */
const TRANSCRIPT_DAYS=30;
const transcriptKey=id=>new Request(`https://genopedia.invalid/transcript/${encodeURIComponent(id)}`);
async function keptTranscript(cache,id){
  if(!cache)return null;
  try{
    const hit=await cache.match(transcriptKey(id));
    if(!hit)return null;
    const body=await hit.json();
    return body&&body.status==='ok'&&body.id===id?body:null;
  }catch{return null;}
}
async function keepTranscript(cache,body){
  if(!cache)return;
  try{await cache.put(transcriptKey(body.id),new Response(JSON.stringify(body),{headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':`public, max-age=${TRANSCRIPT_DAYS*86400}`}}));}catch{}
}
async function transcript(u,refs,fetcher,ncbiGate,ncbiEmail,cache){
  const r=refs.filter(x=>x.database==='RefSeq'&&NP.test(x.id)&&NM.test(prop(x,'NucleotideSequenceId')));
  const m=u.organism.taxonId===9606?refs.filter(x=>x.database==='MANE-Select'&&NM.test(prop(x,'RefSeqNucleotideId'))&&NP.test(prop(x,'RefSeqProteinId'))&&ENST.test(x.id)):[];
  if(!r.length&&!m.length)return state('noCrossRef',{nonHuman:u.organism.taxonId!==9606});
  const mane=m[0],id=mane?prop(mane,'RefSeqNucleotideId'):prop(r[0],'NucleotideSequenceId');
  const ref=r.find(x=>prop(x,'NucleotideSequenceId')===id);
  const attrs={id,nonHuman:u.organism.taxonId!==9606,total:new Set([...r.map(x=>prop(x,'NucleotideSequenceId')),...m.map(x=>prop(x,'RefSeqNucleotideId'))]).size};
  if(m.length>1||!ref||(mane&&prop(mane,'RefSeqProteinId')!==ref.id))return state('unverified',attrs);
  /* Served from the kept copy when there is one, and only when it was checked
     against this same canonical sequence. No NCBI call is made at page time. */
  const kept=await keptTranscript(cache,id);
  if(kept&&kept.translation===u.sequence.value){const {translation,...rest}=kept;return {...rest,stored:true};}
  return panel(async()=>{
    const p=new URLSearchParams({db:'nuccore',id,rettype:'gb',retmode:'text',tool:'GenoPedia'});
    if(ncbiEmail)p.set('email',ncbiEmail);
    const {body}=await get(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?${p}`,fetcher,'gb',2_500_000,ncbiGate);
    if(!/^LOCUS\s/m.test(body))return state('unavailable',{...attrs,stage:'efetch'});
    const record=readGenbank(body);
    if(!record||record.id!==id||record.protein!==ref.id||record.translation!==u.sequence.value)return state('unverified',{...attrs,refProtein:ref.id});
    const isoforms=[...new Set([...r.map(x=>prop(x,'NucleotideSequenceId')),...m.map(x=>prop(x,'RefSeqNucleotideId'))])]
      .map(nid=>({id:nid,protein:r.find(x=>prop(x,'NucleotideSequenceId')===nid)?.id??null,mane:nid===id&&Boolean(mane)}))
      .sort((x,y)=>x.id.localeCompare(y.id));
    const genome=await genomeOf(mane?.id??null,fetcher);
    const payload={...attrs,genome,refProtein:ref.id,length:record.length,start:record.start,end:record.end,ensembl:mane?.id??null,
      exons:record.exons.map(([x,y],i)=>({number:i+1,start:x,end:y,length:y-x+1})),
      cds:record.cds.length<=20000?record.cds:null,isoforms,retrievedAt:new Date().toISOString().slice(0,10)};
    await keepTranscript(cache,{status:'ok',...payload,translation:record.translation});
    return state('ok',payload);
  },{...attrs,stage:'efetch'});
}
const PLACE=/^[\p{L}\p{M}][\p{L}\p{M} .,'’()\/-]{1,59}$/u;
export function cleanPlace(v){const s=typeof v==='string'?v.normalize('NFKC').trim().replace(/\s+/g,' '):'';return PLACE.test(s)?s:null;}
export function cleanQuery(v){
  const q=typeof v==='string'?v.normalize('NFKC').trim().replace(/\s+/g,' '):'';
  return q.length<=100&&/^[\p{L}\p{M}\p{N} ().+_,'’\-]+$/u.test(q)?q:null;
}
/* A refusal is a fact about one attempt, not about the world, and a stored one
   outlives the deploy that changed it: on 24 December a cached "out of scope"
   for fifteen minutes kept answering after the fix that made the same query
   work, so the fix looked broken for a quarter of an hour and a reader with a
   trailing full stop got eleven rows while the bare query still refused. Only an
   answer with something in it is cached now; every other status is served
   no-store and asked again on the next request. */
function out(data,code=200,ttl=0,wait=0){
  const refusal=!!data&&typeof data.status==='string'&&data.status!=='ok';
  const store=ttl&&!refusal;
  return new Response(JSON.stringify(data),{status:code,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':store?`public, max-age=${ttl}`:'no-store','X-Content-Type-Options':'nosniff',...(wait?{'Retry-After':String(wait)}:{})}});
}
export function createNcbiGate(binding,service){
  return async (action,wait)=>{
    if(!service&&!binding)throw new Upstream('unavailable',0,'gateUnbound');
    let reply;
    try{
      // Use the private Worker front when bound. Do not fail open or retry via
      // the old binding after an error; the gate could already have admitted this call.
      const target=service??(binding.getByName?binding.getByName('efetch-v1'):binding.get(binding.idFromName('efetch-v1')));
      reply=await target.fetch(`https://gate.internal/${action}`,{method:'POST',headers:wait?{'Retry-After':String(Math.max(3,Math.min(86400,wait)))}:{}});
    }catch{throw new Upstream('unavailable',0,'gate');}
    if(reply.status===429)throw new Upstream('limited',retryAfter(reply),'gate');
    if(reply.status!==204)throw new Upstream('unavailable',0,'gate');
  };
}
/* Property search. The phrase is mapped to a Gene Ontology term with QuickGO,
   then UniProt's own annotations supply the entries, each with the term and the
   evidence code that matched. The name search is a different question and stays
   separate: "regeneration" as a name returns proteins with that word in them. */
async function quickgo(path,fetcher){
  const {body}=await get(`${QUICKGO}${path}`,fetcher);
  return body;
}
const STOP_WORDS=new Set(['a','an','the','of','in','on','for','to','and','or','with','by','at','from','via','into','during']);
const words=value=>String(value).toLowerCase().replace(/[^a-z0-9 ]+/g,' ').trim().split(/\s+/).filter(word=>word&&!STOP_WORDS.has(word));
/* Does the phrase read as part of this term's name? Every meaningful word of the
   phrase has to appear in the name, as a word or as the start of one, and a
   phrase that shares nothing is rejected rather than answered with a guess. */
export function plausibleTerm(name,phrase){
  const phraseWords=words(phrase),nameWords=words(name);
  if(!phraseWords.length||!nameWords.length)return false;
  const hit=word=>nameWords.some(candidate=>candidate===word||(word.length>=4&&candidate.startsWith(word.slice(0,5)))||(candidate.length>=4&&word.startsWith(candidate.slice(0,5))));
  return phraseWords.every(hit);
}
export async function resolveProperty(phrase,fetcher){
  const body=await quickgo(`/ontology/go/search?${new URLSearchParams({query:phrase,limit:'10'})}`,fetcher);
  const terms=Array.isArray(body?.results)?body.results.filter(t=>GO.test(t.id??'')):[];
  if(!terms.length)return null;
  const lower=phrase.toLowerCase();
  const chosen=terms.find(t=>t.name?.toLowerCase()===lower)??terms.find(t=>t.name?.toLowerCase().startsWith(lower))??terms[0];
  const alternatives=terms.filter(t=>t.id!==chosen.id).slice(0,4).map(t=>({id:t.id,name:short(t.name,140)}));
  // The search always returns its best guesses, so a nonsense phrase would land
  // on a real term and the page would present entries as if they answered it.
  // A term is only used when the phrase actually reads as part of its name.
  if(!plausibleTerm(chosen.name,phrase))return {rejected:true,alternatives:[{id:chosen.id,name:short(chosen.name,140)},...alternatives].slice(0,5)};
  const tree=await quickgo(`/ontology/go/terms/${chosen.id}/descendants?relations=is_a,part_of`,fetcher);
  const descendants=(tree?.results?.[0]?.descendants??[]).map(d=>typeof d==='string'?d:d?.id).filter(id=>GO.test(id??''));
  return {id:chosen.id,name:short(chosen.name,140),aspect:chosen.aspect??null,descendants,
    alternatives};
}
const goRefs=(u,closure)=>((u.uniProtKBCrossReferences??[])
  .filter(r=>r.database==='GO'&&GO.test(r.id??''))
  .map(r=>({id:r.id,term:short((prop(r,'GoTerm')??'').replace(/^[PFC]:/,''),140),evidence:short(prop(r,'GoEvidenceType')??'',40)}))
  .filter(a=>closure.has(a.id))).slice(0,3);
const FILTER_KEYS=['property','lengthMin','lengthMax','massMin','massMax','location','cursor'];
/* The cache key is the query, so it has to be rebuilt from a copy of the
   parameters: clearing url.search empties the same URLSearchParams the request
   was read from, which once made every filter share one cache entry. */
export function filterQuery(action,kept,input){
  const out=new URLSearchParams();
  if(action==='property'){
    const values=new Map(kept);
    // The caller validates the input, numbers and cursor first. Build keys from
    // those same semantics in fixed order; preserve opaque cursor verbatim.
    for(const k of FILTER_KEYS){
      if(!values.has(k))continue;
      const v=values.get(k);
      out.set(k,k==='property'?(input??cleanQuery(v)):k==='location'?cleanPlace(v):k==='cursor'?v:String(Number(v)));
    }
    out.set('_v','5'); // Old keys conflated every page of a filtered result.
  }else out.set(action,action==='q'?input.toLowerCase():input);
  return out;
}
export function createHandler({fetcher=fetch,cache=null,waitUntil=null}={}){
  const inflight=new Map();
  return async function handle(request,{ncbiGate=null,ncbiEmail=null}={}){
    if(request.method!=='GET')return new Response(null,{status:405,headers:{Allow:'GET'}});
    const url=new URL(request.url);const raw=url.searchParams;
    const filterParam=['property','lengthMin','lengthMax','massMin','massMax','location'].some(k=>raw.has(k));
    const action=raw.has('id')?'id':raw.has('q')?'q':filterParam?'property':raw.has('coverage')?'coverage':null;
    const cursor=raw.get('cursor'), explicitScope=raw.get('scope'), scope=explicitScope??'reviewed';
    const validKeys=action==='q'?['q','cursor','scope']
      :action==='property'?['property','lengthMin','lengthMax','massMin','massMax','location','cursor']:[action];
    if(!action||[...raw.keys()].some(k=>!validKeys.includes(k)||raw.getAll(k).length!==1)||(cursor!==null&&!CURSOR.test(cursor))||!['reviewed','all'].includes(scope))return out(state('invalid'),400);
    // The viewer sends a Latin alias for known terms. A caller that submits raw
    // Arabic must not turn an unmapped query into UniProt's empty result.
    if(action==='q'&&/\p{Script_Extensions=Arabic}/u.test(raw.get('q').normalize('NFKC')))return out(state('unmappedArabic',{hint:'englishNameGeneOrAccession'}),422);
    const input=action==='coverage'?'1':action==='id'?raw.get('id')?.toUpperCase()
      :action==='property'?(raw.has('property')?cleanQuery(raw.get('property')):null):cleanQuery(raw.get('q'));
    if(action==='property'){if(raw.has('property')&&!input)return out(state('invalid'),400);}
    else if(!input||(action==='id'&&!ACC.test(input)))return out(state('invalid'),400);
    // Only these fields can be filtered; pI and expression level are not indexed
    // by the source, so the page says so rather than inventing a range.
    const bound=k=>{const v=raw.get(k);if(v===null)return null;return /^\d{1,7}$/.test(v)?Number(v):undefined;};
    const bounds=action==='property'?{lengthMin:bound('lengthMin'),lengthMax:bound('lengthMax'),massMin:bound('massMin'),massMax:bound('massMax')}:{};
    if(Object.values(bounds).includes(undefined))return out(state('invalid'),400);
    const place=action==='property'&&raw.has('location')?cleanPlace(raw.get('location')):null;
    if(action==='property'&&raw.has('location')&&!place)return out(state('invalid'),400);
    if(action==='property'&&((bounds.lengthMin!==null&&bounds.lengthMax!==null&&bounds.lengthMin>bounds.lengthMax)||(bounds.massMin!==null&&bounds.massMax!==null&&bounds.massMin>bounds.massMax)))return out(state('invalid'),400);
    if(action==='property'&&!input&&!place&&Object.values(bounds).every(v=>v===null))return out(state('invalid'),400);
    // Clearing the search clears raw too, because raw is this same URL's params.
    // Copy them first, or every filtered query caches under the bare endpoint and
    // one phrase answers all of them.
    const kept=[...raw];
    url.search='';
    for(const [k,v] of filterQuery(action,kept,input))url.searchParams.set(k,v);
    if(action==='q'){url.searchParams.set('_v','3');if(scope==='all')url.searchParams.set('scope','all');if(cursor)url.searchParams.set('cursor',cursor);}
    // _v is the profile cache key. Bump it whenever a field is added: a body
    // cached before the field existed otherwise comes back 200 with the field
    // simply absent, which reads as "the source has nothing" when it means
    // "this cache entry predates the feature".
    if(action==='id')url.searchParams.set('_v','4');
    const key=new Request(url);
    if(cache){try{const hit=await cache.match(key);
      /* A body cached before a field existed must not be served as if it were
         current: that is how a profile came back 200 with no curated key at all,
         and how a record cached before the variants section showed none. Every
         field the page draws is checked here, and the key below is bumped
         whenever one is added. */
      if(hit){const probe=action==='id'?await hit.clone().json().catch(()=>null):null;
        const current=probe&&probe.curated&&probe.curated.status&&probe.variants&&probe.rna
          &&(probe.rna.status!=='ok'||Boolean(probe.rna.retrievedAt));
        if(action!=='id'||current)return hit;}}catch{}}
    const cacheKey=url.href;
    if(inflight.has(cacheKey))return (await inflight.get(cacheKey)).clone();
    if(inflight.size>=10)return out(state('limited'),429,0,5);
    const work=(async()=>{try{
      if(action==='coverage'){
        const {headers}=await get(searchUrl(FILTER,0),fetcher);
        const rawTotal=headers.get('X-Total-Results');
        if(rawTotal===null||!/^\d+$/.test(rawTotal))throw new Upstream('unavailable');
        return out(state('ok',{human:Number(rawTotal),examples:1}),200,86400);
      }
      if(action==='property'){
        const resolved=input?await resolveProperty(input,fetcher):null;
        if(input&&resolved?.rejected)return out({status:'noTerm',alternatives:resolved.alternatives},200,600);
        if(input&&!resolved)return out(state('noTerm'),200,3600);
        const term=resolved;
        const closure=term?new Set([term.id,...term.descendants]):null;
        const parts=[];
        if(term)parts.push(`(go:${term.id.replace('GO:','')})`);
        if(bounds.lengthMin!==null||bounds.lengthMax!==null)parts.push(`length:[${bounds.lengthMin??0} TO ${bounds.lengthMax??'*'}]`);
        if(bounds.massMin!==null||bounds.massMax!==null)parts.push(`mass:[${bounds.massMin??0} TO ${bounds.massMax??'*'}]`);
        if(place)parts.push(`cc_subcellular_location:"${place}"`);
        const search=searchUrl(`${FILTER} AND ${parts.join(' AND ')}`,12,'accession,protein_name,gene_names,organism_name,go',cursor);
        const {body,headers}=await get(search,fetcher);
        if(!Array.isArray(body?.results))throw new Upstream('unavailable');
        const candidates=body.results.filter(allowed).map(u=>({...summary(u),annotations:closure?goRefs(u,closure):[]}));
        const rawTotal=headers.get('X-Total-Results');
        const total=/^\d+$/.test(rawTotal??'')?Number(rawTotal):null;
        const nextCursor=nextSearchCursor(headers,search,cursor);
        const {descendants,...publicTerm}=term??{};
        const criteria={...(term?{term:publicTerm}:{}),...bounds,...(place?{location:place}:{})};
        return out({status:candidates.length||nextCursor||cursor?'ok':term?'noAnnotation':'none',term:term?publicTerm:null,descendantCount:descendants?.length??0,criteria,candidates,total,nextCursor},200,candidates.length||nextCursor?1800:0);
      }
      if(action==='q'){
        const upper=input.toUpperCase(),horse=[HORSE,'HORSE MYOGLOBIN','EQUINE MYOGLOBIN','MYG_HORSE'].includes(upper);
        /* "human hemoglobin" is what a person types. The organism is a separate UniProt
           field, so the phrase alone matches nothing and the page refused a protein it
           holds. Read a leading or trailing standalone "human" as the scope the page
           already states, and search the rest as well as the phrase as typed. */
        const bare=(input.match(/^human\s+(.+)$/i)||input.match(/^(.+?)\s+human$/i)||[])[1];
        const terms=bare&&bare.trim()?[input,bare.trim()]:[input];
        const clause=terms.map(t=>{const u=t.toUpperCase();return ACC.test(u)?`accession:${u} OR sec_acc:${u}`:`gene_exact:"${t}" OR protein_name:"${t}" OR id:"${t}"`;}).join(' OR ');
        const search=searchUrl(`${scope==='all'?HUMAN:FILTER} AND (${clause})`,12,'accession,protein_name,gene_names,organism_name',cursor);
        const {body,headers}=await get(search,fetcher);
        if(!Array.isArray(body?.results))throw new Upstream('unavailable');
        const candidates=body.results.filter(u=>allowSearch(u,scope)).map(summary);
        if(horse&&!cursor){const {body:u}=await get(`${BASE}/${HORSE}.json`,fetcher);if(allowed(u)&&primary(u)===HORSE)candidates.push(summary(u));}
        const rawTotal=headers.get('X-Total-Results');
        const total=/^\d+$/.test(rawTotal??'')?Math.max(candidates.length,Number(rawTotal)+(horse?1:0)):null;
        const nextCursor=nextSearchCursor(headers,search,cursor);
        let unreviewedStatus=null;
        if(scope==='reviewed'&&!cursor&&candidates.length===0&&!nextCursor){
          try{
            const countUrl=searchUrl(`(reviewed:false AND ${HUMAN}) AND (${clause})`,0);
            const {headers:count}=await get(countUrl,fetcher);
            const n=count.get('X-Total-Results');
            unreviewedStatus=/^\d+$/.test(n??'')?(Number(n)>0?'hasMatches':'noMatches'):'unavailable';
          }catch{unreviewedStatus='unavailable';}
        }
        return out({status:candidates.length||cursor||nextCursor?'ok':'outOfScope',candidates,total,nextCursor,unreviewedStatus},200,unreviewedStatus==='unavailable'?0:900);
      }
      // The scope check precedes downloading the full record or calling other databases.
      if(input!==HORSE){const {body}=await get(searchUrl(`${FILTER} AND accession:${input}`,1,'accession,organism_name'),fetcher);if(!body?.results?.some(r=>primary(r)===input&&allowed(r)))return out(state('outOfScope'),404);}
      let {body:u}=await get(`${BASE}/${input}.json`,fetcher);
      /* One retry before the curated text is reported as unavailable: a
         transient answer must not cost the record its function text, and the
         reader must never see a record that quietly lost it. */
      if(!u||!Array.isArray(u.comments)){
        try{const again=await get(`${BASE}/${input}.json`,fetcher);if(again?.body&&Array.isArray(again.body.comments))u=again.body;}catch{}
      }
      if(!allowed(u)||primary(u)!==input)return out(state('outOfScope'),404);
      const seq=u.sequence;
      if(!seq||!Number.isSafeInteger(seq.length)||typeof seq.value!=='string'||seq.length!==seq.value.length||!Number.isFinite(seq.molWeight))throw new Upstream('unverified');
      const refs=Array.isArray(u.uniProtKBCrossReferences)?u.uniProtKBCrossReferences:[];
      const [experimental,predicted,rna]=await Promise.all([experiment(input,seq.value,refs,fetcher),prediction(u,fetcher),transcript(u,refs,fetcher,ncbiGate,ncbiEmail,cache)]);
      const curated=curatedComments(u),variants=variantsOf(u);
      const partial=[experimental,predicted,rna].some(x=>['unavailable','limited'].includes(x.status)||(x.status==='missing'&&x.stage==='mirror'))||curated.status==='unavailable'||variants.status==='unavailable';
      const geneId=(u.uniProtKBCrossReferences??[]).find(r=>r.database==='GeneID'&&/^\d{1,9}$/.test(r.id??''))?.id??null;
      return out(state('ok',{...summary(u),geneId,length:seq.length,mass:seq.molWeight,sequence:seq.length<=20000?seq.value:null,
        curated,variants,experimental,predicted,rna,structures:inventory(refs)}),200,partial?0:21600);
    }catch(error){const status=error instanceof Upstream?error.status:'unavailable';return out(state(status),status==='limited'?429:status==='missing'?404:502,0,error.wait);}})();
    inflight.set(cacheKey,work);
    try{const res=await work;if(cache&&res.ok&&res.headers.get('Cache-Control')!=='no-store'){const p=cache.put(key,res.clone()).catch(()=>{});if(waitUntil)waitUntil(p);else await p;}return res.clone();}finally{inflight.delete(cacheKey);}
  };
}
