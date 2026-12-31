import {createSequenceTools,createReferenceLinks} from './sequence-tools-ui.mjs';
import {copy,languages} from './locales.mjs';
import {resolveLookup,exportSequence} from './search-export.mjs';
import {buildRecord} from './record-export.mjs';
import {mergePage} from './paging.mjs';
import {cleanSequence,detectKind,readKind,looksLikeText,analyseSequence,buildIndex,proteinProperties} from './sequence.mjs';
/* A FASTA or VCF file, read in the page. The parsing and its refusals live in
   /lib/genopedia/file-input.mjs, which is driven by tests without a browser. */
import {wireFileInput,fileCopy,fastaStatus,clearPreviousResult} from '/lib/genopedia/file-input.mjs';
/* The predicted structure is drawn as a tube you can turn, in WebGL. When the
   device has no WebGL the flat plot below stays, so nothing is ever blank. */
import {available as webglAvailable,mount as mountStructure,mountTranscript} from './structure3d.mjs';
import {createDataRights} from './data-rights-ui.mjs';
/* The panel owns the mount, not the whole page. Replacing <main> also deleted the
   generated notes block under the tool - the caveats that say this page does not
   predict structures and is not a clinical tool - so a reader never saw them. */
const main=document.getElementById('profile')||document.querySelector('main'), url=new URL(location.href);
const initial=url.searchParams.get('protein')||'';
main.classList.add('gp-viewer');
// On generated Atlas pages the shared navigation and this viewer use the route
// locale. Standalone copies retain the local selector. Normalize old deep links.
const navLanguages=[...document.querySelectorAll('header.top .langs-list a[hreflang]')];
const embedded=navLanguages.length>0;
const routePart=location.pathname.split('/')[1]?.toLowerCase();
const routeLang=Object.hasOwn(copy,routePart)?routePart:'en';
const queryLang=Object.hasOwn(copy,url.searchParams.get('lang'))?url.searchParams.get('lang'):null;
let lang=embedded?routeLang:(queryLang??routeLang);
const legacyLocale=embedded&&queryLang&&queryLang!==routeLang?navLanguages.find(a=>a.hreflang===queryLang):null;
/* One automatic retry per accession when the source names a short delay. */
const retriedOnce=new Set();
let query=initial, selected='', coverage=null, result=null, profile=null, phase='idle', generation=0;
let morePhase='idle',scope='reviewed',mapping=null,unreviewedStatus=null;
/* Property search runs beside the name search: the same phrase can match a name
   and an annotation, and they are different questions. */
let property={phase:'idle',data:null,params:null},propMore='idle',propertyGeneration=0;
const PUBLIC_ACCESSION=/^(?:[OPQ][0-9][A-Z0-9]{3}[0-9]|[A-NR-Z][0-9](?:[A-Z][A-Z0-9]{2}[0-9]){1,2})$/;
let filter={open:false,phrase:'',lengthMin:'',lengthMax:'',massMin:'',massMax:'',location:'',phase:'idle'};
/* Sequence analysis. The pasted text stays in this variable and in the page; the
   reference set is a static file fetched once, and nothing is sent anywhere. */
const seqRefUrl='/genopedia/seqref.tsv.gz', seqMetaUrl='/genopedia/seqref.json';
let seq={open:false,text:'',readAs:'auto',phase:'idle',result:null,ref:null,meta:null,records:null,recordIndex:0,fileMessage:'',fileInfo:null};
let seqRefPromise=null,seqGeneration=0;
let yaw=24,pitch=-18;
let view3d=null,view3dFor='',view3dRna=null,view3dRnaFor='';
/* A source that goes quiet has to say so, and say when it last answered, or the
   empty panel reads as "this protein has no structure". Kept on this device only:
   it is a fact about what this browser saw, not a claim about the source. */
const SOURCE_SEEN='atlas.genopedia.source-seen.v1';
function seenSources(){
  try{const raw=JSON.parse(localStorage.getItem(SOURCE_SEEN)||'{}');return raw&&typeof raw==='object'?raw:{};}catch{return {};}
}
function noteSourceAnswered(name){
  try{const seen=seenSources();seen[name]=new Date().toISOString();localStorage.setItem(SOURCE_SEEN,JSON.stringify(seen));}catch{}
}
function sourceSilenceNote(name){
  const when=seenSources()[name];
  if(!when)return note(val('noEarlierAnswer'));
  const at=new Date(when);
  if(Number.isNaN(at.getTime()))return note(val('noEarlierAnswer'));
  const stamp=new Intl.DateTimeFormat(lang,{dateStyle:'medium',timeStyle:'short'}).format(at);
  return note(val('lastAnswered',{when:stamp}));
}
const NS='http://www.w3.org/2000/svg';
const hosts=new Set(['www.uniprot.org','www.rcsb.org','models.rcsb.org','alphafold.ebi.ac.uk','www.ncbi.nlm.nih.gov','www.ensembl.org','creativecommons.org','www.kaggle.com','www.ebi.ac.uk']);
const staticPath='/api/genopedia';
const palette=['#78f1d0','#f9aac9','#84bfff','#ffd390'];
const acc=/^[A-Z0-9]{6,10}$/;
const ref=/^(?:NM|NP)_\d{6,9}\.\d+$/;
const pdb=/^[0-9][A-Z0-9]{3}$/;
const model=/^AF_AF[A-Z0-9]{6,10}F1$/;
const val=(k,params={})=>copy[lang][k]?.replace(/\{(\w+)\}/g,(_,key)=>params[key]??'')??copy[lang].unavailable;
const num=(n,p=0)=>new Intl.NumberFormat(lang,{minimumFractionDigits:p,maximumFractionDigits:p}).format(n);
function append(parent,children){for(const child of children.flat(Infinity)){if(child!==null&&child!==undefined&&child!==false)parent.append(child instanceof Node?child:document.createTextNode(String(child)));}return parent;}
function el(name,props={},...children){const e=document.createElement(name);for(const [k,v] of Object.entries(props)){if(v!==null&&v!==undefined)e.setAttribute(k,String(v));}return append(e,children);}
function svg(name,attrs={},...children){const e=document.createElementNS(NS,name);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));return append(e,children);}
function anchor(href,label){
  let safe;
  try{safe=new URL(href);}catch{return el('span',{},label);}
  if(safe.protocol!=='https:'||!hosts.has(safe.hostname)||safe.username||safe.password||safe.port)return el('span',{},label);
  return el('a',{href:safe.href,rel:'noreferrer'},label);
}
function code(value){return el('bdi',{},value);}
const up=id=>acc.test(id)?anchor(`https://www.uniprot.org/uniprotkb/${id}/entry`,code(id)):null;
const rcsb=id=>pdb.test(id)?anchor(`https://www.rcsb.org/structure/${id}`,code(`RCSB ${id}`)):null;
const ncbi=(id,db='nuccore')=>ref.test(id)?anchor(`https://www.ncbi.nlm.nih.gov/${db}/${id}`,code(id)):null;
const note=(s,cls='note')=>el('p',{class:cls},s);
function section(title,...children){return el('section',{class:'box'},el('h2',{},title),children);}
function readout(status,extra={}){return note(val(status==='missing'&&extra.stage==='mirror'?'missingMirror':status),'muted');}
function sourceLinks(...links){return el('p',{class:'source links'},links);}
function uniSearch(text){const link=new URL('https://www.uniprot.org/uniprotkb');link.searchParams.set('query',text);return anchor(link.href,val('uniprotSearch'));}
function updateURL(){
  if(embedded)url.searchParams.delete('lang');else url.searchParams.set('lang',lang);
  if(selected)url.searchParams.set('protein',selected);else url.searchParams.delete('protein');
  history.replaceState(null,'',url);
  for(const a of navLanguages){const target=new URL(a.href);if(selected)target.searchParams.set('protein',selected);else target.searchParams.delete('protein');a.href=target.href;}
}
const activeInput = () => document.getElementById('q');
function searchFocusGuard() {
  const input = activeInput();
  const value = input?.value;
  return () => Boolean(input && document.activeElement === input && input.value === value);
}
/* A timeout, a network failure and an HTTP answer are three different things and
   the page says which one it got: "the source did not answer" must not be the
   sentence for a request that was never sent, nor for one that was refused. */
