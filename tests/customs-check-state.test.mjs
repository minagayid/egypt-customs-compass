import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';
import assert from 'node:assert/strict';
const source=readFileSync(new URL('../atlas-pages/customs-check.js',import.meta.url),'utf8');
function fixture(){
 const els=new Map(), requests=[];
 function elem(id=''){if(!els.has(id))els.set(id,{value:'',hidden:true,disabled:false,textContent:'',handlers:{},children:[],innerHTML:'',addEventListener(k,f){this.handlers[k]=f;},appendChild(c){this.children.push(c);}});return els.get(id);}
 elem('ck-i18n').textContent=JSON.stringify({err:'Could not check',verdict_match:'Matches'});
 for(const [id,value] of Object.entries({'ck-line':'fixture A','ck-inv':'100','ck-frt':'0','ck-ins':'0','ck-market':'EG','ck-cur':'EGP','ck-duty':'10'}))elem(id).value=value;
 const h={document:{getElementById:elem,createElement:()=>({textContent:''})},fetch(){return new Promise((resolve,reject)=>requests.push({resolve,reject}));}};
 runInNewContext(source,h);
 const form=elem('ck-form'),submit=()=>form.handlers.submit({preventDefault(){}});
 const edit=(id,v,event='input')=>{elem(id).value=v;form.handlers[event]();};
 const response=(r)=>r.resolve({ok:true,json:async()=>({verdict:'match',check:{expected:10,declared:10,expected_parts:[]}})});
 return {elem,requests,submit,edit,response};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('a successful synthetic comparison hides immediately when an input changes',async()=>{
 const f=fixture();f.submit();assert.equal(f.requests.length,1);f.response(f.requests[0]);await tick();
 assert.equal(f.elem('ck-out').hidden,false);assert.equal(f.elem('ck-go').disabled,false);
 f.edit('ck-duty','11');assert.equal(f.elem('ck-out').hidden,true);
 f.edit('ck-line','');f.submit();assert.equal(f.elem('ck-out').hidden,true);assert.equal(f.requests.length,1);assert.equal(f.elem('ck-status').textContent,'Could not check');
});
test('a late obsolete response cannot repaint or re-enable a newer in-flight check',async()=>{
 const f=fixture();f.submit();f.edit('ck-market','AU','change');assert.equal(f.elem('ck-go').disabled,false);f.submit();
 assert.equal(f.requests.length,2);assert.equal(f.elem('ck-go').disabled,true);
 f.response(f.requests[0]);await tick();assert.equal(f.elem('ck-out').hidden,true);assert.equal(f.elem('ck-go').disabled,true);
 f.response(f.requests[1]);await tick();assert.equal(f.elem('ck-out').hidden,false);assert.equal(f.elem('ck-go').disabled,false);
});
test('obsolete failure does not overwrite status of a new submission',async()=>{
 const f=fixture();f.submit();f.edit('ck-inv','200');f.submit();f.requests[0].reject(new Error('synthetic failure'));await tick();
 assert.equal(f.elem('ck-go').disabled,true);assert.notEqual(f.elem('ck-status').textContent,'Could not check');
 f.response(f.requests[1]);await tick();assert.equal(f.elem('ck-out').hidden,false);
});
