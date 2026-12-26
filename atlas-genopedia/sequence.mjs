/* Sequence analysis that runs entirely in this browser.

   The pasted text never leaves the page. Everything below is computed from the
   letters themselves, and the reference set is a static file fetched on first
   use. The limits are the point: matching is an identical-substring search, not
   an alignment, and a miss says something about this snapshot only. */

const CODE={TTT:'F',TTC:'F',TTA:'L',TTG:'L',CTT:'L',CTC:'L',CTA:'L',CTG:'L',ATT:'I',ATC:'I',ATA:'I',ATG:'M',GTT:'V',GTC:'V',GTA:'V',GTG:'V',TCT:'S',TCC:'S',TCA:'S',TCG:'S',CCT:'P',CCC:'P',CCA:'P',CCG:'P',ACT:'T',ACC:'T',ACA:'T',ACG:'T',GCT:'A',GCC:'A',GCA:'A',GCG:'A',TAT:'Y',TAC:'Y',TAA:'*',TAG:'*',CAT:'H',CAC:'H',CAA:'Q',CAG:'Q',AAT:'N',AAC:'N',AAA:'K',AAG:'K',GAT:'D',GAC:'D',GAA:'E',GAG:'E',TGT:'C',TGC:'C',TGA:'*',TGG:'W',CGT:'R',CGC:'R',CGA:'R',CGG:'R',AGT:'S',AGC:'S',AGA:'R',AGG:'R',GGT:'G',GGC:'G',GGA:'G',GGG:'G'};

// Average residue masses in Da, free amino acids.
const MASS={A:71.0788,R:156.1875,N:114.1038,D:115.0886,C:103.1388,E:129.1155,Q:128.1307,G:57.0519,H:137.1411,I:113.1594,L:113.1594,K:128.1741,M:131.1926,F:147.1766,P:97.1167,S:87.0782,T:101.1051,W:186.2132,Y:163.1760,V:99.1326};
const WATER=18.01524;

// Kyte-Doolittle hydropathy.
const KD={A:1.8,R:-4.5,N:-3.5,D:-3.5,C:2.5,Q:-3.5,E:-3.5,G:-0.4,H:-3.2,I:4.5,L:3.8,K:-3.9,M:1.9,F:2.8,P:-1.6,S:-0.8,T:-0.7,W:-0.9,Y:-1.3,V:4.2};

// EMBOSS pKa set, used for the isoelectric point below.
const PKA={nTerm:8.6,cTerm:3.6,C:8.5,D:3.9,E:4.1,H:6.5,K:10.8,R:12.5,Y:10.1};

const PROTEIN=/^[ACDEFGHIKLMNPQRSTVWYXBZUOJ]+$/;
/* Letters that are valid IUPAC nucleotide codes and also valid amino acids describe
   two different molecules. Ambiguous letters are a reason to ask for the
   intended alphabet, not a reason to pick either molecule. */
const IUPAC_NUCLEOTIDE=/^[ACGTURYSWKMBDHVN]+$/, DEGENERATE_NUCLEOTIDE=/[RYSWKMBDHVN]/g;

/* Preserve a single record's ASCII letters and count unsupported characters.
   The analysis caller refuses nonzero dropped counts instead of analysing a
   repaired string. Use the file picker to select a record from multi-FASTA. */
export function cleanSequence(raw){
  const original=String(raw??'');
  if(original.length>5_000_000)return {sequence:'',dropped:0,tooLarge:true};
  const lines=original.split(/\r?\n/);
  const headers=lines.map((line,i)=>line.startsWith('>')?i:-1).filter(i=>i>=0);
  if(headers.length>1||(headers.length===1&&lines.slice(0,headers[0]).some(l=>l.trim()&&!l.startsWith(';')))){
    return {sequence:'',dropped:0,multiple:true};
  }
  if(headers.length===1&&!lines[headers[0]].slice(1).trim())return {sequence:'',dropped:1};
  const text=lines.filter(line=>!line.startsWith('>')&&!(headers.length&&line.startsWith(';'))).join('').replace(/\s+/g,'');
  let kept='',dropped=0;
  for(const ch of text){if(/[A-Za-z]/.test(ch))kept+=ch.toUpperCase();else dropped++;}
  if(kept.length>200_000)return {sequence:'',dropped,tooLarge:true};
  return {sequence:kept,dropped};
}