let failedLookupId=null;
async function request(args){
  let r;
  try{
    r=await fetch(`${staticPath}?${new URLSearchParams(args)}`,{credentials:'omit',signal:AbortSignal.timeout(20000),headers:{Accept:'application/json'}});
  }catch(error){
    return {status:error?.name==='TimeoutError'||error?.name==='AbortError'?'timeout':'network'};
  }
  if(r.status===429)return {status:'limited',retryAfter:Number(r.headers.get('Retry-After'))||null};
  if(r.status===400)return {status:'invalid'};
  let payload=null;
  try{payload=await r.json();}catch{return {status:'network'};}
  if(payload&&typeof payload.status==='string')return payload;
  return {status:r.ok?'failed':'network'};
}
function validCandidates(rows) {
  return Array.isArray(rows) && rows.every(row => row && typeof row.id==='string' && row.id.trim() &&
    typeof row.name==='string' && Array.isArray(row.genes) && row.genes.every(g=>typeof g==='string'));
}
async function search(q,focus=true,force=false){
  failedLookupId=null;
  const turn=++generation,propertyTurn=++propertyGeneration;
  Object.assign(seq,{text:'',records:null,recordIndex:0,fileMessage:'',fileInfo:null});
  property={phase:'idle',data:null,params:null};propMore='idle';filter.phase='idle';
  /* A pasted sequence is not a name. Before this guard the box answered
     "no in-scope match", which reads as "unknown protein" when the truth is
     that nothing looked at the letters. Hand it to the analysis instead. */
  if(!force&&sequenceGuess(q)){
    query=q;selected='';profile=null;result=null;unreviewedStatus=null;morePhase='idle';
    seqGeneration++;seq.text=q;seq.open=true;seq.phase='redirect';seq.result=null;
    phase='sequenceInput';updateURL();render('seq-input');return;
  }
  seqGeneration++;seq.result=null;seq.phase='idle';query=q;selected='';profile=null;result=null;unreviewedStatus=null;morePhase='idle';seq.open=false;
  /* A name is capped at 100 characters; a pasted sequence is not a name and
     takes the branch above, so the field itself no longer truncates. */
  const name=String(q??'').trim().slice(0,100);
  const lookup=resolveLookup(name);mapping=lookup.mapped?lookup.source:null;
  phase=lookup.source===null?'unmappedArabic':lookup.source?'loading':'invalid';
  updateURL();render(focus?'q':null);
  if(phase!=='loading')return;
  const keepFocus=searchFocusGuard();
  const submittedScope=scope;
  // An accession or an explicitly forced sequence-name lookup is not an
  // automatic annotation query. Keep the existing name/secondary-accession
  // resolution, but avoid a duplicate unrelated upstream request.
  const propertyPromise=PUBLIC_ACCESSION.test(lookup.source.toUpperCase())||force?null:request({property:name}).catch(()=>({status:'failed'}));
  let data;try{data=await request({q:lookup.source,scope:submittedScope});}catch{data={status:'failed'};}
  if(turn!==generation)return;
  propertyPromise?.then(prop=>{
    if(turn!==generation||propertyTurn!==propertyGeneration)return;
    property={phase:prop?.status??'failed',data:prop,params:{property:name}};
    render();
  });
  if(data.status==='ok'&&!validCandidates(data.candidates))data={status:'failed'};
  if(data.status==='ok'){
    result={...data,query:lookup.source,scope:submittedScope,usedCursors:[]};const candidates=data.candidates??[], upper=lookup.source.toUpperCase();
    const exact=candidates.filter(a=>a.reviewed&&(a.id===upper||a.genes.some(g=>g.toUpperCase()===upper)||a.name.toUpperCase()===upper));
    if(!data.nextCursor&&candidates.length===1&&data.total===1&&candidates[0].reviewed)return select(candidates[0].id,focus&&keepFocus());
    if(!data.nextCursor&&exact.length===1&&data.total===candidates.length)return select(exact[0].id,focus&&keepFocus());
    phase='choose';
  }else{
    unreviewedStatus=data.unreviewedStatus??null;
    phase=data.status==='unavailable'?'failed':data.status;
  }
  render(focus&&keepFocus()?(phase==='choose'?'choices':phase==='outOfScope'&&['hasMatches','unavailable'].includes(unreviewedStatus)?'widen-scope':null):null);
}
async function showMore(){
  if(!result?.nextCursor||morePhase==='loading')return;
  const turn=generation, cursor=result.nextCursor, source=result;
  morePhase='loading';render('more-results');
  const moreButton=document.getElementById('more-results');
  let data;try{data=await request({q:source.query,scope:source.scope,cursor});}catch{data={status:'failed'};}
  if(turn!==generation||result!==source)return;
  if(data.status==='ok'&&validCandidates(data.candidates)){
    const merged=mergePage(result.candidates,data.candidates,cursor,data.nextCursor);
    const fresh=merged.added;
    const used=new Set([...(source.usedCursors??[]),cursor]);
    result={...data,query:source.query,scope:source.scope,candidates:merged.rows,nextCursor:used.has(merged.nextCursor)?null:merged.nextCursor,usedCursors:[...used]};
    morePhase='idle';render(document.activeElement===moreButton?(fresh.length?(fresh[0].reviewed===false?'unreviewed-':'result-')+fresh[0].id:'page-status'):null);
  }else{morePhase=data.status==='limited'?'limited':'failed';render();}
}
async function select(id,focus=true){
  failedLookupId=null;
  const turn=++generation; ++propertyGeneration; propMore='idle';
  if(property.phase==='loading'||filter.phase==='loading'){property={phase:'idle',data:null,params:null};filter.phase='idle';}
  phase='loading';profile=null;
  if(view3d){view3d.destroy();view3d=null;view3dFor='';}
  if(view3dRna){view3dRna.destroy();view3dRna=null;view3dRnaFor='';}
  render(focus?'q':null);
  const keepFocus=searchFocusGuard();
  let data;try{data=await request({id});}catch{data={status:'failed'};}
  if(turn!==generation)return;
  if(data.status==='ok'){
    /* When the record arrived, so an export can say how old its copy is instead
       of printing the export time as the retrieval time. */
    selected=data.id;profile={...data,fetchedAt:new Date().toISOString()};phase='profile';
    if(data.predicted?.status==='ok')noteSourceAnswered('alphafold');
    updateURL();
  }
  else {failedLookupId=id;phase=data.status==='unavailable'?'failed':data.status;}
  render(focus&&profile&&keepFocus()?'protein-title':null);
}
/* The predicted model is drawn in WebGL when the device has it. The flat plot
   stays as the fallback, and the sentence under it carries the same facts for
   anyone who cannot use a canvas. */
function structureHost(label){
  if(!webglAvailable())return icon('af',label);
  return el('div',{class:'mol3d',id:'af3d'},
    el('canvas',{id:'af3d-canvas',class:'mol3d-canvas',role:'img','aria-label':label,tabindex:'0'}),
    el('p',{class:'note mol3d-hint'},val('structureHint')));
}
function icon(id,label){return svg('svg',{class:'mol',id,role:'img','aria-label':label,viewBox:'0 0 310 220'},svg('title',{},label),svg('circle',{cx:155,cy:110,r:94,fill:'none',stroke:'#30495f','stroke-dasharray':'2 5'}),svg('g'));}
function plot(id,chains,paint){
  const group=document.querySelector(`#${id} g`);if(!group||!Array.isArray(chains))return;
  const all=chains.flat();if(!all.length||all.length>6000||all.some(p=>!Array.isArray(p)||p.length<4||p.some(n=>!Number.isFinite(n))))return;
  const center=[0,0,0];for(const [,x,y,z] of all){center[0]+=x;center[1]+=y;center[2]+=z;}for(let i=0;i<3;i++)center[i]/=all.length;
  const r=Math.max(1,...all.map(([,x,y,z])=>Math.hypot(x-center[0],y-center[1],z-center[2])));
  const scale=93/r,yr=yaw*Math.PI/180,pr=pitch*Math.PI/180,segments=[];
  for(const [i,chain] of chains.entries()){
    const projected=chain.map(([j,a,b,c,score])=>{
      const x=a-center[0],y=b-center[1],z=c-center[2],xx=x*Math.cos(yr)+z*Math.sin(yr),zz=z*Math.cos(yr)-x*Math.sin(yr);
      return [j,155+xx*scale,110-(y*Math.cos(pr)-zz*Math.sin(pr))*scale,y*Math.sin(pr)+zz*Math.cos(pr),a,b,c,score];
    });
    for(let j=1;j<projected.length;j++){
      const a=projected[j-1],b=projected[j];
      if(b[0]-a[0]!==1||Math.hypot(b[4]-a[4],b[5]-a[5],b[6]-a[6])>4.5)continue;
      segments.push({z:(a[3]+b[3])/2,a,b,color:paint(i,b[7])});
    }
  }
  const fragment=document.createDocumentFragment();
  for(const {a,b,color} of segments.sort((a,b)=>a.z-b.z))fragment.append(svg('line',{x1:a[1].toFixed(2),y1:a[2].toFixed(2),x2:b[1].toFixed(2),y2:b[2].toFixed(2),stroke:color,'stroke-width':2.2}));
  group.replaceChildren(fragment);
}
function confidenceColor(s){return s>=90?'#77b9ff':s>=70?'#65ded0':s>=50?'#ffd673':'#ff9378';}
function paintTranscript3d(){
  const canvas=document.getElementById('rna3d-canvas');
  if(!canvas||!profile?.rna||profile.rna.status!=='ok')return;
  if(view3dRna&&view3dRnaFor===profile.id)return;
  view3dRna?.destroy();view3dRna=null;
  view3dRna=mountTranscript(canvas,{length:profile.rna.length,exons:profile.rna.exons,cdsStart:profile.rna.start,cdsEnd:profile.rna.end});
  view3dRnaFor=profile.id;
}
function draw(){
  if(!profile)return;
  plot('pdb',profile.experimental.chains,i=>palette[i%4]);
  const predicted=profile.predicted;
  const canvas=document.getElementById('af3d-canvas');
  const points=Array.isArray(predicted?.points)?predicted.points:[];
  if(canvas&&predicted?.status==='ok'&&points.length){
    if(!view3d||view3dFor!==profile.id){
      view3d?.destroy();
      view3d=mountStructure(canvas,points,{yaw,pitch,onChange:(y,p)=>{yaw=y;pitch=p;syncAngleControls();}});
      view3dFor=profile.id;
    }
    if(view3d){view3d.draw({yaw,pitch});return;}
  }
  plot('af',[points].filter(Boolean),(_i,s)=>confidenceColor(s));
}
/* A drag changes the same two angles the sliders carry, so the sliders stay the
   accessible control and the drag is only a shortcut. */
