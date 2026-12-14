'use strict';
const modes = {
 develop:{title:'Develop My Invention',guide:'Start from a mechanism you already have. Name who it helps and what makes it different.',premise:'Idea and mechanism',first:'Existing approaches',second:'Unknowns and tradeoffs',sample:['Dust-resistant panel mount','A removable bracket places an ordinary solar panel at a maintenance-friendly tilt.','Sloped racks and manual cleaning.','Check whether the angle affects yield or ease of access.','Compare dust accumulation on two identical mock panels.','No improvement over the ordinary mount.']},
 discover:{title:'Discover an Innovation',guide:'Start from a bottleneck. Map current options and write a candidate hypothesis.',premise:'Problem and who encounters it',first:'Current solutions and gaps',second:'Candidate hypothesis',sample:['Keep indoor rooms cooler','Small community rooms overheat on sunny afternoons.','Blinds reduce glare but do not always reduce heat gain.','Test whether removable exterior shading performs better than indoor blinds.','Compare two identical room models with the same light exposure.','No measurable difference with the same indoor airflow.']}
};
const allowedTopics=new Set(['solar panel soiling','passive cooling buildings','recycled paper packaging']);
const fields=['name','premise','first','second','test','stop'];
const STORE='innovator-reconstructed-preview-v1';
const el=id=>document.getElementById(id);
let mode='develop', dossierId=null, evidence=[], saved={}, results=[], sourceStates=[], searching=false;
let dossierMessage=[], researchMessage=[];
const sources=['Crossref','Europe PMC'];
function setMessage(target, message, suffix=''){
 const parts=[message,suffix];if(target==='dossierStatus')dossierMessage=parts;else researchMessage=parts;
 renderStatuses();
}
function renderStatuses(){
 const [message='',suffix='']=dossierMessage;
 el('dossierStatus').textContent=(message?tx(message):'')+suffix;
 const [research='',tail='']=researchMessage;
 const counts=sourceStates.map(({ok,n,state},i)=>sources[i]+': '+(ok?n+' '+tx('records'):tx(state==='timeout'?'Timed out':'unavailable'))).join(' · ');
 const usable=sourceStates.some(({ok})=>ok);
 const papers=usable?tx('Unique papers')+': '+results.length+' · '+tx('Visible papers')+': '+shownResults().length:'';
 el('researchStatus').textContent=searching?tx('Searching public indexes…'):[counts,papers,research?tx(research)+tail:(!results.length&&usable?tx('No usable records returned.'):'')].filter(Boolean).join(' · ');
}
function syncAttachButtons(){
 shownResults().forEach((p,i)=>{
  const b=el('attach-'+i);if(!b)return;
  const has=evidence.some(x=>includesSources(x,p));
  b.textContent=tx(has?'Attached':'Attach');
  b.setAttribute('aria-disabled',String(has));
 });
}
function renderResults(){
 renderList('results',shownResults(),(row,p,i)=>{
  addPaper(row,p);
  row.append(option('attach-'+i,'Attach',()=>{
   if(evidence.some(x=>includesSources(x,p)))return;
   evidence=groupPapers([...evidence,p]);renderEvidence();setMessage('researchStatus','Attached: ',p.title);
  }));
 });
 syncAttachButtons();
}
function readStore(){try{const raw=JSON.parse(localStorage.getItem(STORE)||'{}');return raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{}}catch{return {}}}
const doiPattern=/^10\.\d{4,9}\/[\w.()\/:;+%_-]+$/i;
function normalizeDoi(id){return typeof id==='string'&&id.length<=450&&doiPattern.test(id.trim())?id.trim().toLowerCase():null}
function safeUrl(source,id){
 if(source==='Crossref'&&normalizeDoi(id))return 'https://doi.org/'+id.split('/').map(encodeURIComponent).join('/');
 if(source==='Europe PMC'&&/^\d{1,18}$/.test(id))return 'https://europepmc.org/article/MED/'+id;
 return null;
}
function sourceLink(source,id){
 id=source==='Crossref'?normalizeDoi(id):String(id??'');
 const url=safeUrl(source,id);return url?{source,id,url}:null;
}
function validDay(value){
 if(typeof value!=='string'||!/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value))return null;
 const d=new Date(value+'T00:00:00.000Z');
 return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value?value:null;
}
function crossrefDay(parts){
 if(!Array.isArray(parts)||parts.length!==3||!parts.every(Number.isInteger))return null;
 return validDay(parts.map((part,i)=>String(part).padStart(i===0?4:2,'0')).join('-'));
}
function filterPapers(rows,title='',cutoff=''){
 const word=title.trim().toLowerCase();
 return rows.filter(p=>(!word||p.title.toLowerCase().includes(word))&&(!cutoff||
   (validDay(cutoff)&&!p.dateConflict&&validDay(p.publicationDate)&&p.publicationDate<=cutoff)));
}
function shownResults(){return filterPapers(results,el('result-title').value,el('result-cutoff').value)}
function buildPatentQuery({phrase='',publication='',ipc='',cutoff=''}={}){
 phrase=phrase.trim().replace(/\s+/g,' ');
 publication=publication.trim().replace(/ +/g,'').toUpperCase();
 ipc=ipc.trim().replace(/ +/g,'').toUpperCase();
 if((!phrase&&!publication&&!ipc)||
    (phrase&&(phrase.length>100||!/^[\p{L}\p{N}][\p{L}\p{N}\p{M} -]*$/u.test(phrase)))||
    (publication&&!/^[A-Z]{2}\d{3,16}(?:[A-Z]\d{0,2})?$/.test(publication))||
    (ipc&&!/^[A-H]\d{2}[A-Z]\d{1,4}\/\d{2,6}$/.test(ipc))||
    (cutoff&&!validDay(cutoff)))return null;
 const clauses=[];
 if(phrase)clauses.push('ta="'+phrase+'"');
 if(publication)clauses.push('pn='+publication);
 if(ipc)clauses.push('ipc='+ipc);
 if(cutoff)clauses.push('pd <= '+cutoff.replaceAll('-',''));
 return clauses.join(' AND ');
}
function paper(source,id,title,year,reportedDoi=null,publicationDate=null){
 const link=sourceLink(source,id);if(!link||typeof title!=='string'||!title.trim())return null;
 const doi=source==='Crossref'?link.id:normalizeDoi(reportedDoi);
 return {...link,doi,title:title.trim().slice(0,450),year:/^\d{4}$/.test(String(year))?String(year):'',publicationDate:validDay(publicationDate),dateConflict:false,sources:[link]};
}
function sameWork(a,b){
 // Prefer verified DOI equality. Conflicting known DOIs are never merged.
 if(a.doi&&b.doi)return a.doi===b.doi;
 return a.sources.some(x=>b.sources.some(y=>x.url===y.url));
}
function includesSources(a,b){
 return sameWork(a,b)&&b.sources.every(x=>a.sources.some(y=>y.url===x.url));
}
function mergePaper(a,b){
 const map=new Map([...a.sources,...b.sources].map(x=>[x.url,x]));
 const conflict=Boolean(a.dateConflict||b.dateConflict||(a.publicationDate&&b.publicationDate&&a.publicationDate!==b.publicationDate));
 return {...a,doi:a.doi||b.doi,publicationDate:conflict?null:(a.publicationDate||b.publicationDate||null),dateConflict:conflict,sources:[...map.values()]};
}
function groupPapers(papers){
 const known=new Map(),unknown=new Map();
 for(const [index,record] of papers.entries()){
  if(!record)continue;
  const map=record.doi?known:unknown,key=record.doi||record.url;
  const prior=map.get(key);
  map.set(key,{index:prior?.index??index,paper:prior?mergePaper(prior.paper,record):record});
 }
 const byUrl=new Map();
 for(const entry of known.values()){
  for(const {url} of entry.paper.sources){
   if(!byUrl.has(url))byUrl.set(url,[]);
   byUrl.get(url).push(entry);
  }
 }
 const separate=[];
 for(const [url,entry] of unknown){
  const matches=byUrl.get(url);
  // A legacy same-PMID record can join exactly one DOI; ambiguous links cannot bridge.
  if(matches?.length!==1){separate.push(entry);continue;}
  const match=matches[0];
  match.paper=match.index<=entry.index?mergePaper(match.paper,entry.paper):mergePaper(entry.paper,match.paper);
  match.index=Math.min(match.index,entry.index);
 }
 return [...known.values(),...separate].sort((a,b)=>a.index-b.index).map(x=>x.paper);
}
function fromSaved(p){
 if(!p||typeof p!=='object')return null;
 const primary=paper(p.source,p.id,p.title,p.year,p.doi,p.publicationDate);
 if(primary&&p.dateConflict===true){primary.publicationDate=null;primary.dateConflict=true;}
 if(!primary||!Array.isArray(p.sources)||!primary.doi)return primary;
 return p.sources.slice(0,10).reduce((result,item)=>{
  const link=item&&sourceLink(item.source,item.id);
  if(!link||(link.source==='Crossref'&&link.id!==primary.doi))return result;
  return mergePaper(result,{doi:primary.doi,sources:[link]});
 },primary);
}
function option(id,text,fn){const b=document.createElement('button');b.type='button';b.id=id;b.textContent=tx(text);b.addEventListener('click',fn);return b}
function displayMode(next,reset){
 mode=next;const m=modes[mode];
 ['develop','discover'].forEach(x=>el(x).setAttribute('aria-pressed',String(x===mode)));
 el('workflow').textContent=tx(m.title);el('modeGuide').textContent=tx(m.guide);el('premiseLabel').textContent=tx(m.premise);
 el('firstLabel').firstChild.nodeValue=tx(m.first);el('secondLabel').firstChild.nodeValue=tx(m.second);
 if(reset){dossierId=null;evidence=[];fields.forEach(x=>el(x).value='');renderEvidence();setMessage('researchStatus','');setMessage('dossierStatus','New dossier.');}
}
function snapshot(){return {version:1,id:dossierId,mode,evidence:[...evidence],fields:Object.fromEntries(fields.map(x=>[x,el(x).value.trim()])),updatedAt:new Date().toISOString()}}
function renderList(target,items,format){
 const node=el(target);node.replaceChildren();
 items.forEach((item,i)=>{const row=document.createElement('li');format(row,item,i);node.append(row)});
}
function addPaper(row,record){
 const a=document.createElement('a');a.href=record.url;a.target='_blank';a.rel='noopener noreferrer';a.textContent=record.title;row.append(a);
 const details=document.createElement('small');
 record.sources.forEach(({source,url},i)=>{
  if(i)details.append(' · ');
  if(record.sources.length===1){details.append(source);return;}
  const link=document.createElement('a');link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.textContent=source;details.append(link);
 });
 details.append(' · '+(record.publicationDate||tx('Date not verified to the day')));
 row.append(details);
}
function renderEvidence(){renderList('evidence',evidence,(row,p,i)=>{addPaper(row,p);row.append(option('remove-'+i,'Remove',()=>{
 evidence.splice(i,1);renderEvidence();setMessage('researchStatus','');
 const next=el('remove-'+Math.min(i,evidence.length-1))||el('results').querySelector('button')||el('sample');
 next.focus();
}))});el('evidence-plan').hidden=evidence.length===0;syncAttachButtons();renderBrief()}
function renderSaved(){renderList('saved',Object.values(saved).filter(o=>o&&Object.hasOwn(modes,o.mode)&&o.fields&&o.id).sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt))), (row,d,i)=>{
 row.append(option('load-'+i,String(d.fields.name||tx('Untitled')).slice(0,160),()=>{
  displayMode(d.mode,false);dossierId=d.id;evidence=Array.isArray(d.evidence)?groupPapers(d.evidence.map(fromSaved)):[];
  fields.forEach(x=>el(x).value=String(d.fields[x]??'').slice(0,2500));renderEvidence();setMessage('researchStatus','');setMessage('dossierStatus','Reopened from this browser.');el('workflow').scrollIntoView();
 }));
 row.append(' · '+tx(modes[d.mode].title));
})}
async function getJSON(url){const r=await fetch(url,{signal:AbortSignal.timeout(8000),credentials:'omit',referrerPolicy:'no-referrer'});if(!r.ok)throw Error(String(r.status));return r.json()}
function sourceRecords(rows){
 if(!Array.isArray(rows))throw Error('Unexpected source schema');
 return rows;
}
async function crossref(q){const u=new URL('https://api.crossref.org/works');u.search=new URLSearchParams({'query.bibliographic':q,rows:'5',select:'DOI,title,issued,published'});const d=await getJSON(u);return sourceRecords(d.message?.items).map(x=>paper('Crossref',x.DOI,x.title?.[0],x.issued?.['date-parts']?.[0]?.[0],null,crossrefDay(x.published?.['date-parts']?.[0]))).filter(Boolean)}
async function europe(q){const u=new URL('https://www.ebi.ac.uk/europepmc/webservices/rest/search');u.search=new URLSearchParams({query:'TITLE_ABS:('+q+') AND SRC:MED',format:'json',pageSize:'5'});const d=await getJSON(u);return sourceRecords(d.resultList?.result).map(x=>paper('Europe PMC',x.pmid,x.title,x.pubYear,x.doi)).filter(Boolean)}
function renderBrief(){
 if(el('brief-panel').hidden)return;
 const data=snapshot(),m=modes[data.mode];
 const sections=[['Working title','name'],[m.premise,'premise'],[m.first,'first'],[m.second,'second'],['Next test or research step','test'],['Stop or rethink if…','stop']];
 const content=sections.filter(([,key])=>data.fields[key]).map(([label,key])=>tx(label)+'\n'+data.fields[key]);
 if(data.evidence.length)content.push(tx('Attached evidence')+'\n'+data.evidence.map(p=>'- '+p.title+'\n  '+p.sources.map(x=>x.source+': '+x.url).join('\n  ')).join('\n'));
 el('brief-output').textContent=content.join('\n\n')||tx('Enter a title and description.');
}
if(typeof document!=='undefined'){
 const patentInputs=['phrase','publication','ipc','cutoff'];
 const patentMessage='Use a phrase, a compact publication number with country prefix, or a full IPC group. A date alone is not enough. Avoid quotation marks, wildcards, or other operators in the fields.';
 function refreshPatent(){
  const q=buildPatentQuery(Object.fromEntries(patentInputs.map(k=>[k,el('patent-'+k).value])));
  el('patent-query').value=q||'';
  el('patent-copy').hidden=!q;
  const exact=el('patent-publication').value.trim().toUpperCase().replace(/[ -]/g,'');
  const date=el('patent-cutoff').value;
  const lookup=el('patent-exact');
  lookup.hidden=!/^EP\d{7}[AB][1-9]$/.test(exact)||(date&&!validDay(date));
  if(!lookup.hidden)lookup.href='/api/patent?'+new URLSearchParams({q:exact,...(date?{until:date}:{})});
  else lookup.removeAttribute('href');

  el('patent-status').textContent=q?'':tx(patentMessage);
 }
 let patentRun=0, patentRows=[], patentNotice='', patentBusy=false;
 function renderPatentTopic(){
  const status=el('patent-topic-state');
  status.textContent=patentBusy?tx('Searching public indexes…'):patentNotice?tx(patentNotice):patentRows.length?tx('European publications in this sample')+': '+patentRows.length:'';
  el('patent-topic-results').replaceChildren(...patentRows.map(({id,title,date,url})=>{
   const li=document.createElement('li'),a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.textContent=title;li.append(a,document.createTextNode(' · '+id+' · '+date));return li;
  }));
 }
 for(const field of patentInputs)el('patent-'+field).addEventListener('input',()=>{
  refreshPatent();
  if(field==='phrase'||field==='cutoff'){++patentRun;patentRows=[];patentNotice='';patentBusy=false;el('patent-topic-search').disabled=false;renderPatentTopic();}
 });
 el('patent-topic-search').addEventListener('click',async()=>{
  const id=++patentRun,phrase=el('patent-phrase').value.trim();
  const words=phrase.toLowerCase().split(/ +/),date=el('patent-cutoff').value;
  patentRows=[];patentNotice='';
  if(!words.every(w=>/^[a-z][a-z0-9]{2,23}$/.test(w))||words.length>5||words.some(w=>w==='not'||w==='or')||!words.some(w=>!['and','the','for','with','from','this','that','any','are','has','was'].includes(w))){
   patentNotice='Use one to five English keywords.';renderPatentTopic();return;
  }
  const params=new URLSearchParams({q:phrase,...(validDay(date)?{until:date}:{})});
  patentBusy=true;el('patent-topic-search').disabled=true;renderPatentTopic();
  try{
   const r=await fetch('/api/patent?'+params,{signal:AbortSignal.timeout(10000),credentials:'omit',referrerPolicy:'no-referrer'});
   const d=await r.json();if(id!==patentRun)return;
   if(!r.ok)patentNotice=d.sourceStatus?.some(x=>x.state==='timeout')?'Timed out':'unavailable';
   else if(d.coverage?.patents!=='bounded_ep_english_abstract_sample'||!Array.isArray(d.patents))patentNotice='unavailable';
   else {
    patentRows=d.patents.slice(0,8).flatMap(x=>{
     const match=String(x?.id??'').match(/^EP(\d{7})([AB][1-9])$/),date=validDay(x?.dates?.publication);
     if(!match||!date||typeof x.title!=='string')return [];
     return [{id:x.id,title:x.title.slice(0,450),date,url:'https://data.epo.org/publication-server/rest/v1.2/patents/EP'+match[1]+'NW'+match[2]+'/document.html'}];
    });
    if(!patentRows.length)patentNotice=d.patents.length?'unavailable':'No matches in this bounded sample.';
   }
  }catch{if(id===patentRun)patentNotice='unavailable'}
  finally{if(id===patentRun){patentBusy=false;el('patent-topic-search').disabled=false;renderPatentTopic();}}
 });

 el('patent-copy').addEventListener('click',async()=>{
  const output=el('patent-query');
  if(!output.value)return;
  try {
   await navigator.clipboard.writeText(output.value);
   el('patent-status').textContent=tx('Query copied.');
  }catch{
   output.focus();output.select();
   el('patent-status').textContent=tx('Select and copy the query manually.');
  }
 });
 const refreshLocale=(x, persist=false)=>{
  setUiLocale(x,persist);
  ['develop','discover'].forEach(k=>el(k).textContent=tx(modes[k].title));
  displayMode(mode,false);renderSaved();renderEvidence();renderResults();renderStatuses();refreshPatent();renderBrief();renderPatentTopic();
 };
 for(const id of ['result-title','result-cutoff'])el(id).addEventListener('input',()=>{renderResults();renderStatuses()});
 el('evidence-plan').addEventListener('click',()=>el('test').focus());
 saved=readStore();refreshLocale(detectUiLocale());
 el('locale').addEventListener('change',e=>refreshLocale(e.target.value,true));
 ['develop','discover'].forEach(x=>el(x).addEventListener('click',()=>{if(x!==mode)displayMode(x,true)}));
 el('brief-generate').addEventListener('click',()=>{
  el('brief-panel').hidden=false;renderBrief();el('brief-output').focus();
 });
 el('dossier').addEventListener('input',renderBrief);
 el('sample').addEventListener('click',()=>{dossierId=null;evidence=[];fields.forEach((x,i)=>el(x).value=modes[mode].sample[i]);renderEvidence();setMessage('researchStatus','');setMessage('dossierStatus','Sample loaded. Save to keep a copy.')});
 el('dossier').addEventListener('submit',(e)=>{
  e.preventDefault();
  if(!el('name').value.trim()||!el('premise').value.trim()){setMessage('dossierStatus','Enter a title and description.');return}
  try{const id=dossierId||crypto.randomUUID();const data={...snapshot(),id};const next={...readStore(),[id]:data};localStorage.setItem(STORE,JSON.stringify(next));dossierId=id;saved=next;renderSaved();setMessage('dossierStatus','Saved in this browser. ID: ',dossierId)}
  catch{setMessage('dossierStatus','Browser storage is unavailable or full. Export JSON instead.')}
 });
 el('export').addEventListener('click',()=>{
  const url=URL.createObjectURL(new Blob([JSON.stringify(snapshot(),null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='innovator-dossier.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);setMessage('dossierStatus','JSON download requested.');
 });
 el('search').addEventListener('submit',async e=>{
  e.preventDefault();if(searching)return;
  const own=el('public-topic').value.trim();
  const q=own||el('topic').value;
  if((!own&&!allowedTopics.has(q))||q.length>120||!/[\p{L}\p{N}]/u.test(q)||!/^[\p{L}\p{N}\p{M} .,'()+&/-]+$/u.test(q)){
   setMessage('researchStatus','Use up to 120 public characters with no URL or markup.');return;
  }
  searching=true;results=[];sourceStates=[];researchMessage=[];
  el('searchButton').disabled=true;el('topic').disabled=true;el('public-topic').disabled=true;el('results').setAttribute('aria-busy','true');
  renderResults();renderStatuses();
  try {
   const params=new URLSearchParams({q,scope:'papers'});
   const cutoff=validDay(el('result-cutoff').value);if(cutoff)params.set('until',cutoff);
   const response=await fetch('/api/research?'+params,{signal:AbortSignal.timeout(10000),credentials:'omit',referrerPolicy:'no-referrer'});
   if(response.status!==200&&response.status!==503)throw Error('unexpected response');
   const data=await response.json();
   if(!Array.isArray(data.papers)||!Array.isArray(data.sourceStatus))throw Error('unexpected response');
   results=groupPapers(data.papers.slice(0,10).filter(x=>sources.includes(x?.source)).map(x=>paper(x.source,x.id,x.title,x.year,x.doi,x.publicationDate)).filter(Boolean));
   sourceStates=sources.map(source=>{
    const row=data.sourceStatus.find(x=>x.source===source);
    return {ok:row?.ok===true,n:Number.isInteger(row?.count)?row.count:0,state:row?.state};
   });
   renderResults();
  }catch{
   sourceStates=sources.map(()=>({ok:false,n:0}));
  }finally{
   searching=false;el('searchButton').disabled=false;el('topic').disabled=false;el('public-topic').disabled=false;
   el('results').setAttribute('aria-busy','false');renderStatuses();
  }
 });
}
if(typeof module!=='undefined')module.exports={modes,allowedTopics,paper,safeUrl,crossref,europe,groupPapers,fromSaved,validDay,crossrefDay,filterPapers,buildPatentQuery};
