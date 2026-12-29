import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../atlas-genopedia/profile.mjs',import.meta.url),'utf8');
const start=source.indexOf('function transcript(');
const end=source.indexOf('function anatomy(',start);
assert.ok(start>0 && end>start);
const actualTranscript=source.slice(start,end);
function fixture(){
 const tasks=[], selected=[];
 const node=()=>({classList:{add(){}}});
 const ctx=vm.createContext({
  generation:1,phase:'profile',selected:'P12345',profile:{id:'P12345',rna:{status:'limited'}},
  retriedOnce:new Set(),setTimeout:(fn,ms)=>tasks.push({fn,ms}),select:id=>selected.push(id),
  ncbi:()=>null,sourceLinks:()=>null,anchor:node,el:node,note:node,section:node,val:key=>key,readout:node,
 });
 vm.runInContext(actualTranscript,ctx);
 const render=(status='limited')=>ctx.transcript({status,retryAfter:2},'P12345',{});
 return {ctx,tasks,selected,render};
}
test('retry for unchanged current throttled record stays functional and queues only once',()=>{
 const f=fixture();f.render();f.render();
 assert.equal(f.tasks.length,1);assert.equal(f.tasks[0].ms,2000);
 f.tasks[0].fn();assert.deepEqual(f.selected,['P12345']);
});
test('retry cannot replace a later selected profile',()=>{
 const f=fixture();f.render();
 Object.assign(f.ctx,{generation:2,selected:'P54321',profile:{id:'P54321',rna:{status:'ok'}}});
 f.tasks[0].fn();assert.deepEqual(f.selected,[]);
});
test('retry is discarded when a new search or a newer answer arrives',()=>{
 for(const state of [{generation:2,phase:'loading',profile:null},{phase:'profile',profile:{id:'P12345',rna:{status:'ok'}}}]){
  const f=fixture();f.render();Object.assign(f.ctx,state);f.tasks[0].fn();assert.deepEqual(f.selected,[]);
 }
});