/* Decide what the letters are, and say when the answer is an assumption. */
/* Words, not a sequence: it has spaces, its tokens are not the even blocks a
   pasted sequence arrives in, and it is short enough that a spaced sequence
   would have been longer. "MKV" has no spaces, so a short peptide still works. */
export function looksLikeText(raw){
  const text=String(raw??'').trim();
  if(!/\s/.test(text))return false;
  const letters=text.replace(/[^A-Za-z]/g,'');
  if(letters.length>=60)return false;
  const tokens=text.split(/\s+/).map(t=>t.replace(/[^A-Za-z]/g,'')).filter(Boolean);
  if(tokens.length<2)return false;
  return !tokens.every(t=>t.length===tokens[0].length);
}

/* Canonical nucleotide strings that are too short remain a separate refusal.
   Mixed or unresolved alphabets must be identified before any analysis. */
export const SHORT_NUCLEOTIDE=20;
/* What each reading accepts. A degenerate code is a legitimate nucleotide letter
   in either one, so a reader who says DNA for a primer is not corrected; a T in an
   RNA reading, or an E in a protein reading, is named instead of quietly dropped. */
const READ_ALPHABET={protein:'ACDEFGHIKLMNPQRSTVWYXBZUOJ',dna:'ACGTRYSWKMBDHVN',rna:'ACGURYSWKMBDHVN'};

/* The one entry point the page uses, for both ways a sequence arrives: the
   textarea and a file. Same letters, same reading, same answer. */
export function readKind(sequence,readAs){return detectKind(sequence,readAs&&readAs!=='auto'?readAs:null);}

export function detectKind(sequence,readAs){
  if(!sequence)return {kind:'empty'};
  /* The guess is a fallback, not the verdict. When the reader has said what the
     letters are, that outranks the guess - and the letters still have to fit the
     reading asked for, because computing a residue mass from an alphabet the
     sequence is not written in is the confident wrong answer this page exists to
     avoid. */
  if(readAs==='protein'||readAs==='dna'||readAs==='rna'){
    const allowed=READ_ALPHABET[readAs],fits=new Set(allowed);
    const wrong=[...new Set(sequence.split(''))].filter(letter=>!fits.has(letter)).sort();
    if(wrong.length)return {kind:'wrongAlphabet',readAs,codes:wrong.join(' ')};
    if(readAs!=='protein'&&sequence.length<SHORT_NUCLEOTIDE)return {kind:'short',alphabet:'nucleotide',length:sequence.length,minimum:SHORT_NUCLEOTIDE};
    if(readAs!=='protein'){
      const codes=[...new Set(sequence.match(DEGENERATE_NUCLEOTIDE)||[])].sort();
      if(codes.length)return {kind:'ambiguousBases',readAs,length:sequence.length,codes};
    }
    return {kind:readAs,length:sequence.length,assumed:false,chosen:true};
  }
  if(IUPAC_NUCLEOTIDE.test(sequence)){
    const t=sequence.includes('T'),u=sequence.includes('U');
    if(t&&u)return {kind:'mixedAlphabet',length:sequence.length};
    const codes=[...new Set(sequence.match(DEGENERATE_NUCLEOTIDE)||[])].sort();
    // IUPAC symbols can be peptide letters too. No T or U also leaves the
    // nucleotide molecule type unresolved. Do not infer a protein from length.
    if(codes.length||(!t&&!u))return {kind:'ambiguousNucleotide',length:sequence.length,codes};
    if(sequence.length<SHORT_NUCLEOTIDE)return {kind:'short',alphabet:'nucleotide',length:sequence.length,minimum:SHORT_NUCLEOTIDE};
    return {kind:u?'rna':'dna',assumed:true};
  }
  if(PROTEIN.test(sequence))return {kind:'protein'};
  return {kind:'invalid'};
}

