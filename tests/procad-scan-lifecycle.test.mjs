import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {readFileSync} from 'node:fs';

const source=readFileSync(new URL('../atlas-homz/procad/scan.js',import.meta.url),'utf8')
  .replace(/^import .*$/m,'')+'\nglobalThis.fixture = state;';
function harness() {
  const elements={}, renderer=new Proxy({}, {get:()=>()=>{}});
  const node=(id)=>elements[id]??={id,handlers:{},style:{},dataset:{},disabled:false,hidden:false,width:760,height:560,
    getContext:()=>renderer,getBoundingClientRect:()=>({width:390,height:420}),setAttribute(){},
    addEventListener(k,f){this.handlers[k]=f;}};
  let worker;
  const context={document:{documentElement:{lang:'en'},getElementById:node,createElement:(t)=>node("new-"+t)},window:{atlasI18n:()=>({}),addEventListener(){}},
    getComputedStyle:()=>({getPropertyValue:()=>''}),requestAnimationFrame:()=>1,cancelAnimationFrame(){},
    Worker:function(){worker=this;this.handlers={};this.addEventListener=(k,f)=>this.handlers[k]=f;this.postMessage=(m)=>this.message=m;},
    prepareImages:()=>[1,2],backprojectViews:()=>new Uint8Array([1,2]),
    surfaceFromLogits:()=>({points:[0,0,0,1,0,0,0,1,0],indices:[0,1,2],occupied:1}),toObj:()=> '# test\n',
    PIXELS:64,SIZE:32,setTimeout};
  node('pc-angle-a').value='-10'; node('pc-angle-c').value='10';
  runInNewContext(source,context);
  const state=context.fixture;
  const supply=()=> { for(const slot of ['a','c']) state[slot]={name:slot,width:64,height:64,values:[1],sha256:slot}; };
  const start=()=>node('pc-run').handlers.click();
  const finish=()=>worker.handlers.message({data:{id:worker.message.id,logits:[1]}});
  const wait=async()=>{for(let i=0;i<20&&!worker.message;i++) await new Promise(r=>setTimeout(r,5)); assert.ok(worker.message);};
  return {node,state,supply,start,finish,wait};
}
for (const action of ['reset','clear-input','change-angle']) test('ProCAD late result discarded after '+action,async()=>{
  const h=harness(); h.supply();
  const work=h.start(); await h.wait();
  if(action==='reset') h.node('pc-reset').handlers.click();
  if(action==='clear-input') await h.node('pc-a').handlers.change({target:{files:[]}});
  if(action==='change-angle') h.node('pc-angle-a').handlers.input();
  h.finish(); await work;
  assert.equal(h.state.surface,null); assert.equal(h.state.obj,null); assert.equal(h.state.manifest,null);
  assert.equal(h.node('pc-obj').disabled,true); assert.equal(h.node('pc-manifest').disabled,true);
});
test('an unchanged run still offers both downloads',async()=>{
  const h=harness(); h.supply();
  const work=h.start(); await h.wait(); h.finish(); await work;
  assert.match(h.state.obj,/test/); assert.equal(h.state.manifest.research_only,true);
  assert.equal(h.node('pc-obj').disabled,false); assert.equal(h.node('pc-manifest').disabled,false);
});
