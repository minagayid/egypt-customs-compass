import test from 'node:test'
import vm from 'node:vm'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const src=readFileSync('atlas-pages/innovator.js','utf8')
function section(start,end){
 const a=src.indexOf(start),b=src.indexOf(end,a)
 assert.ok(a>=0 && b>a)
 return src.slice(a,b)
}
const logic=section('  function run(nextPage)',"\n  }\n")+'\n  }\n'+section('  function rejectSearch()', '  /* Emptying the box')
const noop=()=>{}
for(const kind of ['papers','link'])for(const fail of [true,false])for(const empty of [true,false]){
 test(kind+' fail='+fail+' empty='+empty,async()=>{
 let resolve,reject
 const init={q:'solar desalination',from:'2026-01-01',cut:''}
 const c={seq:0,ctrl:null,timer:null,window:{},SLOW_MS:20000,performance,clearTimeout,setTimeout,
 fetch:()=>new Promise((r,j)=>{resolve=r;reject=j}),runBtn:{},moreBtn:{},paintSelection:noop,renderResults:noop,
 srcEl:{replaceChildren:noop},listEl:{replaceChildren:noop},q:{focus:noop},picked:{old:true,doc:true},
 lastParams:init,readParams:()=>empty?{q:''}:{...init,cut:'2025-01-01'},lastPlan:null,
 statusEl:{},L:k=>k,say:(el,t)=>el.msg=t,explain:noop,setHash:noop,showRetry:noop,skeleton:noop,
 resetPatentSearch:noop,patentGeneration:1,requestBody:noop}
 vm.createContext(c);vm.runInContext(logic,c)
 const started=kind==='papers'?c.run(1):c.readLink(init,{value:'fallback'},false)
 c.papers=[{id:'old'},{id:'doc',local:true,source:'file'}]
 c.search()
 if(fail)reject(Error('simulated timeout'))
 else resolve({ok:true,json:async()=>({ok:true,value:'late'})})
 await started
 await new Promise(setImmediate)
 assert.equal(c.statusEl.msg,empty?'need':'dateorder')
 assert.equal(c.lastParams,null)
 assert.equal(c.runBtn.disabled,false)
 assert.deepEqual(Object.keys(c.picked),['doc'])
 assert.equal(c.papers.length,1)
 assert.equal(c.moreBtn.hidden,true)
 assert.equal(c.timer,null)
 })
}
