import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const src=fs.readFileSync(new URL('../atlas-pages/innovator.js',import.meta.url),'utf8');
const talk=src.slice(src.indexOf('/* ---- The conversation:'));
class Node{
  constructor(){this.disabled=false;this.hidden=false;this.value='';this.textContent='';this.children=[];this.events={};this.attrs={};this.nodes={};this.focused=0;}
  set innerHTML(s){this._html=s;this.children=[];}
  get innerHTML(){return (this._html||'')+this.children.map(n=>n.innerHTML).join('');}
  appendChild(n){this.children.push(n);}
  addEventListener(type,fn){this.events[type]=fn;}
  focus(){this.focused++;}
  setAttribute(key,value){this.attrs[key]=value;}
  removeAttribute(key){delete this.attrs[key];}
  querySelector(s){return this.nodes[s]||(this.nodes[s]=new Node());}
  click(){if(!this.disabled&&!this.hidden)this.events.click?.();}
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const STORE='atlas.innovator.talk.v1';
function fixture(initial){
 const nodes={}, storage=new Map(initial?[[STORE,JSON.stringify(initial)]]:[]), requests=[];
 const el=s=>nodes[s]||(nodes[s]=new Node());
 for(const id of ['tk-clear','tk-compose','tk-retry','tk-mic'])el(id).hidden=true;
 const c={console,document:{getElementById:el,createElement:()=>new Node(),documentElement:{lang:'en'}},window:{},localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},innovatorDisclosureConsent:{capture:()=>1,valid:()=>true,notice:()=>''},fetch:(url,options)=>new Promise((resolve,reject)=>requests.push({url,body:JSON.parse(options.body),resolve,reject}))};
 vm.runInNewContext(talk,c);
 function send(text){el('tk-input').value=text;el('tk-send').click();}
 function resolve(index,data,ok=true){requests[index].resolve({ok,json:async()=>data});}
 return {el,storage,requests,send,resolve,clear:()=>el('tk-clear').click()};
}
const benignDraft={title:'Fictional desk organiser',summary:'Paper organiser example',parts:[],assembly:[],use:'Organising paper'};
test('first pending public demo turn can clear, obsolete result never repaints or saves, newer turn stays busy',async()=>{
 const f=fixture();f.send('Fictional old question');assert.equal(f.el('tk-clear').hidden,false);
 f.el('tk-input').value='Unsent fictional text';f.clear();assert.equal(f.el('tk-input').value,'');assert.equal(f.el('tk-send').disabled,false);assert.equal(f.storage.has(STORE),false);
 assert.equal(f.el('tk-thread').innerHTML,'');f.send('Fictional new question');assert.equal(f.requests.length,2);
 f.resolve(0,{reply:'obsolete reply',ready:true});await tick();
 assert.equal(f.el('tk-send').disabled,true);assert.doesNotMatch(f.el('tk-thread').innerHTML,/obsolete/);assert.equal(f.storage.has(STORE),false);
 f.resolve(1,{reply:'current reply',ready:true});await tick();assert.equal(f.el('tk-send').disabled,false);
 assert.match(f.el('tk-thread').innerHTML,/current reply/);assert.doesNotMatch(f.storage.get(STORE),/obsolete|old question/);
});
test('cleared compose result and late rejection do not restore old draft, error or focus',async()=>{
 const f=fixture();f.send('Fictional question');f.resolve(0,{reply:'Ready',ready:true});await tick();
 f.el('tk-compose').click();assert.equal(f.requests[1].body.mode,'compose');f.clear();
 const focus=f.el('tk-input').focused;f.resolve(1,benignDraft);await tick();
 assert.equal(f.el('tk-out').innerHTML,'');assert.equal(f.storage.has(STORE),false);assert.equal(f.el('tk-compose').hidden,true);assert.equal(f.el('tk-input').focused,focus);
 f.send('New fictional question');f.clear();f.requests[2].reject(new Error('late failure'));await tick();
 assert.match(f.el('tk-status').textContent,/Cleared/);assert.equal(f.storage.has(STORE),false);
});
test('restored fictional draft exposes Clear; pending revision cannot repopulate on either success or refusal',async()=>{
 for(const ok of [true,false]){
  const f=fixture({messages:[{role:'user',content:'Fictional prior'}],invention:benignDraft});
  assert.equal(f.el('tk-clear').hidden,false);f.send('Fictional revision');assert.equal(f.requests[0].body.mode,'revise');f.clear();
  assert.equal(f.el('tk-out').innerHTML,'');f.resolve(0,ok?{...benignDraft,title:'Obsolete fictional revision',changed:['paper']}:{message:'Obsolete refusal'},ok);await tick();
  assert.equal(f.el('tk-out').innerHTML,'');assert.equal(f.el('tk-thread').innerHTML,'');assert.equal(f.storage.has(STORE),false);assert.match(f.el('tk-status').textContent,/Cleared/);
 }
});