function syncAngleControls(){
  const y=document.getElementById('yaw'),p=document.getElementById('pitch');
  if(y)y.value=String(Math.round(yaw));
  if(p)p.value=String(Math.round(pitch));
}
function controls(){
  const sliders=[el('input',{id:'yaw',type:'range',min:-180,max:180,value:yaw,dir:'ltr'}),el('input',{id:'pitch',type:'range',min:-90,max:90,value:pitch,dir:'ltr'})];
  const reDraw=()=>{[yaw,pitch]=sliders.map(s=>+s.value);sliders.forEach(s=>s.setAttribute('aria-valuetext',new Intl.NumberFormat(lang,{style:'unit',unit:'degree',unitDisplay:'long'}).format(+s.value)));draw();};
  for(const slider of sliders)slider.addEventListener('input',reDraw);
  const reset=el('button',{type:'button'},val('reset'));reset.onclick=()=>{sliders[0].value=24;sliders[1].value=-18;reDraw();};
  return el('div',{class:'controls',role:'group','aria-label':val('controls')},el('label',{for:'yaw'},val('yaw'),sliders[0]),el('label',{for:'pitch'},val('pitch'),sliders[1]),reset);
}
const depositedStructureCaution = {
  en: 'Deposited structures can contain mutations, extra chains or missing residues. Check the linked PDB entry before comparing with the canonical sequence.',
  ar: 'قد تتضمن البُنى المودَعة طفرات أو سلاسل إضافية أو بقايا مفقودة. راجع سجل PDB المرتبط قبل المقارنة بالتسلسل المرجعي.',
  fr: 'Les structures déposées peuvent présenter des mutations, des chaînes supplémentaires ou des résidus manquants. Consultez l’entrée PDB avant toute comparaison avec la séquence canonique.',
  es: 'Las estructuras depositadas pueden contener mutaciones, cadenas adicionales o residuos ausentes. Consulta la entrada PDB antes de compararlas con la secuencia canónica.',
  de: 'Hinterlegte Strukturen können Mutationen, zusätzliche Ketten oder fehlende Reste enthalten. Prüfen Sie vor einem Vergleich mit der kanonischen Sequenz den verlinkten PDB-Eintrag.',
  ru: 'Депонированные структуры могут содержать мутации, дополнительные цепи или пропуски остатков. Перед сравнением с канонической последовательностью откройте запись PDB.',
  hi: 'जमा की गई संरचनाओं में उत्परिवर्तन, अतिरिक्त शृंखलाएँ या अनुपस्थित अवशेष हो सकते हैं। मानक अनुक्रम से तुलना से पहले लिंक की गई PDB प्रविष्टि जाँचें।',
  'zh-hans': '已存档的结构可能包含突变、额外的链或缺失的残基。与标准序列比较前，请查看链接的 PDB 条目。'
};
function experimental(x){
  if(x.status!=='ok')return section(val('experiments'),readout(x.status==='noCrossRef'?'noPdb':x.status,x),x.id?sourceLinks(rcsb(x.id)):null);
  const chains=Array.isArray(x.chainInfo)?x.chainInfo:[];
  const flagged=x.entryMutant||chains.some(r=>r.mutation||r.match==='sequenceDiffers');
  const marker=flagged?note(val('depositedVariant'),'identity-alert'):chains.length?null:note(val('matchUnverified'));
  const identity=el('ul',{class:'structure-identity'},chains.map(r=>el('li',{},
    el('strong',{},val('authorChain'),' ',code(r.chain)),r.construct?[' · ',code(r.construct)]:null,
    el('div',{},val(r.mutation?'mutationReported':'mutationUnspecified'),' · ',val(r.match)),
    r.refStart?el('div',{},val('mappedCoverage',{start:num(r.refStart),end:num(r.refEnd),total:num(r.refLength)})):null,
    r.constructLength?el('div',{},val('constructSize',{n:num(r.constructLength)})):null)));
  return section(val('experiments'),el('span',{class:'tag'},x.methods.join(' / '),' · ',x.resolution?code(`${num(x.resolution,2)} Å`):val('resolutionUnavailable')),
    marker,x.title?note(code(x.title)):null,identity,icon('pdb',`${val('experiments')} ${x.id}`),
    (()=>{
      const drawn=Array.isArray(x.chains)?x.chains.reduce((n,c)=>n+(Array.isArray(c)?c.length:0),0):0;
      const first=chains.find(r=>Number.isSafeInteger(r.refStart));
      if(!drawn||!first)return null;
      return el('p',{class:'note structure-alt'},val('structureAltDeposited',{chains:num(chains.length),points:num(drawn),start:num(first.refStart),end:num(first.refEnd),total:num(first.refLength)}));
    })(),
    note(val('experimentScope')),note(depositedStructureCaution[lang]||depositedStructureCaution.en),
    sourceLinks(rcsb(x.id),el('span',{},x.revision?val('pdbRevision',{v:x.revision}):val('revisionUnavailable'),x.date?[' · ',code(x.date)]:null)));
}
function predicted(x,id){
  const alpha=acc.test(id)?anchor(`https://alphafold.ebi.ac.uk/entry/${id}`,code('AlphaFold DB')):null;
  const mirror=model.test(x.mirror)?anchor(`https://models.rcsb.org/${x.mirror}.bcif`,code(x.mirror)):null;
  const scale=el('div',{class:'confidence-scale',dir:'ltr'},[90,70,50,0].map((s,i)=>el('span',{class:`tier tier-${i}`},['≥90','70–<90','50–<70','<50'][i])));
  return section(val('prediction'),x.status==='ok'?[el('span',{class:'tag'},val('monomer'),' · ',val('plotted'),' ',code(num(x.mean,2))),note(x.canonicalMatch?val('canonicalPrediction',{n:num(x.coverage)}):val('matchUnverified')),note(val('plddtNote')),structureHost(`${val('prediction')} ${x.entry}`),x.status==='ok'&&Array.isArray(x.points)&&x.points.length?el('p',{class:'note structure-alt'},val('structureAltPredicted',{n:num(x.points.length),mean:num(x.mean,2)})):null,scale,sourceLinks(alpha,mirror,code(`v${x.revision}`)),sourceLinks(anchor('https://creativecommons.org/licenses/by/4.0/','AlphaFold DB (EMBL-EBI / Google DeepMind): CC BY 4.0'))]:[readout(x.status,x),sourceSilenceNote('alphafold'),sourceLinks(alpha,mirror)]);
}
function transcript(r,accession,gene={}){
  const interval=r.status==='ok'&&[r.start,r.end,r.length].every(Number.isSafeInteger)&&r.start>=1&&r.end>=r.start&&r.length>=r.end;
  const ensembl=/^ENST\d+\.\d+$/.test(r.ensembl)?anchor(`https://www.ensembl.org/Homo_sapiens/Transcript/Summary?t=${r.ensembl.split('.')[0]}`,code(r.ensembl)):null;
  const linkRows=sourceLinks(ncbi(r.id),ncbi(r.refProtein,'protein'),ensembl);
  const map=interval?el('article',{},el('strong',{},code(r.id)),svg('svg',{class:'rna-map',viewBox:'0 0 1000 15',preserveAspectRatio:'none',role:'img','aria-label':val('cds')},svg('rect',{width:1000,height:15,rx:7,fill:'#43586b'}),svg('rect',{x:1000*(r.start-1)/r.length,width:1000*(r.end-r.start+1)/r.length,height:15,fill:'#73efce'})),el('div',{class:'rna-foot'},code('5′'),el('span',{},val('cds'),': ',code(`${num(r.start)}–${num(r.end)}`)),el('span',{},code(num(r.length)),' ',val('nt')),code('3′')),
    note(val(r.nonHuman?'notHuman':ensembl?'mane':'noMane')),r.total>1?note(val('shownTranscript',{n:num(r.total)})):null):null;
  const retry=['unavailable','limited'].includes(r.status)?el('button',{type:'button'},val('retry')):null;
  if(retry)retry.onclick=()=>{void select(accession);};
  /* A first view during an NCBI throttle should not be the thing a stranger
     sees. One retry after the delay the source itself named; the button above
     stays for anything longer. */
  if(r.status==='limited'&&Number.isSafeInteger(r.retryAfter)&&r.retryAfter>0&&r.retryAfter<=30&&!retriedOnce.has(accession)){
    retriedOnce.add(accession);
    const retryTurn=generation;
    setTimeout(()=>{
      // A delayed source retry belongs to the record that scheduled it.
      if(generation!==retryTurn||phase!=='profile'||selected!==accession||
        profile?.id!==accession||profile?.rna?.status!=='limited')return;
      void select(accession);
    },Math.min(30,r.retryAfter)*1000);
  }
  /* The map in three dimensions. It is drawn from the exon coordinates this
     record already carries, so it is a map of the gene, not a fold, and the two
     sentences under it say exactly that. */
  const map3d=interval&&webglAvailable()&&Array.isArray(r.exons)&&r.exons.length
    ?el('div',{class:'mol3d',id:'rna3d'},
      el('canvas',{id:'rna3d-canvas',class:'mol3d-canvas',role:'img','aria-label':`${val('rnaTitle')} ${r.id}`,tabindex:'0'}),
      el('p',{class:'note mol3d-hint'},val('structureHint')),
      el('p',{class:'note'},val('rnaMapNote')),
      r.genome?.status==='ok'?el('p',{class:'note'},val('rnaAssembly',{assembly:r.genome.assembly,chromosome:r.genome.chromosome,strand:r.genome.strand<0?'−':'+'})):
        r.genome?.status?el('p',{class:'note'},val('rnaAssemblyMissing')):null)
    :null;
  const noFold=interval?el('p',{class:'note'},val('rnaNoStructure3d')):null;
  // The kept copy names the day it was read: the map is a stored reading, not a live one.
  const readOn=interval&&typeof r.retrievedAt==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(r.retrievedAt)?el('p',{class:'note'},val('rnaRetrieved',{date:r.retrievedAt})):null;
  const body=section(val('rnaTitle'),interval?[note(val('rnaScope'),'muted'),map3d,map,noFold,readOn]:[el('p',{role:'status',class:'muted'},val('noVerifiedMap')),readout(r.status==='noCrossRef'?'noRefseq':r.status==='unavailable'?'transcriptUnavailable':r.status==='unverified'?'transcriptUnverified':r.status,r),r.nonHuman?note(val('notHuman')):null,retry],linkRows,interval?anatomy({...r,geneId:gene.geneId,geneSymbol:(gene.genes??[])[0]}):null,note(val('rnaNote')));body.classList.add('rna');return body;
}
/* Gene, exons, coding sequence and the transcripts the record links. All of it
   comes from the same versioned RefSeq record as the map above, and only the
   displayed transcript is checked against the protein. */
