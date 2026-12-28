import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';
import assert from 'node:assert/strict';
const source=readFileSync(new URL('../atlas-pages/customs-origin.js',import.meta.url),'utf8');
function fixture(){
 const els=new Map(), requests=[];
 function elem(id=''){if(!els.has(id))els.set(id,{value:'',hidden:true,disabled:false,textContent:'',handlers:{},children:[],innerHTML:'',addEventListener(k,f){this.handlers[k]=f;},appendChild(c){this.children.push(c);}});return els.get(id);}
 elem('og-i18n').textContent=JSON.stringify({err:'Could not check origin',working:'Reading fixture',verdict_cannot:'Could not be settled'});
 for(const [id,value] of Object.entries({'og-goods':'fictional item','og-origin':'fictional origin','og-market':'EG'}))elem(id).value=value;
 const h={document:{getElementById:elem,createElement:()=>({textContent:''})},fetch(){return new Promise((resolve,reject)=>requests.push({resolve,reject}));}};
 runInNewContext(source,h);
 const form=elem('og-form'),submit=()=>form.handlers.submit({preventDefault(){}});
 const edit=(id,v,event='input')=>{elem(id).value=v;if(form.handlers[event])form.handlers[event]();};
 const response=(r,label='synthetic response')=>r.resolve({ok:true,json:async()=>({verdict:'cannot_say',message:label,rates:[],agreements:[]})});
 return {elem,requests,submit,edit,response};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('an existing synthetic origin result hides immediately when goods/origin changes',async()=>{
 const f=fixture();f.submit();assert.equal(f.requests.length,1);f.response(f.requests[0]);await tick();
 assert.equal(f.elem('og-out').hidden,false);
 f.edit('og-goods','new fictional item');assert.equal(f.elem('og-out').hidden,true);
 f.edit('og-origin','');f.submit();assert.equal(f.elem('og-out').hidden,true);assert.equal(f.requests.length,1);assert.equal(f.elem('og-status').textContent,'Could not check origin');
});
test('late obsolete origin response cannot repaint or re-enable a newer in-flight check',async()=>{
 const f=fixture();f.submit();f.edit('og-market','AU','change');assert.equal(f.elem('og-go').disabled,false);f.submit();
 assert.equal(f.requests.length,2);assert.equal(f.elem('og-go').disabled,true);
 f.response(f.requests[0],'old synthetic response');await tick();assert.equal(f.elem('og-out').hidden,true);assert.equal(f.elem('og-go').disabled,true);
 f.response(f.requests[1],'new synthetic response');await tick();assert.equal(f.elem('og-out').hidden,false);assert.equal(f.elem('og-go').disabled,false);assert.equal(f.elem('og-message').textContent,'new synthetic response');
});
test('obsolete origin failure does not overwrite status of a new submission',async()=>{
 const f=fixture();f.submit();f.edit('og-origin','second fictional origin');f.submit();f.requests[0].reject(new Error('synthetic failure'));await tick();
 assert.equal(f.elem('og-go').disabled,true);assert.equal(f.elem('og-status').textContent,'Reading fixture');
 f.response(f.requests[1]);await tick();assert.equal(f.elem('og-out').hidden,false);
});
