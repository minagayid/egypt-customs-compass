import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {onRequest as paperEndpoint} from '../functions/api/innovator/papers.js';
import {onRequestGet as patentEndpoint} from '../functions/api/patent.js';

// Executes the real browser entry functions against the real Pages handlers.
// Only the DOM presentation adapters and public upstream HTTP responses are mocked.
const source=readFileSync(new URL('../atlas-pages/innovator.js',import.meta.url),'utf8');
function fn(name){
 const start=source.indexOf('  function '+name+'('), nl=source.indexOf('\n',start);
 assert.ok(start>=0,name);
 if(source.slice(start,nl).trimEnd().endsWith('}'))return source.slice(start,nl);
 const end=source.indexOf('\n  }\n',start);assert.ok(end>start,name);return source.slice(start,end+4);
}
const exactCopy=source.slice(source.indexOf('  var EXACT_COPY ='),source.indexOf('  var patentAddButton ='));
class Element {
 constructor(tag=''){this.tag=tag;this.children=[];this.attrs={};this.events={};this.hidden=false;this.disabled=false;this.value='';this.textContent='';}
 append(...nodes){this.children.push(...nodes)}
 replaceChildren(...nodes){this.children=nodes}
 setAttribute(k,v){this.attrs[k]=v}
 addEventListener(type,handler){this.events[type]=handler}
 focus(){}
}
const noop=()=>{};
function harness(query,from='',cut=''){
 const uiCalls=[],patentPaints=[];const element=(value='')=>Object.assign(new Element(),{value});
 const ctx={q:element(query),modeEl:element('bibliographic'),fromEl:element(from),cutEl:element(cut),typeEl:element(),sortEl:element('rel'),rowsEl:element('50'),exEl:element(),
  statusEl:element(),listEl:element(),srcEl:element(),runBtn:element(),moreBtn:element(),
  document:{documentElement:{lang:'en'},createElement:tag=>new Element(tag)},navigator:{onLine:true},
  window:{AbortController},AbortController,URLSearchParams,performance,setTimeout,clearTimeout,
  TEXT_MIN:80,SLOW_MS:20000,patentGeneration:0,patentCtrl:null,patents:[],patentSources:[],patentSearchedOn:'',patentIndexAt:'',patentPending:false,
  lastParams:null,lastPlan:null,ctrl:null,timer:null,timedOut:false,seq:0,picked:{},papers:[],sources:[],hasMore:false,page:0,log:[],
  dossierPatents:[],patentAddButton:null,patentAddNumber:'',PSTORE:'synthetic-test',LSTORE:'synthetic-test',t:{}, STOP:[],STOP_AR:[],
  futureDropped:0,dateDropped:0,noDateDropped:0,conflictingDateDropped:0,relevanceDropped:0,
  L:(_,d)=>d,LN:(_,n,d)=>d,fmt:(str,vars)=>String(str).replace(/\{([^}]+)\}/g,(_,k)=>String(vars[k]??'')),
  say:(el,text,state)=>{el.textContent=text;el.state=state;},showRetry:noop,paintPatentSources:noop,
  paintPatentState:(rows,state)=>patentPaints.push({rows,state}),skeleton:noop,renderResults:noop,renderSources:noop,paintSelection:noop,
  paintEvidence:noop,setHash:noop,writeArr:noop,paintLog:noop,stamp:()=> '2026-12-26',updatePatentDossier:noop,settleInterpret:noop,
  explain:plan=>{ctx.lastPlan=plan;},mergePage:rows=>{ctx.papers=rows;},sourceWords:s=>String(s.reason||''),
  loadPatents:()=>assert.fail('exact identifiers must not start topic patent searches'),readLink:()=>assert.fail('canonical DOI link must not run publisher URL resolver'),
  fetch:async(path,options={})=>{
   const request=new Request('https://atlas.example.test'+path,options);uiCalls.push([request.method,request.url]);
   if(path==='/api/innovator/papers')return paperEndpoint({request,env:{USPTO_ODP_KEY:'unused-mock-token'}});
   if(path.startsWith('/api/patent?'))return patentEndpoint({request,env:{}});
   assert.fail('Unexpected UI endpoint '+path);
  }
 };
 vm.createContext(ctx);
 const funcs=['readParams','requestBody','keywords','interpret','resetPatentSearch','textState','readable','arxivIdOf','citeId','usable','cutoffExplanation','patentKey','beginSearch','search','run','exactPatent'];
 vm.runInContext(exactCopy+'\n'+funcs.map(fn).join('\n'),ctx);
 return {ctx,uiCalls,patentPaints};
}
async function waitForUI(ctx){
 for(let i=0;i<100 && ctx.runBtn.disabled;i++)await new Promise(resolve=>setImmediate(resolve));
 assert.equal(ctx.runBtn.disabled,false,'UI request must settle');
}
const doi='10.1000/synthetic-ui';
const xml=(id='4369598',date='20240515')=>new Response(`<?xml version="1.0"?><ep-patent-document country="EP" doc-number="${id}" kind="A1" date-publ="${date}"></ep-patent-document>`,{headers:{'content-type':'application/xml'}});
test('Search button path recognizes DOI URL, honors cutoff and never launches patent topic search',async()=>{
 const saved=globalThis.fetch,upstream=[];
 globalThis.fetch=async(url)=>{
  upstream.push(String(url));const u=new URL(url);
  if(u.hostname==='api.crossref.org')return Response.json({status:'ok',message:{DOI:doi,title:['Synthetic engineering paper'],type:'journal-article',issued:{'date-parts':[[2024,6,5]]},abstract:'Fictional benchmark text '.repeat(8)}});
  if(u.hostname==='api.datacite.org')return Response.json({}, {status:404});
  assert.fail('Unexpected source '+url);
 };
 try{
  const h=harness('https://doi.org/'+doi,'2020-01-01','2022-12-31');
  h.ctx.search();await waitForUI(h.ctx);
  assert.deepEqual(h.uiCalls,[['POST','https://atlas.example.test/api/innovator/papers']]);
  assert.equal(upstream.length,2);assert.equal(h.ctx.papers.length,1);
  const row=h.ctx.papers[0];assert.equal(row.rangeStatus,'outside');assert.equal(h.ctx.usable(row),false);
  assert.equal(row.rangeTo,'2022-12-31');assert.equal(h.ctx.statusEl.state,'warn');
  assert.match(h.ctx.statusEl.textContent,/outside the range/);assert.equal(h.patentPaints.at(-1).state,'skipped');
 }finally{globalThis.fetch=saved;}
});
test('main Search exact EP number uses verified EPO GET route, with selectable dossier only for matching date',async()=>{
 const saved=globalThis.fetch,upstream=[];
 globalThis.fetch=async url=>{upstream.push(String(url));assert.match(String(url),/EP4369598NWA1\/document\.xml$/);return xml();};
 try{
  const h=harness('EP4369598A1','2024-01-01','2024-12-31');
  h.ctx.search();await waitForUI(h.ctx);
  assert.equal(h.uiCalls.length,1);assert.match(h.uiCalls[0][1],/\/api\/patent\?q=EP4369598A1&until=2024-12-31/);
  assert.equal(h.ctx.statusEl.state,'ok');assert.equal(h.ctx.patentAddButton.disabled,false);
  h.ctx.patentAddButton.events.click();assert.equal(h.ctx.dossierPatents.length,1);
  assert.equal(h.ctx.dossierPatents[0].number,'EP4369598A1');assert.equal(h.ctx.dossierPatents[0].date,'2024-05-15');
  assert.equal(h.ctx.dossierPatents[0].availability.state,'metadata_only');assert.equal(upstream.length,1);
  const lower=harness('EP4369598A1','2024-05-16','2024-12-31');lower.ctx.search();await waitForUI(lower.ctx);
  assert.equal(lower.ctx.statusEl.state,'warn');assert.equal(lower.ctx.patentAddButton,null);
  const upper=harness('EP4369598A1','','2024-05-14');upper.ctx.search();await waitForUI(upper.ctx);
  assert.equal(upper.ctx.statusEl.state,'warn');assert.equal(upper.ctx.patentAddButton,null);
 }finally{globalThis.fetch=saved;}
});
test('main Search refuses mismatched EPO publication and never creates a dossier action',async()=>{
 const saved=globalThis.fetch;globalThis.fetch=async()=>xml('4369599');
 try{ const h=harness('EP4369598A1');h.ctx.search();await waitForUI(h.ctx);assert.equal(h.ctx.statusEl.state,'warn');assert.equal(h.ctx.patentAddButton,null);assert.equal(h.ctx.dossierPatents.length,0); }
 finally{globalThis.fetch=saved;}
});