function anatomy(r){
  const wrap=el('div',{class:'anatomy'});
  const gene=Number.isSafeInteger(r.geneId)?anchor(`https://www.ncbi.nlm.nih.gov/gene/${r.geneId}`,code(String(r.geneId))):null;
  append(wrap,[el('h3',{},val('anatomyTitle')),el('p',{class:'anatomy-gene'},el('strong',{},val('anatomyGene')),' ',code(r.geneSymbol??''),gene?[' · ',gene]:null)]);
  const exons=Array.isArray(r.exons)?r.exons:[];
  append(wrap,[el('p',{class:'anatomy-sub'},val('anatomyExons',{n:num(exons.length)}))]);
  // In a right-to-left line the dash between two numbers flips the range, so the
  // range is isolated as one left-to-right run there.
  const rtl=document.documentElement.dir==='rtl';
  if(exons.length)append(wrap,[el('ol',{class:'exon-list'},exons.map(x=>el('li',{},val('anatomyExonLine',{n:num(x.number),start:rtl?'\u2066'+num(x.start):num(x.start),end:rtl?num(x.end)+'\u2069':num(x.end),length:num(x.length)}))))]);
  else append(wrap,[note(val('anatomyNoExons'))]);
  if(typeof r.cds==='string'&&/^[ACGT]+$/.test(r.cds)){
    const details=el('details',{class:'sequence cds'},el('summary',{},val('anatomyCds',{n:num(r.cds.length)})));
    const pre=el('pre',{dir:'ltr'},r.cds),copy=el('button',{type:'button'},val('anatomyCopyCds')),status=el('p',{class:'note',role:'status'});
    copy.onclick=async()=>{
      try{await navigator.clipboard.writeText(r.cds);status.textContent=val('anatomyCdsCopied');}
      catch{const range=document.createRange();range.selectNodeContents(pre);const sel=window.getSelection();sel?.removeAllRanges();sel?.addRange(range);status.textContent=val('manualCopy');}
    };
    append(details,[pre,el('div',{class:'sequence-actions'},copy),status]);
    append(wrap,[details]);
  }
  const isoforms=Array.isArray(r.isoforms)?r.isoforms:[];
  if(isoforms.length>1){
    append(wrap,[el('p',{class:'anatomy-sub'},val('anatomyIsoforms',{n:num(isoforms.length)})),
      el('ul',{class:'isoform-list'},isoforms.map(x=>el('li',{},ncbi(x.id)??code(x.id),x.mane?el('span',{class:'tag'},val('mane')):null,x.id===r.id?el('span',{class:'note'},' · ',val('anatomyShown')):null))),
      note(val('anatomyIsoformNote'))]);
  }
  return append(wrap,[note(val('anatomyNote'))]);
}
function sequenceDisclosure(p){
  const details=el('details',{class:'sequence'},el('summary',{},val('sequence')));
  const entry=exportSequence(p);
  if(!entry){append(details,[note(val(p.sequence?'sequenceInvalid':'sequenceOmitted'))]);return details;}
  const pre=el('pre',{dir:'ltr'},entry.sequence),copyAction=el('button',{type:'button'},val('copySequence'));
  const download=el('button',{type:'button'},val('downloadFasta')),status=el('p',{class:'note',role:'status'});
  copyAction.onclick=async()=>{
    try{await navigator.clipboard.writeText(entry.sequence);status.textContent=val('sequenceCopied');}
    catch{
      const range=document.createRange();range.selectNodeContents(pre);
      const selection=window.getSelection();selection?.removeAllRanges();selection?.addRange(range);
      status.textContent=val('manualCopy');
    }
  };
  download.onclick=()=>{
    const blob=URL.createObjectURL(new Blob([entry.fasta],{type:'text/plain;charset=utf-8'}));
    const link=el('a',{href:blob,download:entry.filename,hidden:''});document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(blob),5000);status.textContent=fileCopy(lang,'saved',{name:entry.filename});
  };
  return append(details,[pre,status]);
}
function choice(p){
  const label=el('strong',{class:'review-label'},val(p.reviewed?'reviewedSource':'unreviewedSource'));
  const meta=el('span',{},code([p.id,...p.genes,p.organism].join(' · ')));
  if(!p.reviewed){
    if(!acc.test(p.id))return null;
    const a=anchor(`https://www.uniprot.org/uniprotkb/${p.id}/entry`,el('span',{},code(p.name),meta,label,' · ',val('sourceOnly')));
    a.className='unreviewed-result';a.id=`unreviewed-${p.id}`;return a;
  }
  const button=el('button',{type:'button',id:`result-${p.id}`},code(p.name),meta,label);
  button.onclick=()=>{void select(p.id);};return button;
}
/* Every structure source the record links, with the count, so a reader can see
   that the one plotted entry is one of many rather than "the" structure. */
function structures(x){
  const inv=x.structures;if(!inv)return null;
  const pdb=inv.pdb??{total:0,methods:{},entries:[]},others=inv.others??[];
  if(!pdb.total&&!others.length)return null;
  const wrap=el('div',{class:'structures'});
  append(wrap,[el('h3',{},val('structuresTitle'))]);
  if(pdb.total){
    const breakdown=Object.entries(pdb.methods).sort((a,b)=>b[1]-a[1]).map(([m,n])=>`${m} ${num(n)}`).join(' · ');
    append(wrap,[el('p',{class:'anatomy-sub'},val('structuresCount',{n:num(pdb.total),methods:breakdown}))]);
    const list=el('ol',{class:'exon-list'}),shown=el('p',{class:'note'});
    const PAGE=8;
    let rows=pdb.entries,n=0;
    const add=()=>{
      for(const e of rows.slice(n,n+PAGE)){
        list.append(el('li',{},rcsb(e.id)??code(e.id),e.method?[' · ',e.method]:null,e.resolution?[' · ',code(e.resolution.replace(/^([\d.]+) A$/,'$1 Å'))]:null,e.chains?[' · ',code(e.chains)]:null,e.id===x.drawnId?[' ',el('span',{class:'tag'},val('structuresDrawn'))]:null));
        n+=1;
      }
      shown.textContent=val('structuresShowing',{n:num(n),total:num(rows.length)});
    };
    add();
    const more=el('button',{type:'button'},val('structuresMore'));
    more.onclick=()=>{add();if(n>=rows.length)more.remove();};
    const refresh=()=>{if(n<rows.length){if(!more.isConnected)wrap.insertBefore(more,shown);}else more.remove();};
    const buttons=[['',pdb.total],...Object.entries(pdb.methods).sort((a,b)=>b[1]-a[1])].map(([m,count])=>{
      const button=el('button',{type:'button','aria-pressed':m===''?'true':'false'},m===''?val('structuresAll',{n:num(count)}):`${m} ${num(count)}`);
      button.onclick=()=>{
        rows=m?pdb.entries.filter(e=>e.method===m):pdb.entries;
        for(const other of filter.children)other.setAttribute('aria-pressed',other===button?'true':'false');
        list.replaceChildren();n=0;add();refresh();
      };
      return button;
    });
    const filter=el('div',{class:'method-filter',role:'group','aria-label':val('structuresTitle')},buttons);
    append(wrap,[filter,list,shown,more]);
  } else append(wrap,[note(val('structuresNone'))]);
  if(others.length)append(wrap,[el('p',{class:'anatomy-sub'},val('structuresOther',{list:others.map(o=>`${o.source} ${num(o.count)}`).join(' · ')}))]);
  return append(wrap,[note(val('structuresNote'))]);
}

/* What leaves the page. QA's walk found the record was excellent and nothing
   could come out of it: the copy button and the FASTA existed, but inside a
   collapsed disclosure. This panel is visible, and the files carry the source,
   the read date and the page's own caveats so they stay honest away from here. */
function exportPanel(p){
  const entry=buildRecord(p,{caveat:val('exportCaveat')});
  if(!entry)return null;
  const status=el('p',{class:'note',role:'status',id:'export-status'});
  const save=(text,filename,type)=>{
    const blob=URL.createObjectURL(new Blob([text],{type}));
    const link=el('a',{href:blob,download:filename,hidden:''});
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(blob),5000);
    status.textContent=fileCopy(lang,'saved',{name:filename});
  };
  const button=(id,label,run)=>{const b=el('button',{type:'button',id},label);b.onclick=run;return b;};
  const actions=[
    button('export-fasta',val('downloadFasta'),()=>save(entry.fasta,entry.filenames.fasta,'text/plain;charset=utf-8')),
    button('export-json',val('exportJson'),()=>save(entry.json,entry.filenames.json,'application/json;charset=utf-8')),
    button('export-text',val('exportText'),()=>save(entry.text,entry.filenames.text,'text/plain;charset=utf-8')),
    button('export-copy',val('copySequence'),async()=>{
      const residues=entry.record.sequence?.residues??'';
      try{await navigator.clipboard.writeText(residues);status.textContent=val('sequenceCopied');}
      catch{status.textContent=val('manualCopy');}
    })
  ];
  if(!entry.fasta){
    for(const b of actions)if(b.id==='export-fasta'||b.id==='export-copy')b.disabled=true;
    status.textContent=val(p.sequence?'sequenceInvalid':'sequenceOmitted');
  }
  return el('section',{class:'export',id:'export-panel'},
    el('h3',{},val('exportTitle')),
    el('p',{class:'note'},val('exportIntro')),
    el('div',{class:'export-actions'},actions),
    status);
}
/* What the protein does and where it sits, in UniProt's own words. Shown as
   written: paraphrasing a curated comment would cost the page exactly what it is
   for, which is that every sentence traces to a source. Disease association is
   deliberately absent until it can carry its own evidence. */
function curatedPanel(p){
  const c=p.curated;
  /* No block at all, or a block that says it could not be read, gets a sentence
     rather than an empty space: an absent panel reads as "UniProt has nothing"
     when the truth may be "we could not read it". */
  if(!c||c.status==='unavailable')return el('section',{class:'curated',id:'curated-panel'},el('h3',{},val('curatedTitle')),note(val('curatedUnavailable')));
  const has=c.function||(Array.isArray(c.locations)&&c.locations.length)||(Array.isArray(c.keywords)&&c.keywords.length);
  if(!has)return el('section',{class:'curated',id:'curated-panel'},el('h3',{},val('curatedTitle')),note(val('curatedMissing')));
  const parts=[el('h3',{},val('curatedTitle'))];
  if(!c.function){
    parts.push(note(val('curatedMissing')));
  }else{
    /* The lead is shown; the rest of the curated comment is one tap away rather
       than a two-screen wall. Nothing is dropped: the toggle says how long the
       full comment is, and the export always carries all of it. */
    const text=String(c.function);
    const cut=text.slice(0,320);
    const boundary=Math.max(cut.lastIndexOf('. '),cut.lastIndexOf('; '));
    const lead=text.length<=320?text:(boundary>120?text.slice(0,boundary+1):cut);
    const rest=text.length>lead.length?text.slice(lead.length).trim():'';
    parts.push(el('p',{class:'curated-function'},lead));
    if(rest)parts.push(el('details',{class:'curated-full'},el('summary',{},val('curatedFull',{n:num(text.length)})),el('p',{class:'curated-function'},rest)));
  }
  if(Array.isArray(c.locations)&&c.locations.length){
    parts.push(el('p',{class:'curated-label'},val('curatedLocation')));
    parts.push(el('ul',{class:'curated-locations'},c.locations.map(line=>el('li',{},line))));
  }
  if(Array.isArray(c.keywords)&&c.keywords.length){
    parts.push(el('p',{class:'curated-label'},val('curatedKeywords')));
    parts.push(el('div',{class:'keyword-list'},c.keywords.map(k=>el('span',{class:'tag'},k.name))));
  }
  parts.push(note(val('curatedSource')));
  return el('section',{class:'curated',id:'curated-panel'},parts);
}
/* Natural variants, in UniProt's own words. A record can list more than a
   thousand, so the count is always printed and the list is a stated first page
   rather than a silent cut. */
