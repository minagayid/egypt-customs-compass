'use strict';
const modes = {
 develop:{title:'Develop My Invention',guide:'Start from a mechanism you already have. Name who it helps and what makes it different.',premise:'Idea and mechanism',first:'Existing approaches',second:'Unknowns and tradeoffs',sample:['Dust-resistant panel mount','A removable bracket places an ordinary solar panel at a maintenance-friendly tilt.','Sloped racks and manual cleaning.','Check whether the angle affects yield or ease of access.','Compare dust accumulation on two identical mock panels.','No improvement over the ordinary mount.']},
 discover:{title:'Discover an Innovation',guide:'Start from a bottleneck. Map current options and write a candidate hypothesis.',premise:'Problem and who encounters it',first:'Current solutions and gaps',second:'Candidate hypothesis',sample:['Keep indoor rooms cooler','Small community rooms overheat on sunny afternoons.','Blinds reduce glare but do not always reduce heat gain.','Test whether removable exterior shading performs better than indoor blinds.','Compare two identical room models with the same light exposure.','No measurable difference with the same indoor airflow.']}
};
const allowedTopics=new Set(['solar panel soiling','passive cooling buildings','recycled paper packaging']);
const fields=['name','premise','first','second','test','stop'];
const STORE='innovator-reconstructed-preview-v1';
const el=id=>document.getElementById(id);
let mode='develop', dossierId=null, evidence=[], saved={};
function readStore(){try{const raw=JSON.parse(localStorage.getItem(STORE)||'{}');return raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{}}catch{return {}}}
function safeUrl(source,id){
 if(source==='Crossref'&&/^10\.\d{4,9}\/[\w.()\/:;+%_-]+$/i.test(id))return 'https://doi.org/'+id.split('/').map(encodeURIComponent).join('/');
 if(source==='Europe PMC'&&/^\d+$/.test(id))return 'https://europepmc.org/article/MED/'+id;
 return null;
}
function paper(source,id,title,year){
 const url=safeUrl(source,String(id??''));if(!url||typeof title!=='string'||!title.trim())return null;
 return {source,id:String(id),title:title.trim().slice(0,450),year:/^\d{4}$/.test(String(year))?String(year):'',url};
}
function option(id,text,fn){const b=document.createElement('button');b.type='button';b.id=id;b.textContent=tx(text);b.addEventListener('click',fn);return b}
function displayMode(next,reset){
 mode=next;const m=modes[mode];
 ['develop','discover'].forEach(x=>el(x).setAttribute('aria-pressed',String(x===mode)));
 el('workflow').textContent=tx(m.title);el('modeGuide').textContent=tx(m.guide);el('premiseLabel').textContent=tx(m.premise);
 el('firstLabel').firstChild.nodeValue=tx(m.first);el('secondLabel').firstChild.nodeValue=tx(m.second);
 if(reset){dossierId=null;evidence=[];fields.forEach(x=>el(x).value='');renderEvidence();el('dossierStatus').textContent=tx('New dossier.');}
}
function snapshot(){return {version:1,id:dossierId,mode,evidence:[...evidence],fields:Object.fromEntries(fields.map(x=>[x,el(x).value.trim()])),updatedAt:new Date().toISOString()}}
function renderList(target,items,format){
 const node=el(target);node.replaceChildren();
 items.forEach((item,i)=>{const row=document.createElement('li');format(row,item,i);node.append(row)});
}
function addPaper(row,record){
 const a=document.createElement('a');a.href=record.url;a.target='_blank';a.rel='noopener noreferrer';a.textContent=record.title;row.append(a);
 const details=document.createElement('small');details.textContent=[record.source,record.year].filter(Boolean).join(' · ');row.append(details);
}
function renderEvidence(){renderList('evidence',evidence,(row,p,i)=>{addPaper(row,p);row.append(option('remove-'+i,'Remove',()=>{evidence.splice(i,1);renderEvidence()}))})}
function renderSaved(){renderList('saved',Object.values(saved).filter(o=>o&&Object.hasOwn(modes,o.mode)&&o.fields&&o.id).sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt))), (row,d,i)=>{
 row.append(option('load-'+i,String(d.fields.name||tx('Untitled')).slice(0,160),()=>{
  displayMode(d.mode,false);dossierId=d.id;evidence=Array.isArray(d.evidence)?d.evidence.map(p=>p&&paper(p.source,p.id,p.title,p.year)).filter(Boolean):[];
  fields.forEach(x=>el(x).value=String(d.fields[x]??'').slice(0,2500));renderEvidence();el('dossierStatus').textContent=tx('Reopened from this browser.');el('workflow').scrollIntoView();
 }));
 row.append(' · '+tx(modes[d.mode].title));
})}
async function getJSON(url){const r=await fetch(url,{signal:AbortSignal.timeout(8000),credentials:'omit',referrerPolicy:'no-referrer'});if(!r.ok)throw Error(String(r.status));return r.json()}
async function crossref(q){const u=new URL('https://api.crossref.org/works');u.search=new URLSearchParams({'query.bibliographic':q,rows:'5',select:'DOI,title,issued'});const d=await getJSON(u);return (d.message?.items||[]).map(x=>paper('Crossref',x.DOI,x.title?.[0],x.issued?.['date-parts']?.[0]?.[0])).filter(Boolean)}
async function europe(q){const u=new URL('https://www.ebi.ac.uk/europepmc/webservices/rest/search');u.search=new URLSearchParams({query:'TITLE_ABS:('+q+') AND SRC:MED',format:'json',pageSize:'5'});const d=await getJSON(u);return (d.resultList?.result||[]).map(x=>paper('Europe PMC',x.pmid,x.title,x.pubYear)).filter(Boolean)}
if(typeof document!=='undefined'){
 const refreshLocale=(x, persist=false)=>{
  setUiLocale(x,persist);
  ['develop','discover'].forEach(k=>el(k).textContent=tx(modes[k].title));
  displayMode(mode,false);renderSaved();renderEvidence();
 };
 saved=readStore();refreshLocale(detectUiLocale());
 el('locale').addEventListener('change',e=>refreshLocale(e.target.value,true));
 ['develop','discover'].forEach(x=>el(x).addEventListener('click',()=>{if(x!==mode)displayMode(x,true)}));
 el('sample').addEventListener('click',()=>{dossierId=null;evidence=[];fields.forEach((x,i)=>el(x).value=modes[mode].sample[i]);renderEvidence();el('dossierStatus').textContent=tx('Sample loaded. Save to keep a copy.')});
 el('dossier').addEventListener('submit',(e)=>{
  e.preventDefault();
  if(!el('name').value.trim()||!el('premise').value.trim()){el('dossierStatus').textContent=tx('Enter a title and description.');return}
  try{const id=dossierId||crypto.randomUUID();const data={...snapshot(),id};const next={...readStore(),[id]:data};localStorage.setItem(STORE,JSON.stringify(next));dossierId=id;saved=next;renderSaved();el('dossierStatus').textContent=tx('Saved in this browser. ID: ')+dossierId}
  catch{el('dossierStatus').textContent=tx('Browser storage is unavailable or full. Export JSON instead.')}
 });
 el('export').addEventListener('click',()=>{
  const url=URL.createObjectURL(new Blob([JSON.stringify(snapshot(),null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='innovator-dossier.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);el('dossierStatus').textContent=tx('JSON download requested.');
 });
 el('search').addEventListener('submit',async e=>{
  e.preventDefault();const q=el('topic').value;if(!allowedTopics.has(q))return;
  el('searchButton').disabled=true;el('results').replaceChildren();el('researchStatus').textContent=tx('Searching public indexes…');
  try {
   const sources=['Crossref','Europe PMC'];const responses=await Promise.allSettled([crossref(q),europe(q)]);
   const results=responses.flatMap(x=>x.status==='fulfilled'?x.value:[]);
   const statuses=responses.map((x,i)=>sources[i]+': '+(x.status==='fulfilled'?x.value.length+' '+tx('records'):tx('unavailable')));
   el('researchStatus').textContent=statuses.join(' · ')+(results.length?'':' · '+tx('No usable records returned.'));
   renderList('results',results,(row,p,i)=>{addPaper(row,p);const b=option('attach-'+i,'Attach',()=>{if(!evidence.some(x=>x.url===p.url)){evidence.push(p);renderEvidence()}b.textContent=tx('Attached');el('researchStatus').textContent=tx('Attached: ')+p.title});row.append(b)});
  }finally{el('searchButton').disabled=false}
 });
}
if(typeof module!=='undefined')module.exports={modes,allowedTopics,paper,safeUrl,crossref,europe};