const complement=nt=>nt.replace(/[ACGTU]/g,c=>c==='A'?'T':c==='C'?'G':c==='G'?'C':c==='T'||c==='U'?'A':'N');
export const reverseComplement=nt=>complement(nt).split('').reverse().join('');

export function translate(nt){
  const rna=nt.replace(/U/g,'T');
  let out='';
  for(let i=0;i+3<=rna.length;i+=3)out+=CODE[rna.slice(i,i+3)]??'X';
  return out;
}

/* Open reading frames in all six frames, longest first. A frame is cut at stop
   codons, so a pasted fragment that begins mid-codon still yields something. */
export function readingFrames(nt,{minAA=10}={}){
  const seq=nt.replace(/U/g,'T'),frames=[];
  for(const strand of ['+','-']){
    const oriented=strand==='+'?seq:reverseComplement(seq);
    for(let offset=0;offset<3;offset++){
      const peptide=translate(oriented.slice(offset));
      let start=0;
      for(let i=0;i<=peptide.length;i++){
        if(i===peptide.length||peptide[i]==='*'){
          const aa=peptide.slice(start,i);
          if(aa.length>=minAA){
            const from=offset+start*3,to=offset+i*3-1;
            frames.push({frame:`${strand}${offset+1}`,peptide:aa,
              ntStart:strand==='+'?from+1:seq.length-to,
              ntEnd:strand==='+'?to+1:seq.length-from,
              startsWithMet:aa[0]==='M',endsAtStop:i<peptide.length});
          }
          start=i+1;
        }
      }
    }
  }
  return frames.sort((a,b)=>b.peptide.length-a.peptide.length);
}

const chargeAt=(seq,pH)=>{
  const pos=(count,pka)=>count/(1+10**(pH-pka));
  const neg=(count,pka)=>-count/(1+10**(pka-pH));
  const count=aa=>seq.split('').filter(c=>c===aa).length;
  return pos(1,PKA.nTerm)+pos(count('K'),PKA.K)+pos(count('R'),PKA.R)+pos(count('H'),PKA.H)
    +neg(1,PKA.cTerm)+neg(count('D'),PKA.D)+neg(count('E'),PKA.E)+neg(count('C'),PKA.C)+neg(count('Y'),PKA.Y);
};

/* Properties that follow from the letters. Each one names its method on the
   page, because a number without its method is a rumour. */
export function proteinProperties(sequence){
  if(typeof sequence!=='string'||!sequence.length)return null;
  const seq=sequence.replace(/[^ACDEFGHIKLMNPQRSTVWY]/g,'');
  if(seq.length!==sequence.length){
    // Missing residue constants invalidate totals. Do not compute misleading
    // molecular properties for a shortened sequence.
    const counts={};for(const aa of seq)counts[aa]=(counts[aa]??0)+1;
    return {length:sequence.length,covered:seq.length,total:sequence.length,mass:null,gravy:null,pI:null,aromaticity:null,composition:Object.entries(counts).sort((a,b)=>b[1]-a[1])};
  }
  let mass=WATER,hydropathy=0,aromatic=0;
  for(const aa of seq){
    mass+=MASS[aa]??0;
    hydropathy+=KD[aa]??0;
    if(aa==='F'||aa==='W'||aa==='Y')aromatic++;
  }
  let low=0,high=14;
  for(let i=0;i<60;i++){const mid=(low+high)/2;if(chargeAt(seq,mid)>0)low=mid;else high=mid;}
  const counts={};
  for(const aa of seq)counts[aa]=(counts[aa]??0)+1;
  /* covered is how many residues the mass, pI, GRAVY and aromaticity were computed
     from; total is how many letters the reader pasted. X, B, Z, U, O and anything
     else have no residue values in the table, so a length and a mass that disagree
     must say so rather than sit next to each other. */
  return {length:seq.length,covered:seq.length,total:sequence.length,mass,gravy:hydropathy/seq.length,pI:(low+high)/2,
    aromaticity:aromatic/seq.length,composition:Object.entries(counts).sort((a,b)=>b[1]-a[1])};
}