function variantsPanel(v){
  if(!v||typeof v!=='object')return null;
  const title=val('variantsTitle');
  if(v.status==='unavailable')return el('section',{class:'variants',id:'variants-panel'},el('h3',{},title),note(val('variantsUnavailable')));
  if(v.status==='none')return el('section',{class:'variants',id:'variants-panel'},el('h3',{},title),note(val('variantsNone')));
  const shown=Array.isArray(v.shown)?v.shown:[];
  if(!shown.length)return null;
  const change=x=>x.from.length===1&&x.to.length===1?`${x.from}${x.pos}${x.to}`:`${x.from}${x.pos}→${x.to}`;
  const seen=new Set();
  const rows=shown.map(x=>{
    const ids=[];
    for(const i of Array.isArray(x.ids)?x.ids:[]){
      const label=`${i.db}:${i.id}`;
      if(seen.has(label))continue;
      seen.add(label);
      ids.push(ids.length?el('span',{class:'variant-sep'},' · '):null,code(label));
    }
    return el('li',{class:'variant'},code(change(x)),' ',
      x.significance?el('span',{class:'variant-significance'},x.significance):null,
      ids.length?el('span',{class:'variant-ids'},ids):null);
  });
  /* Forty entries would push everything else off the screen, so the list is a
     disclosure that states its own length; the lead and the count stay visible. */
  return el('section',{class:'variants',id:'variants-panel'},el('h3',{},title),
    note(val('variantsLead',{total:num(v.total),shown:num(shown.length)}),'muted'),
    el('details',{class:'variant-list'},el('summary',{},val('variantsOpen',{shown:num(shown.length)})),el('ul',{},rows)),
    note(val('variantsNote')),
    lang==='en'?null:note(val('variantsLanguage')),
    sourceLinks(v.source?.url?anchor(v.source.url,code('UniProt variant viewer')):null,el('span',{},val('variantsSource'))));
}
// Pin public record metadata only. Do not persist queries, files or sequences.
const comparison = new Map();
function snapshotMetadata(p){
  return {
    accession:p.id,name:p.name,genes:[...p.genes],organism:p.organism,
    length_aa:p.length??null,mass_da:p.mass??null,
    experimental_id:p.experimental?.status==='ok'?p.experimental.id??null:null,
    predicted_model_loaded:p.predicted?.status==='ok',
    transcript_id:p.rna?.status==='ok'?p.rna.id??null:null,
    source_status:{pdb:p.experimental?.status??'unknown',alphafold:p.predicted?.status??'unknown',
      transcript:p.rna?.status??'unknown',variants:p.variants?.status??'unknown'},
    fetched_at:p.fetchedAt,source:'https://www.uniprot.org/uniprotkb/'+encodeURIComponent(p.id)+'/entry'
  };
}
function accessionBatch(text){
  const ids=[...new Set(text.toUpperCase().trim().split(/[\s,;،]+/))];
  if(ids.length>10||ids.some(id=>!/^(?:[OPQ][0-9][A-Z0-9]{3}[0-9]|[A-NR-Z][0-9](?:[A-Z][A-Z0-9]{2}[0-9]){1,2})$/.test(id)))return null;
  return ids;
}
function batchPanel(){
  const ar=lang==='ar';
  const input=el('textarea',{rows:2,dir:'ltr',placeholder:'P04637, P69905',autocomplete:'off'});
  const label=el('label',{},ar?'معرّفات UniProt عامة فقط، حتى ١٠ في الدفعة':'Public UniProt accessions only, up to 10 per batch',input);
  const run=el('button',{type:'button'},ar?'تحميل ومقارنة':'Load and compare');
  const status=el('p',{role:'status'});
  const panel=el('details',{class:'box'},el('summary',{},ar?'مقارنة عدة بروتينات بالمعرّف':'Compare proteins by accession'),label,run,status);
  run.onclick=async()=>{
    const ids=accessionBatch(input.value);
    if(!ids){status.textContent=ar?'راجع المعرّفات وعددها.':'Check the accession format and count.';return;}
    const bad=[],accepted=[];
    run.disabled=true;input.disabled=true;
    for(const id of ids){
      if(!panel.isConnected)return;
      status.textContent=id+' · '+(1+accepted.length+bad.length)+' / '+ids.length;
      const p=await request({id}).catch(()=>null);
      if(!panel.isConnected)return;
      if(p?.status==='limited'){bad.push(...ids.slice(accepted.length+bad.length));break;}
      if(p?.status!=='ok'||p.id!==id||!validCandidates([p])){bad.push(id);continue;}
      accepted.push(snapshotMetadata({...p,fetchedAt:new Date().toISOString()}));
    }
    for(const item of accepted)comparison.set(item.accession,item);
    const slot=document.getElementById('gp-comparison');
    if(slot)slot.replaceChildren(...[comparisonPanel(profile)].filter(Boolean));
    status.textContent=(ar?'تم التحميل ':'Loaded ')+accepted.length+'/'+ids.length+
      (bad.length?(ar?' · لم يتم التحقق من ':' · Unverified ')+bad.join(', '):'');
    run.disabled=false;input.disabled=false;
  };
  return panel;
}
function comparisonPanel(p) {
  if (!p && !comparison.size) return null;
  const ar=lang==='ar';
  const box=section(ar?'مقارنة السجلات':'Compare records');
  const action=(label,run)=>{
    const b=el('button',{type:'button'},label);
    b.onclick=run;
    return b;
  };
  const controls=el('div',{class:'links'});
  const list=el('div',{'aria-live':'polite'});
  append(box,[note(ar?'ثبّت سجلًا ثم ابحث عن آخر. تُمسح المقارنة عند إعادة تحميل الصفحة. غياب النتيجة لا ينفي وجودها في المصدر.':
    'Pin a record, then search for another. Reloading clears the list. Unavailable results may still exist at the source.'),controls,list]);
  function paint(){
    controls.replaceChildren();
    list.replaceChildren();
    if(p && !comparison.has(p.id)) controls.append(action(ar?'أضف للمقارنة':'Pin for comparison',()=>{
      comparison.set(p.id,snapshotMetadata(p));
      paint();
    }));
    if (!comparison.size) {box.hidden=!p;return;}
    controls.append(action(ar?'نزّل المقارنة JSON':'Download comparison JSON',()=>{
      const url=URL.createObjectURL(new Blob([JSON.stringify({format:'atlas-public-records/v1',records:[...comparison.values()]},null,2)],{type:'application/json'}));
      const a=el('a',{href:url,download:'atlas-records.json'});
      document.body.append(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),5000);
    }),action(ar?'مسح الكل':'Clear all',()=>{comparison.clear();paint();}));
    const wrap=el('div',{style:'overflow-x:auto',tabindex:'0',role:'region','aria-label':ar?'جدول المقارنة':'Comparison table'});
    const table=el('table',{style:'width:100%;text-align:start'});
    const header=el('tr');
    for(const label of (ar?['السجل','الجينات','الكائن','الطول (حمض أميني)','الكتلة (Da)','PDB','AlphaFold','RNA','الاختيار']:
      ['Record','Genes','Organism','Residues','Mass (Da)','PDB','AlphaFold','RNA','Selection'])) header.append(el('th',{scope:'col'},label));
    table.append(el('thead',{},header));
    const body=el('tbody');
    for(const r of comparison.values()){
      const row=el('tr',{},el('th',{scope:'row'},anchor(r.source,r.accession),' ',r.name));
      for(const v of [r.genes.join(', '),r.organism,r.length_aa,r.mass_da,r.experimental_id,
        r.predicted_model_loaded?(ar?'متاح':'Loaded'):null,r.transcript_id]) row.append(el('td',{},code(v||'—')));
      row.append(el('td',{},action((ar?'إزالة ':'Remove ')+r.accession,()=>{comparison.delete(r.accession);paint();})));
      body.append(row);
    }
    table.append(body);wrap.append(table);list.append(wrap);
  }
  paint();
  return box;
}

function proteinView(p){
  const heading=el('h2',{id:'protein-title',tabindex:'-1'},code(p.name));
  const seq=sequenceDisclosure(p);
  /* pI and GRAVY follow from the letters, so they are computed here from the
     canonical sequence with the same code the pasted-sequence analysis uses,
     and each names its method. */
  const props=typeof p.sequence==='string'&&p.sequence.length?proteinProperties(p.sequence):null;
  return el('section',{class:'profile-result','aria-labelledby':'protein-title'},heading,exportPanel(p),curatedPanel(p),el('div',{class:'meta'},el('span',{},up(p.id)),el('span',{class:'review-label'},val('reviewedSource')),el('span',{},code(p.genes.join(' / '))),el('span',{},val('taxa'),': ',code(p.organism)),el('span',{},val('residues'),': ',code(num(p.length))),el('span',{},val('mass'),': ',code(`${num(p.mass)} Da`)),
    props&&Number.isFinite(props.pI)?el('span',{},val('metaPi',{n:num(props.pI,2)})):null,props&&Number.isFinite(props.gravy)?el('span',{},val('metaGravy',{n:num(props.gravy,3)})):null,props&&props.covered<props.total?note(val('propsPartial',{n:num(props.covered),total:num(props.total)})):null),seq,
    p.experimental.status==='ok'||p.predicted.status==='ok'?controls():null,
    el('div',{class:'duo'},experimental(p.experimental),predicted(p.predicted,p.id)),
    p.experimental.status==='ok'&&p.predicted.status==='ok'?note(val('independent')):null,structures({structures:p.structures,drawnId:p.experimental?.id}),transcript(p.rna,p.id,{geneId:p.geneId,genes:p.genes}),variantsPanel(p.variants),createReferenceLinks(p.id,lang));
}
/* The coding-status scores, kept in one place so a baseline cannot be left
   behind on the next edit. Provenance: the Kaggle kernel
   minagayid/genopedia-coding-status-cnn-refseq-grch38, whose published
   checkpoint reproduced AUROC 0.849122 on a CPU re-run against the recorded
   0.8491287; k-mer (0.804) and length+GC (0.755) are the same split's baselines.
   The leaky split's 0.8815 is deliberately not here. */
const codingStatusScores={cnn:'0.840',kmer:'0.804',lengthGC:'0.755'};
function research(){
  const score=(label,value)=>el('div',{class:'research-score'},el('span',{},label),el('strong',{},code(value)));
  const table=el('div',{class:'research-scores'},el('p',{class:'research-caption'},val('tested')),
    score(val('classifier'),codingStatusScores.cnn),score(val('baseline'),codingStatusScores.kmer),score(val('researchBaselineLengthGC'),codingStatusScores.lengthGC));
  const checkpointLine=el('p',{class:'note'},val('researchCheckpoint'));
  const [before,after]=val('researchKernel').split('__KERNEL__');
  const kernel=anchor('https://www.kaggle.com/code/minagayid/genopedia-coding-status-cnn-refseq-grch38',code('minagayid/genopedia-coding-status-cnn-refseq-grch38'));
  const kernelLine=el('p',{class:'note'},before??'',kernel,after??'');
  const body=section(val('research'),note(val('researchInfo'),'muted'),table,checkpointLine,note(val('researchMethod')),kernelLine,note(val('researchNotUsed')),note(val('researchLicence')),note(val('limit')));
  body.classList.add('research');return body;
}
/* A run of Latin letters inside an Arabic sentence is drawn in its own direction
   unless it is isolated: the codes are one string and must read as one string. */
