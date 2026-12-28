import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../atlas-pages/customs.js',import.meta.url),'utf8');
const rows=JSON.parse(readFileSync(new URL('../data/tariffs/us/chapters/ch-01.json',import.meta.url),'utf8'));
const store={path:'us',jurisdiction:'US',chapters:['01'],counts:{lines:rows.length},name_en:'United States'};
const snapshotCode='01012100';
assert.equal(rows.filter(r=>r.national_code===snapshotCode).length,2);
function fn(name){
 const start=source.indexOf('  function '+name+'(');
 assert.ok(start>=0,name);
 const end=source.indexOf('\n  }\n',start);assert.ok(end>start,name);
 return source.slice(start,end+4);
}
function harness(){
 function el(){let html='';return {children:[],hidden:false,value:'',textContent:'',attrs:{},get innerHTML(){return html},set innerHTML(v){html=v;this.children=[]},appendChild(c){this.children.push(c)},setAttribute(k,v){this.attrs[k]=v},addEventListener(){}}}
 const H={mode:'US',search:el(),list:el(),rateBox:el(),actions:el(),askEl:el(),askHead:el(),askBox:el(),askList:el(),askStatus:el(),searchFromAnswer:false,chapterCtl:null,chapterLookupSeq:0,marketGen:5,askSeq:0,repriceGate:null,repriceTimer:null,selected:{code:'OLD'},bound:{code:'OLD'},cardSrc:{},answerShown:true,LANG:'en',
  document:{createElement:el},AbortController,clearTimeout(){},storeFor:()=>store,storeName:s=>s.name_en,L:(k,d)=>d||k,fmt:(s,v)=>s+' '+Object.values(v).join(' '),esc:String,bdi:String,counted:String,chapterSpan:x=>x.join(','),componentText:r=>r.component,rowRateText:r=>r.raw_rate_text,regimeWord:r=>r.regime,originHtml:()=>'',whenHtml:()=>'',regimeRank:r=>r.regime==='mfn'?0:1,
  cancelPendingAdd(){},paintSheetNote(){},syncActions(){},renderCardSpecial(){},invalidateMoney(message){H.moneyMessage=message;H.askList.innerHTML='';},setStatus(msg,state){H.statusText=msg;H.statusState=state;},setStatusHtml(msg,state){H.statusText=msg;H.statusState=state;},askSay(){},askClear(){},paintStore(r){H.selected={code:r.national_code};H.rateBox.hidden=false;H.actions.hidden=false;H.picks.push(r.national_code)},picks:[],
  WORDS_MARKETS:['GB','CA','AU'],wordsMarketNames:()=>['Egypt'],listJoin:a=>a.join(', '),fetch(url){H.requests.push(url);return Promise.resolve({ok:true,json:async()=>rows});},requests:[]};
 runInNewContext(['lookupCode','lookupStore','clearLine','askSubmit'].map(fn).join('\n'),H);return H;
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('actual archived eight-digit US code works through dotted one-box input and both numeral systems',async()=>{
 for(const input of ['0101.21.00','01012100','0101-21-00','٠١٠١.٢١.٠٠','۰۱۰۱.۲۱.۰۰']){
  const h=harness();h.askEl.value=input;h.askSubmit();await tick();
  assert.deepEqual(h.requests,['/data/tariffs/us/chapters/ch-01.json'],input);
  assert.equal(h.selected.code,snapshotCode,input);
  assert.equal(h.list.children.length,2,input);
  assert.equal(h.statusState,'ok',input);
 }
});
test('malformed or mixed text is not scavenged into a tariff code',async()=>{
 const h=harness();
 for(const input of ['0101..21.00','0101.-21.00','product 01012100','.01012100','01012100.','1e7','0101/21/00']) assert.equal(h.lookupCode(input),'',input);
 h.search.value='product 01012100';h.list.appendChild({old:true});await h.lookupStore(true);
 assert.equal(h.requests.length,0);assert.equal(h.list.children.length,0);assert.equal(h.selected,null);assert.equal(h.rateBox.hidden,true);
});
test('unsuccessful exact lookup clears previous list, card and selection immediately',async()=>{
 const h=harness();
 h.search.value=snapshotCode;await h.lookupStore(true);assert.equal(h.selected.code,snapshotCode);
 h.search.value='01999999';const pending=h.lookupStore(true);
 assert.equal(h.selected,null);assert.equal(h.rateBox.hidden,true);assert.equal(h.actions.hidden,true);assert.equal(h.list.children.length,0);
 await pending;assert.equal(h.statusState,'error');assert.equal(h.list.children.length,0);assert.equal(h.selected,null);
});
test('late chapter success after clearing or replacing query cannot repaint stale list',async()=>{
 const h=harness();let resolveOld;
 h.fetch=()=>new Promise(resolve=>{resolveOld=resolve;});
 h.search.value=snapshotCode;const old=h.lookupStore(true);
 h.clearLine();h.search.value='01999999';
 h.fetch=async()=>({ok:true,json:async()=>rows});await h.lookupStore(true);assert.equal(h.statusState,'error');
 resolveOld({ok:true,json:async()=>rows});await old;
 assert.equal(h.statusState,'error');assert.equal(h.list.children.length,0);assert.equal(h.selected,null);assert.deepEqual(h.picks,[]);
});
test('a failed chapter read and an unsupported new words query cannot retain previous result',async()=>{
 const h=harness();h.search.value=snapshotCode;await h.lookupStore(true);
 h.fetch=async()=>{throw new Error('offline fixture')};h.search.value='01012900';await h.lookupStore(true);
 assert.equal(h.statusState,'warn');assert.equal(h.list.children.length,0);assert.equal(h.selected,null);
 h.fetch=async()=>({ok:true,json:async()=>rows});h.search.value=snapshotCode;await h.lookupStore(true);
 h.askEl.value='no matching description';h.askSubmit();
 assert.equal(h.list.children.length,0);assert.equal(h.selected,null);assert.equal(h.rateBox.hidden,true);
});
test('answer-owned lookup keeps the valid estimate pathway, but stale response is still rejected',async()=>{
 const h=harness();h.searchFromAnswer=true;h.search.value=snapshotCode;
 await h.lookupStore(true);
 assert.equal(h.moneyMessage,undefined);assert.equal(h.selected.code,snapshotCode);
});