/* The reference set is one tab-separated file, accession then sequence. It is
   held as a single string plus start offsets so a substring search is one
   indexOf loop rather than twenty thousand scans. */
export function buildIndex(text){
  const accessions=[],sequences=[];
  for(const line of text.split('\n')){
    const tab=line.indexOf('\t');
    if(tab<1)continue;
    const accession=line.slice(0,tab);
    if(!/^[A-Z0-9]{6,10}$/.test(accession))continue;
    accessions.push(accession);sequences.push(line.slice(tab+1));
  }
  const starts=new Int32Array(accessions.length);
  let offset=0;
  for(let i=0;i<sequences.length;i++){starts[i]=offset;offset+=sequences[i].length+1;}
  return {accessions,sequences,starts,joined:sequences.join('\n')};
}

const upperBound=(starts,value)=>{let low=0,high=starts.length;while(low<high){const mid=(low+high)>>1;if(starts[mid]<=value)low=mid+1;else high=mid;}return low;};

/* Identical substring search. Overlaps count, and a hit at a sequence boundary
   cannot happen because the separator is not a residue letter. */
export function findPeptide(index,peptide,{limit=12,maxHits=500}={}){
  const query=String(peptide??'').replace(/[^A-Z]/g,'');
  if(query.length<6)return {peptide:query,hits:[],count:0,tooShort:true,capped:false};
  const hits=[],joined=index.joined;
  let from=0,count=0,capped=false;
  while(true){
    const at=joined.indexOf(query,from);
    if(at<0)break;
    count++;
    if(hits.length<limit){
      const i=upperBound(index.starts,at)-1;
      const start=at-index.starts[i]+1;
      hits.push({accession:index.accessions[i],start,end:start+query.length-1});
    }
    if(count>=maxHits){capped=true;break;}
    from=at+1;
  }
  return {peptide:query,hits,count,capped,tooShort:false};
}

/* One entry point for the page: identify what was pasted, then report only what
   the letters support. A nucleotide input is translated in all six frames and
   each open reading frame is searched; a protein input is searched whole. */
export function analyseSequence({sequence,kind,ref}){
  if(kind==='ambiguousNucleotide')return {kind,length:sequence.length,props:null,match:null,frames:[],skipped:'unresolved-alphabet'};
  if(kind==='protein'){
    const props=proteinProperties(sequence);
    if(!props||props.covered!==props.total)return {kind,length:sequence.length,props,match:null,frames:[],skipped:'unsupported-residues'};
    return {kind,length:sequence.length,props,match:findPeptide(ref.index,sequence)};
  }
  if((kind!=='dna'&&kind!=='rna')||!(kind==='dna'?/^[ACGT]+$/:/^[ACGU]+$/).test(sequence))return {kind,length:sequence.length,props:null,match:null,frames:[],skipped:'unresolved-alphabet'};
  const frames=readingFrames(sequence,{minAA:10});
  const nt=sequence.replace(/U/g,'T');
  const gc=(nt.match(/[GC]/g)||[]).length/nt.length;
  const searches=[];
  for(const frame of frames.slice(0,40)){
    const match=findPeptide(ref.index,frame.peptide,{limit:4,maxHits:50});
    if(match.count)searches.push({frame:frame.frame,ntStart:frame.ntStart,ntEnd:frame.ntEnd,length:frame.peptide.length,startsWithMet:frame.startsWithMet,match});
  }
  return {kind,length:sequence.length,gc,frames:frames.slice(0,5),frameCount:frames.length,searches};
}