const isolate=text=>`\u2066${text}\u2069`;
function sequenceGuess(text){
  const raw=String(text??'').trim();
  if(!raw)return null;
  const cleaned=cleanSequence(raw),{sequence}=cleaned;
  if(raw.startsWith('>')||cleaned.multiple||cleaned.tooLarge)return 'localSequence';
  // Keep obvious short nucleotide-like text away from automatic name/provider lookup.
  // The explicit search-as-text button remains available for ambiguous names.
  if(sequence.length>=8&&sequence.length<20&&/^[ACGTUN\s]+$/i.test(raw))return 'localSequence';
  if(sequence.length<20)return null;
  const kind=detectKind(sequence).kind;
  if(['dna','rna','mixedAlphabet','ambiguousNucleotide','ambiguousBases','nucleotideMixed','nucleotide'].includes(kind))return kind;
  /* Names can be all protein letters too ("glyceraldehyde phosphate"), so a
     protein read needs length, and more of it when the input has spaces. */
  if(kind==='protein'&&sequence.length>=(/\s/.test(raw)?60:30))return kind;
  return null;
}
async function loadReference(){
  if(seq.ref)return seq.ref;
  seqRefPromise??=(async()=>{
    const response=await fetch(seqRefUrl,{cache:'force-cache'});
    if(!response.ok)throw new Error('reference');
    const bytes=await response.arrayBuffer();
    const head=new Uint8Array(bytes,0,2);
    const gzip=head[0]===0x1f&&head[1]===0x8b;
    let text;
    if(!gzip)text=new TextDecoder().decode(bytes);
    else if(typeof DecompressionStream==='function'){
      const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      text=await new Response(stream).text();
    }else throw new Error('decompress');
    const meta=await fetch(seqMetaUrl,{cache:'force-cache'}).then(r=>r.ok?r.json():null).catch(()=>null);
    return {index:buildIndex(text),meta};
  })();
  try{const loaded=await seqRefPromise;seq.ref=loaded.index;seq.meta=loaded.meta;}catch(error){seqRefPromise=null;throw error;}
  return seq.ref;
}
async function runAnalysis(){
  const ticket=++seqGeneration;
  const field=document.getElementById('seq-input');
  if(field)seq.text=field.value;
  const raw=seq.text,reading=seq.readAs;
  const {sequence,dropped,multiple,tooLarge}=cleanSequence(raw);
  seq.result=null;seq.dropped=dropped;
  const refuse=(phase)=>{seq.phase=phase;render('seq-input');};
  if(multiple){refuse('multiple');return;}
  if(tooLarge){refuse('tooLarge');return;}
  if(dropped){refuse('invalid');return;}
  /* A VCF is not a sequence in the box, so an empty box beside a loaded VCF is
     not "paste a sequence first": the reader already gave the page a file, and the
     answer they need is what the page can do with it. */
  if(!sequence){refuse(seq.vcf?'vcf':'empty');return;}
  if(reading==='auto'&&!raw.trim().startsWith('>')&&looksLikeText(raw)){refuse('textLike');return;}
  const kind=readKind(sequence,reading);
  if(kind.kind==='wrongAlphabet'){seq.wrong={readAs:kind.readAs,codes:kind.codes};refuse('wrongAlphabet');return;}
  if(kind.kind==='short'){seq.short={length:kind.length,minimum:kind.minimum,alphabet:kind.alphabet};refuse('short');return;}
  if(kind.kind==='invalid'||kind.kind==='empty'){refuse(kind.kind);return;}
  if(kind.kind==='mixedAlphabet'){refuse('mixedAlphabet');return;}
  if(kind.kind==='ambiguousNucleotide'||kind.kind==='ambiguousBases'){
    seq.ambiguous={length:kind.length,codes:kind.codes};refuse(kind.kind);return;
  }
  // Unsupported residue constants cannot justify a full-length property or a
  // reference match. Report coverage locally, without loading the index.
  if(kind.kind==='protein'){
    const props=proteinProperties(sequence);
    if(props&&props.covered!==props.total){
      seq.result={kind:'protein',length:sequence.length,props,match:null,skipped:'unsupported-residues',dropped};
      seq.phase='done';render('seq-result');return;
    }
  }
  seq.phase='loading';render('seq-status');
  const stillCurrent=()=>ticket===seqGeneration&&seq.text===raw&&seq.readAs===reading;
  try{
    await loadReference();
    if(!stillCurrent())return;
    seq.result={...analyseSequence({sequence,kind:kind.kind,ref:{index:seq.ref}}),assumed:kind.assumed,dropped};
  }catch{if(stillCurrent()){seq.phase='failed';seq.result=null;render('seq-status');}return;}
  if(!stillCurrent())return;
  seq.phase='done';render('seq-result');
}

