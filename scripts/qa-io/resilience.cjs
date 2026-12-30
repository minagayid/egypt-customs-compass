// All inputs simulated. No real network, clock sleep, browser state or credentials.
'use strict';
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const tick=()=>new Promise(r=>setImmediate(r));
const key='atlas.customs.sheet.v2.', legacy='atlas.customs.sheet.v1';
const eg={jurisdiction:'EG',code:'EG-FIXTURE',cif:30,rate:1};
const ca={jurisdiction:'CA',code:'CA-FIXTURE',cif:0,rate:0};
const quote={ok:true,base:'USD',quote:'EGP',rate:2,as_of:'2026-12-29',source:{name:'Synthetic',url:'https://example.org/quote'}};
function runtime(src,initial={},failure={}){
 const data=new Map(Object.entries(initial)), requests=[], nodes=new Map(),blobs=[];
 const unavailable=()=>{throw Error('unavailable')};
 const localStorage={getItem(k){return failure.read?unavailable():data.get(k)??null},
  setItem(k,v){if(failure.write===true||failure.write===k)throw Error('QuotaExceededError');data.set(k,v)},
  removeItem(k){if(failure.remove===k||failure.remove===true)unavailable();data.delete(k)}};
 function node(id){return {id,textContent:'',value:'',style:{},classList:{add(){},remove(){},toggle(){}},events:{},children:[],attrs:{},
  addEventListener(k,f){this.events[k]=f},click(){this.events.click?.()},setAttribute(k,v){this.attrs[k]=v},getAttribute(k){return this.attrs[k]},removeAttribute(k){delete this.attrs[k]},
  appendChild(b){this.children.push(b)},removeChild(){},querySelector(s){return s==='button'?node('button'):null},querySelectorAll(){return []},closest(){return null},focus(){}}}
 function get(id){if(!nodes.has(id))nodes.set(id,node(id));return nodes.get(id)}
 const document={documentElement:{lang:'en',style:{}},getElementById:get,createElement:node,body:node('body'),querySelector(s){return s==='button'?node('button'):null},querySelectorAll(){return []},addEventListener(){}};
 const location={pathname:'/en/customs/',search:'',hash:''};
 const window={atlasI18n:()=>({}),atlasFmt:(s,x)=>String(s).replace(/{(\w+)}/g,(_,k)=>x[k]),location,addEventListener(){}};
 // Deliberately let a request settle even after signal abort to emulate a delayed JSON read.
 const fetch=(url,opts)=>new Promise((resolve,reject)=>requests.push({url,opts,fail:reject,reply:(body,http=true)=>resolve({ok:http,json:async()=>body})}));
 const timers=new Map();
 class Clock extends Date { constructor(...args){ super(...(args.length?args:['2026-12-30T09:00:00Z'])) } }
 const env={Date:Clock,document,window,location,URLSearchParams,localStorage,Blob,URL:{createObjectURL(b){blobs.push(b);return 'blob:test'}},setTimeout(fn,ms){timers.set(fn,ms);return fn},clearTimeout(fn){timers.delete(fn)},fetch,AbortController};
 const hook='window.qa={fx,fxLoad,currentCif,bumpMarket,saveSheet,sheetRows,sheetCsv,get:()=>sheet,load:r=>{sheet=r},saved:()=>sheetSaved};';
 vm.runInNewContext(src.replace(/\}\)\(\);\s*$/,hook+'})();'),env,{timeout:1500});
 get('cc-inv').value='10';
 return {...window.qa,timers,data,failure,blobs,element:get,requests,fxReq(base='USD',cb){window.qa.fxLoad(base,cb);return requests.at(-1)}};
}
async function suite(file){
 const src=fs.readFileSync(file,'utf8'), result=[];
 const open=(...a)=>runtime(src,...a);
 async function run(name,fn){try{await fn(); result.push({name,pass:true})}catch(e){result.push({name,pass:false,error:e.message.slice(0,140)})}}
 await run('FX valid and EGP reset',async()=>{const a=open();a.fxReq().reply(quote);await tick();assert.equal(a.currentCif(),20);a.fxReq('EGP');assert.equal(a.currentCif(),10);assert.equal(a.fx.rate,null)});
 await run('FX loss after valid read removes previous provenance',async()=>{const a=open();a.fxReq().reply(quote);await tick();a.fxReq().fail(Error('offline'));await tick();assert.equal(a.fx.state,'error');assert.equal(a.currentCif(),null);assert.equal(a.fx.source,null);assert.equal(a.fx.as_of,'')});
 for (const [name,body] of Object.entries({offline:null,unavailable:{ok:false},wrongBase:{...quote,base:'EUR'},wrongQuote:{...quote,quote:'CAD'},invalidDate:{...quote,as_of:'2026-02-30'},noSource:{...quote,source:null},infinite:{...quote,rate:'Infinity'},future:{...quote,as_of:'2999-01-01'},badStatus:quote})){
  await run('FX '+name,async()=>{const a=open();let n=0;const req=a.fxReq('USD',()=>n++);if(body)req.reply(body,name!=='badStatus');else req.fail(Error('offline'));await tick();assert.equal(a.fx.state,'error');assert.equal(a.currentCif(),null);assert.equal(a.fx.rate,null);assert.equal(n,1)})
 }
 for(const scenario of ['same','aba','oldFailure','different','local','market']){
  await run('FX race '+scenario,async()=>{const a=open();let calls=0;const old=a.fxReq('USD',()=>calls++);if(scenario==='aba')a.fxReq('EUR');if(scenario==='market')a.bumpMarket();
   else if(scenario==='local')a.fxReq('EGP');
   else {const base=scenario==='different'?'CAD':'USD';a.fxReq(base).reply({...quote,base,rate:3})}
   await tick();assert.ok(old.opts.signal.aborted);
   if(scenario==='oldFailure')old.fail(Error('old'));else old.reply(quote);
   await tick();assert.equal(calls,0);assert.equal(a.currentCif(),scenario==='market'?null:scenario==='local'?10:30)
  })
 }
 await run('dropped FX request, timeout and late response',async()=>{const a=open();let n=0;const req=a.fxReq('USD',()=>n++);
   for(const [fn,ms] of a.timers)if(ms===15000)fn();
   assert.equal(a.fx.state,'error');assert.equal(n,1);assert.ok(req.opts.signal.aborted);
   req.reply(quote);await tick();assert.equal(a.currentCif(),null);assert.equal(n,1)
 });
 const original={[key+'EG']:JSON.stringify([eg]),[key+'CA']:JSON.stringify([ca])};
 await run('storage reload and migration',()=>{const a=open({...original,[legacy]:JSON.stringify([{code:'legacy',cif:1}])});assert.equal(a.get().length,3);assert.ok(a.saveSheet());assert.equal(a.data.has(legacy),false);const b=open(Object.fromEntries(a.data));assert.equal(b.get().length,3);assert.equal(b.get()[2].jurisdiction,'unknown')});
 await run('unavailable storage still allows in-memory CSV',()=>{const a=open({},{read:true,write:true});a.load([eg]);assert.equal(a.saveSheet(),false);assert.equal(a.saved(),false);a.sheetRows();a.element('cc-sheet-csv').click();assert.equal(a.blobs.length,1)});
 await run('transient read error cannot overwrite unread data',()=>{const a=open(original,{read:true});a.failure.read=false;a.load([ca]);assert.equal(a.saveSheet(),false);assert.equal(a.data.get(key+'EG'),original[key+'EG'])});
 await run('malformed JSON protected',()=>{const a=open({[key+'EG']:'[broken'});assert.equal(a.saveSheet(),false);assert.equal(a.data.get(key+'EG'),'[broken')});
 await run('non-row payload protected',()=>{const a=open({[key+'EG']:'[null]'});assert.equal(a.saveSheet(),false);assert.equal(a.data.get(key+'EG'),'[null]')});
 await run('quota mid-save restores previous rows',()=>{const a=open(original,{write:key+'CA'});a.load([{...eg,cif:400},{...ca,code:'new'}]);assert.equal(a.saveSheet(),false);assert.deepEqual(Object.fromEntries(a.data),original);a.failure.write=false;assert.equal(a.saveSheet(),true);assert.equal(open(Object.fromEntries(a.data)).get()[0].cif,400)});
 await run('failed migration does not duplicate legacy rows',()=>{const a=open({[legacy]:JSON.stringify([eg])},{remove:legacy});assert.equal(a.saveSheet(),false);assert.equal(open(Object.fromEntries(a.data)).get().length,1)});
 await run('late manifest preserves unsaved rows after quota failure',async()=>{const a=open(original,{write:true});a.load([{...eg,cif:66},ca]);assert.equal(a.saveSheet(),false);const request=a.requests.find(r=>r.url==='/data/tariffs/index.json');assert.ok(request);request.reply({stores:[]});await tick();assert.equal(a.get()[0].cif,66)});
 return {file,passed:result.filter(x=>x.pass).length,cases:result.length,result}
}
(async()=>{const data=[await suite('customs.js')];fs.writeFileSync('resilience.json',JSON.stringify(data,null,2)+'\n');for(const s of data)console.log(s.file,s.passed,s.cases,s.result.filter(x=>!x.pass).map(x=>x.name));assert.equal(data[0].passed,data[0].cases)})().catch(e=>{console.error(e.message);process.exitCode=1});