function referenceLine(){
  if(!seq.meta)return null;
  return note(val('seqRef',{release:seq.meta.release,date:seq.meta.date,n:num(seq.meta.entries)}));
}
function matchesBlock(match,heading){
  const list=el('ul',{class:'seq-hits'},match.hits.map(hit=>el('li',{},up(hit.accession),' · ',val('seqMatchLine',{start:num(hit.start),end:num(hit.end)}))));
  return el('div',{},note(val('seqMatch',{n:num(match.count)})),list,
    match.capped||match.count>match.hits.length?note(val('seqMoreHits',{n:num(Math.max(0,match.count-match.hits.length))})):null);
}
function sequenceResult(r){
  const wrap=el('div',{class:'seq-out'});
  const kindText=r.kind==='ambiguousNucleotide'?val('seqKindAmbiguousNucleotide',{codes:(r.codes??[]).join(', '),n:num(r.length)})
    :r.kind==='nucleotide'?val('seqKindNucleotide',{n:num(r.length)})
    :r.kind==='protein'?val('seqKindProtein',{n:num(r.length)})
    :val(r.kind==='rna'?'seqKindRna':'seqKindDna',{n:num(r.length)});
  append(wrap,[el('p',{class:'seq-kind'},kindText),r.assumed?note(val('seqAssumed')):null,r.kind==='nucleotideMixed'?note(val('mixedNote')):null,r.dropped?note(val('seqKindInvalid',{n:num(r.dropped)})):null]);
  if(r.kind==='protein'&&r.props&&Number.isFinite(r.props.mass)){
    append(wrap,[el('h3',{},val('seqProps')),el('ul',{class:'seq-props'},
      el('li',{},val('seqMass',{n:num(Math.round(r.props.mass))})),
      el('li',{},val('seqPI',{n:num(r.props.pI,2)})),
      el('li',{},val('seqGravy',{n:num(r.props.gravy,3)})),
      el('li',{},val('seqAromatic',{n:num(r.props.aromaticity,3)}))),
      ]);
  }else if(r.kind==='protein'&&r.props){
    append(wrap,[note(val('propsPartial',{n:num(r.props.covered),total:num(r.props.total)}))]);
  }
  if(r.skipped){append(wrap,[note(val('seqAnalysisNotRun')),note(val('seqLimits'))]);return wrap;}
  if(r.kind!=='protein'&&r.kind!=='ambiguousNucleotide'){
    append(wrap,[el('p',{},val('seqOrfs')),
      el('ul',{class:'seq-frames'},(r.frames??[]).map(f=>el('li',{},val('seqOrfLine',{frame:f.frame,start:num(f.ntStart),end:num(f.ntEnd),n:num(f.peptide.length)}))))]);
  }
  if(r.kind==='protein'){
    append(wrap,[r.match.count?matchesBlock(r.match):null,
      r.match.count?null:[note(val('seqNoMatch',{n:num(seq.meta?.entries??0)})),note(val('seqNoMatchWhy'))]]);
  }else{
    const hits=r.searches??[];
    append(wrap,[hits.length?el('h3',{},val('seqMatch',{n:num(hits.reduce((sum,x)=>sum+x.match.count,0))})):null,
      ...hits.map(x=>el('div',{class:'seq-frame-hit'},el('p',{},val('seqOrfLine',{frame:x.frame,start:num(x.ntStart),end:num(x.ntEnd),n:num(x.length)})),matchesBlock(x.match))),
      hits.length?null:[note(val('seqNoMatch',{n:num(seq.meta?.entries??0)})),note(val('seqNoMatchWhy'))]]);
  }
  append(wrap,[note(val('seqLimits')),referenceLine()]);
  return wrap;
}
function sequencePanel(){
  const details=el('details',{class:'seq-analyse',id:'seq-panel'},el('summary',{},val('seqTitle')));
  if(seq.open)details.setAttribute('open','');
  details.ontoggle=()=>{seq.open=details.open;};
  const label=el('label',{for:'seq-input',class:'seq-label'},val('seqLabel'));
  const field=el('textarea',{id:'seq-input',rows:'4',dir:'ltr',spellcheck:'false','aria-describedby':'seq-intro',placeholder:val('seqPlaceholder')});
  field.value=seq.text;
  field.oninput=()=>{
    seqGeneration++;seq.text=field.value;seq.phase='idle';seq.result=null;
    Object.assign(seq,{records:null,recordIndex:0,fileMessage:'',fileInfo:null});
    const oldChooser=document.getElementById('seq-record');if(oldChooser){oldChooser.hidden=true;oldChooser.replaceChildren();}
    const oldFileStatus=document.getElementById('seq-file-status');if(oldFileStatus)oldFileStatus.textContent='';
    const resultNode=document.getElementById('seq-result');if(resultNode)resultNode.replaceChildren();
    const statusNode=document.getElementById('seq-status');if(statusNode)statusNode.textContent='';
  };
  const run=el('button',{id:'seq-run',type:'button'},val('seqRun'));
  run.onclick=()=>{void runAnalysis();};
  /* The letters alone cannot tell a degenerate primer from a peptide, so the page
     asks once, next to the button that runs it, and keeps the guess as the answer
     when nobody has chosen. */
  const readAs=el('select',{id:'seq-read-as',class:'seq-read-as','aria-label':val('readAs')},
    el('option',{value:'auto'},val('readAsAuto')),
    el('option',{value:'dna'},val('readAsDna')),
    el('option',{value:'rna'},val('readAsRna')),
    el('option',{value:'protein'},val('readAsProtein')));
  readAs.value=seq.readAs||'auto';
  readAs.onchange=()=>{
    seq.readAs=readAs.value;
    if(seq.text)void runAnalysis();
  };
  /* A localized native button opens the existing local file chooser once,
     without relying on a visually clipped input for keyboard focus. */
  const fileInput=el('input',{type:'file',id:'seq-analysis-file',accept:'.fasta,.fa,.fna,.faa,.vcf,text/plain','aria-label':fileCopy(lang,'pick'),tabindex:'-1'});
  fileInput.hidden=true;fileInput.style.cssText='display:none';
  const fileButton=el('button',{class:'seq-file-btn',id:'seq-analysis-pick',type:'button'},fileCopy(lang,'pick'));
  fileButton.style.cssText='display:inline-flex;align-items:center;min-height:44px;padding:0 12px;border:1px solid currentColor;border-radius:6px;font-weight:600';
  fileButton.onfocus=()=>{fileButton.style.outline='2px solid currentColor';fileButton.style.outlineOffset='3px';};
  fileButton.onblur=()=>{fileButton.style.outline='';fileButton.style.outlineOffset='';};
  fileButton.onclick=()=>fileInput.click();
  const fileLabel=el('div',{class:'seq-file'},fileInput,fileButton);
  fileLabel.style.cssText='display:inline-flex;align-items:center;gap:8px;margin-block:6px';
  /* The file's own line and the record chooser live in the page state, not only in
     the nodes built here: a render rebuilds this panel, and a message written to a
     node that is about to be replaced is a message nobody sees. */
  const fileStatus=el('p',{id:'seq-file-status',class:'note',role:'status'},seq.fileInfo?fastaStatus(lang,{...seq.fileInfo,index:seq.recordIndex}):seq.fileMessage||'');
  const chooser=el('select',{id:'seq-record',class:'seq-record','aria-label':val('seqRecordLabel')});
  if(Array.isArray(seq.records)&&seq.records.length>1){
    chooser.replaceChildren(...seq.records.map((r,i)=>el('option',{value:String(i)},`${i+1}. ${r.header.slice(0,60)} · ${r.length}`)));
    chooser.value=String(seq.recordIndex??0);
  }else chooser.hidden=true;
  chooser.onchange=()=>{
    const picked=seq.records?.[Number(chooser.value)];
    if(!picked)return;
    seq.recordIndex=Number(chooser.value);
    if(seq.fileInfo){seq.fileMessage=fastaStatus(lang,{...seq.fileInfo,index:seq.recordIndex});fileStatus.textContent=seq.fileMessage;}
    seq.text=picked.sequence;field.value=picked.sequence;
    void runAnalysis();
  };
  wireFileInput({document,input:fileInput,lang,
    /* A new file clears the last one's answer before anything is said about it,
       so a protein card cannot sit under a variant note. */
    onClear:()=>{
      seqGeneration++;
      clearPreviousResult({seq,field,document});
      seq.records=null;seq.recordIndex=0;seq.fileMessage='';seq.vcf=null;seq.fileInfo=null;
      const sel=document.getElementById('seq-record');if(sel){sel.hidden=true;sel.replaceChildren();}
      const fs2=document.getElementById('seq-file-status');if(fs2)fs2.textContent='';
      return seqGeneration;
    },
    isCurrent:ticket=>ticket===seqGeneration,
    onMessage:(text)=>{
      seq.fileMessage=text;
      const node=document.getElementById('seq-file-status');
      if(node)node.textContent=text;
    },
    onSequence:(got)=>{
      /* Every record in the file is read; the page says which one it is analysing
         and lets the reader pick another, instead of silently keeping the first. */
      seq.records=Array.isArray(got.records)?got.records:null;seq.vcf=null;
      seq.recordIndex=got.index??0;
      seq.fileInfo=got.format==='fasta'?{count:got.count,length:got.records[0].length,name:got.sourceName,truncated:got.truncated}:null;
      seq.text=got.sequence;field.value=got.sequence;
      render('seq-input');
      void runAnalysis();
    },
    /* A VCF is read and counted, and then the page has to say what it is not
       doing. Silence here reads as success: the count arrives, the reader waits
       for a result that is never coming. */
    onVcf:(got)=>{
      seq.vcf=got&&typeof got==='object'?got:null;
      seq.phase='vcf';seq.result=null;seq.dropped=0;
      render('seq-input');
    }});
  const status=el('p',{id:'seq-status',class:'note',role:'status',tabindex:'-1'});
  if(seq.phase==='textLike'){
    status.replaceChildren(note(val('seqLooksLikeText'),'muted'),(()=>{const b=el('button',{type:'button'},val('seqForce'));b.onclick=()=>{void search(query,true,true);};return b;})());
  }else if(seq.phase==='loading')status.textContent=val('seqLoading',{mb:'6.6'});
  else if(seq.phase==='failed')status.textContent=val('seqRefFailed');
  else if(seq.phase==='empty')status.textContent=val('seqEmpty');
  else if(seq.phase==='short')status.textContent=val('seqKindShort',{n:num(seq.short?.length??0),min:num(seq.short?.minimum??20)});
  else if(seq.phase==='invalid')status.textContent=val('seqKindInvalid',{n:num(seq.dropped??0)});
  else if(seq.phase==='ambiguousNucleotide')status.textContent=val('seqMoleculeUncertain');
  else if(seq.phase==='ambiguousBases')status.textContent=val('seqAmbiguousBases',{codes:isolate((seq.ambiguous?.codes??[]).join(', '))});
  else if(seq.phase==='mixedAlphabet')status.textContent=val('mixedNote');
  else if(seq.phase==='multiple')status.textContent=val('seqMultiplePasted');
  else if(seq.phase==='tooLarge')status.textContent=val('seqTooLarge');
  else if(seq.phase==='wrongAlphabet')status.textContent=val('wrongAlphabet',{alphabet:val(seq.wrong?.readAs==='protein'?'readAsProtein':seq.wrong?.readAs==='rna'?'readAsRna':'readAsDna'),n:isolate(seq.wrong?.codes??'')});
  /* The sentence goes in the result area as well as the status line: a status line
     is a moment, and pressing Analyse replaced the explanation with "paste a
     sequence first" - the register read that as the fix not being there at all. */
  const out=el('div',{id:'seq-result',tabindex:'-1'},seq.result?sequenceResult(seq.result)
    :seq.phase==='vcf'?el('p',{class:'note',id:'seq-vcf-refusal'},val('vcfNotAnalysed')):null);
  return append(details,[el('p',{class:'note',id:'seq-intro'},val('seqIntro')),fileLabel,fileStatus,chooser,label,field,el('div',{class:'seq-actions'},el('label',{class:'seq-read-as-label',for:'seq-read-as'},val('readAs')),readAs,run),status,out]);
}
function propertyTermLine(term){
  const link=/^GO:\d{7}$/.test(term.id)?anchor(`https://www.ebi.ac.uk/QuickGO/term/${term.id}`,code(term.id)):code(term.id);
  const line=el('p',{class:'property-term'},el('strong',{},term.name),' · ',link,term.aspect?` · ${term.aspect}`:null);
  const alternatives=Array.isArray(term.alternatives)?term.alternatives.filter(a=>a&&a.name):[];
  if(!alternatives.length)return line;
  const row=el('div',{class:'term-alternatives'},el('span',{class:'note'},val('propClosest')),alternatives.map(a=>{
    const button=el('button',{type:'button'},a.name);
    button.onclick=()=>{void search(a.name);};
    return button;
  }));
  return [line,row];
}
function propertySection(){
  if(property.phase==='idle')return null;
  const data=property.data;
  if(data?.status==='limited'){
    const retry=el('button',{type:'button',id:'property-retry'},val('retry'));
    retry.onclick=()=>{void retryProperty();};
    return section(val('propTitle'),readout('limited',data),retry);
  }
  /* Four different answers, four different sentences: refused as invalid, timed
     out, never reached, or no hits. Only the last one is a no-match. */
  if(data?.status==='invalid')return section(val('propTitle'),note(val('propInvalid')));
  if(data?.status==='timeout')return section(val('propTitle'),note(val('propTimeout')));
  if(data?.status==='network')return section(val('propTitle'),note(val('propNetwork')));
  if(!data||data.status==='failed'||data.status==='unavailable')return section(val('propTitle'),note(val('propFailed')));
  if(data.status==='noTerm'){
    const closest=Array.isArray(data.alternatives)?data.alternatives.filter(a=>a&&a.name):[];
    if(!closest.length)return section(val('propTitle'),note(val('propNoTerm')));
    const row=el('div',{class:'term-alternatives'},el('span',{class:'note'},val('propClosest')),closest.map(a=>{
      const button=el('button',{type:'button'},a.name);
      button.onclick=()=>{void search(a.name);};
      return button;
    }));
    return section(val('propTitle'),note(val('propNoTerm')),row);
  }
  if(data.status==='none')return section(val('filterTitle'),note(val('propNoFilter')));
  const term=data.term;
  if(data.status==='noAnnotation')return section(val('propTitle'),propertyTermLine(term),note(val('propNone',{term:term.name,id:term.id})));
  if(data.status!=='ok'||!Array.isArray(data.candidates))return section(val('propTitle'),note(val('propFailed')));
  const count=Number.isSafeInteger(data.total)
    ?val(term?'propCount':'filterCount',{n:num(data.candidates.length),total:num(data.total)})
    :val(term?'propCountUnknown':'filterCountUnknown',{n:num(data.candidates.length)});
  const rows=data.candidates.map(c=>{
    const button=el('button',{type:'button',class:'property-row',id:`prop-result-${c.id}`},
      el('span',{class:'property-name'},code(c.name)),
      el('span',{},code([c.id,...c.genes,c.organism].join(' · '))),
      (c.annotations??[]).map(a=>el('span',{class:'property-annotation'},`${a.term} (${a.id})`,a.evidence?` · ${val('propEvidence',{code:a.evidence})}`:'')));
    button.onclick=()=>{void select(c.id);};
    return el('li',{},button);
  });
  const more=data.nextCursor?el('button',{type:'button',id:'property-more','aria-disabled':propMore==='loading'?'true':null},val(propMore==='loading'?'loading':propMore==='idle'?'propMore':'retry')):null;
  if(more)more.onclick=()=>{void showMoreProperty();};
  const title=term?val('propTitle'):val('filterTitle');
  return section(title,term?propertyTermLine(term):null,note(count),el('ul',{class:'property-hits'},rows),more,note(term?val('propIntro'):val('filterIntro')),term?note(val('propLimit')):null);
}
async function retryProperty(){
  const params=property.params;
  if(!params||property.phase==='loading')return;
  const turn=generation,propertyTurn=++propertyGeneration;
  property={phase:'loading',data:null,params};propMore='idle';render('property-hits');
  let data;try{data=await request(params);}catch{data={status:'failed'};}
  if(turn!==generation||propertyTurn!==propertyGeneration)return;
  property={phase:data.status??'failed',data,params};propMore='idle';render('property-hits');
}
async function showMoreProperty(){
  const source=property,data=source.data,cursor=data?.nextCursor;
  if(!cursor||propMore==='loading')return;
  const turn=generation,propertyTurn=propertyGeneration;
  propMore='loading';render('property-more');
  let next;try{next=await request({...source.params,cursor});}catch{next={status:'failed'};}
  if(turn!==generation||propertyTurn!==propertyGeneration||source!==property)return;
  if(next.status!=='ok'||!Array.isArray(next.candidates)){propMore=next.status==='limited'?'limited':'failed';render('property-more');return;}
  const seen=new Set(data.candidates.map(c=>c.id)),used=new Set([...(source.usedCursors??[]),cursor]);
  const fresh=next.candidates.filter(c=>{if(seen.has(c.id))return false;seen.add(c.id);return true;});
  property={phase:'ok',data:{...data,candidates:[...data.candidates,...fresh],nextCursor:used.has(next.nextCursor)?null:next.nextCursor},params:source.params,usedCursors:[...used]};
  propMore='idle';render(fresh.length?'prop-result-'+fresh[0].id:'property-more');
}
function filterPanel(){
  const details=el('details',{class:'seq-analyse prop-filter',id:'prop-panel'},el('summary',{},val('filterTitle')));
  if(filter.open)details.setAttribute('open','');
  details.ontoggle=()=>{filter.open=details.open;};
  const field=(id,label,attrs={})=>{
    const input=el('input',{id,type:'text',inputmode:attrs.inputmode??'text',autocomplete:'off',value:filter[attrs.key]??''});
    input.oninput=()=>{filter[attrs.key]=input.value;};
    return el('label',{class:'filter-field',for:id},el('span',{},label),input);
  };
  const grid=el('div',{class:'filter-grid'},
    field('prop-phrase',val('filterPhrase'),{key:'phrase'}),
    field('prop-location',val('filterLocation'),{key:'location'}),
    field('prop-length-min',val('filterLengthMin'),{key:'lengthMin',inputmode:'numeric'}),
    field('prop-length-max',val('filterLengthMax'),{key:'lengthMax',inputmode:'numeric'}),
    field('prop-mass-min',val('filterMassMin'),{key:'massMin',inputmode:'numeric'}),
    field('prop-mass-max',val('filterMassMax'),{key:'massMax',inputmode:'numeric'}));
  const run=el('button',{id:'prop-run',type:'button'},val('filterRun'));
  run.onclick=()=>{void runFilter();};
  const status=el('p',{id:'prop-status',class:'note',role:'status',tabindex:'-1'});
  if(filter.phase==='loading')status.textContent=val('loading');
  else if(filter.phase==='empty')status.textContent=val('filterEmpty');
  else if(filter.phase==='bounds')status.textContent=val('filterBounds');
  return append(details,[note(val('filterIntro')),grid,el('div',{class:'seq-actions'},run),status,note(val('filterCannot'))]);
}
async function runFilter(){
  const propertyTurn=++propertyGeneration;
  property={phase:'idle',data:null,params:null};propMore='idle';
  for(const [id,key] of [['prop-phrase','phrase'],['prop-location','location'],['prop-length-min','lengthMin'],['prop-length-max','lengthMax'],['prop-mass-min','massMin'],['prop-mass-max','massMax']]){
    const field=document.getElementById(id);if(field)filter[key]=field.value.trim();
  }
  const params={};
  if(filter.phrase)params.property=filter.phrase;
  for(const key of ['lengthMin','lengthMax','massMin','massMax'])if(filter[key])params[key]=filter[key];
  if(filter.location)params.location=filter.location;
  if(!Object.keys(params).length){filter.phase='empty';render('prop-run');return;}
  /* A minimum above its maximum is refused here, before any provider is asked: the
     answer is about the bounds the reader typed, not about an annotation source,
     and the page must not clear a profile or keep an old search id to say it. */
  const boundValue=k=>{const v=Number(filter[k]);return filter[k]!==''&&Number.isFinite(v)?v:null;};
  const reversed=[['lengthMin','lengthMax'],['massMin','massMax']].find(([lo,hi])=>{const a=boundValue(lo),b=boundValue(hi);return a!==null&&b!==null&&a>b;});
  if(reversed){filter.phase='bounds';render('prop-run');return;}
  const turn=++generation;
  filter.phase='loading';property={phase:'idle',data:null,params};propMore='idle';
  phase='idle';result=null;profile=null;selected='';query='';updateURL();render('prop-status');
  let data;try{data=await request(params);}catch{data={status:'failed'};}
  if(turn!==generation||propertyTurn!==propertyGeneration)return;
  property={phase:data.status??'failed',data,params};filter.phase='done';
  render('property-hits');
}
function render(focus){
  const prior=activeInput();
  const active=document.activeElement;
  const retainedId=main.contains(active)?active.id:null;
  const selection=prior&&active===prior?[prior.selectionStart,prior.selectionEnd,prior.selectionDirection]:null;
  document.documentElement.lang=lang;document.documentElement.dir=lang==='ar'?'rtl':'ltr';
  document.title=`${profile?.name??val('title')} · GenoPedia`;
  const language=el('select',{id:'lang'},Object.entries(languages).map(([key,label])=>el('option',{value:key,lang:key,selected:key===lang?'':null},label)));
  language.onchange=()=>{query=document.querySelector('#q').value;lang=language.value;updateURL();render('lang');};
  const input=el('input',{id:'q',type:'search',name:'q',placeholder:val(lang==='ar'?'arabicExample':'example'),value:prior?.value??query,required:'',autocomplete:'off',dir:'auto'});
  const include=el('input',{id:'include-unreviewed',type:'checkbox',checked:scope==='all'?'':null});
  include.onchange=()=>{
    scope=include.checked?'all':'reviewed';
    if(input.value.trim()||phase!=='idle')void search(input.value,false);
  };
  const form=el('form',{class:'search'},el('label',{for:'q'},val('searchLabel')),
    el('div',{class:'search-row'},input,el('button',{type:'submit'},val('submit'))),
    el('label',{for:'include-unreviewed',class:'scope-switch'},include,val('includeUnreviewed')),
    note(val('scopeHelp')),
    /* The limit is declared before anyone waits on it: a page that only names its
       timeout when it fires leaves the reader guessing whether it is still working. */
    note(val('requestLimit')),
    lang==='ar'?note(val('arabicHint')):null);
  form.onsubmit=e=>{e.preventDefault();void search(input.value);};
  const status=el('div',{class:'lookup-status',role:'status'});
  if(phase==='loading')append(status,[note(val('loading'),'muted')]);
  else if(phase==='outOfScope'){
    const annotated=property.data?.status==='ok'&&property.data.term;
    const text=annotated?'propNoNameMatch':scope==='all'?'outsideAll':unreviewedStatus==='hasMatches'?'widerFound':unreviewedStatus==='unavailable'?'widerUnknown':'outside';
    const widen=scope==='reviewed'&&['hasMatches','unavailable'].includes(unreviewedStatus)?el('button',{id:'widen-scope',type:'button'},val('widenScope')):null;
    if(widen)widen.onclick=()=>{scope='all';void search(query);};
    append(status,[note(val(text,annotated?{n:num(property.data.total??property.data.candidates.length),term:property.data.term.name}:{}),'muted'),widen,annotated?null:(query?uniSearch(mapping??query):null)]);
  }else if(phase==='sequenceInput'||phase==='textLike'){
    const force=el('button',{type:'button',id:'force-search'},val('seqForce'));
    force.onclick=()=>{void search(query,true,true);};
    append(status,[note(val(phase==='textLike'?'seqLooksLikeText':'seqRedirect'),'muted'),force]);
  }else if(!['idle','choose','profile'].includes(phase)){
    const retry=['failed','limited','timeout','network'].includes(phase)?el('button',{type:'button'},val('retry')):null;
    if(retry){
      const target=failedLookupId, term=query, retryTurn=generation;
      retry.onclick=()=>{
        if(generation!==retryTurn)return;
        if(target)void select(target);else void search(term);
      };
    }
    append(status,[note(val(phase),'muted'),retry]);
  }

  const choose=phase==='choose'&&result?el('section',{class:'choices','aria-labelledby':'choices'},el('h2',{id:'choices',tabindex:'-1'},val('choose')),
    el('p',{id:'page-status',tabindex:'-1',role:'status',class:'note'},Number.isSafeInteger(result.total)?val('resultCount',{n:num(result.candidates.length),total:num(result.total)}):val('resultCountUnknown',{n:num(result.candidates.length)})),
    result.candidates.map(choice),
    ['failed','limited'].includes(morePhase)?el('p',{role:'status',class:'note'},val(morePhase==='limited'?'limited':'moreFailed')):null,
    result.nextCursor?el('button',{id:'more-results',type:'button','aria-disabled':morePhase==='loading'?'true':null},val(morePhase==='loading'?'loading':morePhase==='idle'?'showMore':'retry')):result.total>result.candidates.length?[note(val('moreEnd')),uniSearch(result.query)]:null):null;
  if(choose?.querySelector('#more-results'))choose.querySelector('#more-results').onclick=()=>{void showMore();};
  const content=document.createDocumentFragment();
  append(content,[embedded?null:el('div',{class:'gp-top'},el('span',{class:'brand'},'GenoPedia'),' ',el('label',{for:'lang',class:'label gp-language'},el('span',{},val('language')),language)),
    el('header',{class:'gp-hero'},el('p',{class:'kicker'},val('eyebrow')),el('h1',{},val('title')),el('p',{class:'intro muted'},val('intro')),el('p',{id:'coverage',class:'coverage'},coverage===null?'':coverage===false?val('coverageFail'):val('coverage',{n:num(coverage)}))),
    form,note(val('searchNotice')),note(val('recordEntryNotice')),note(val('sourceLanguageNotice')),status,mapping?el('p',{class:'note',id:'mapped-query'},val('mappedQuery'),' ',code(mapping)):null,sequencePanel(),createSequenceTools(lang),filterPanel(),choose,propertySection(),batchPanel(),el('div',{id:'gp-comparison'},comparisonPanel(profile)),profile?[note(val('recordNotice')),proteinView(profile)]:null,research(),createDataRights(lang)]);
  main.replaceChildren(content);
  draw();
  paintTranscript3d();
  // Search responses rerender the complete panel. Preserve the current draft
  // and the user's active control unless the action explicitly moves focus.
  const target=(focus&&document.getElementById(focus))||(retainedId&&document.getElementById(retainedId));
  if(target){
    target.focus();
    if(target===input&&selection&&selection[0]!==null)input.setSelectionRange(...selection);
  }
}
if(legacyLocale){
  const target=new URL(legacyLocale.href);if(initial)target.searchParams.set('protein',initial);location.replace(target.href);
}else{
  render();
  request({coverage:1}).then(c=>{coverage=c.status==='ok'&&Number.isSafeInteger(c.human)?c.human:false;}).catch(()=>{coverage=false;}).finally(()=>{document.querySelector('#coverage').textContent=coverage===false?val('coverageFail'):val('coverage',{n:num(coverage)});});
  if(initial)void search(initial,false);
}
