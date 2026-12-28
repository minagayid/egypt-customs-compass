import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as realThree from '../atlas-pages/three.module.js';

const src = fs.readFileSync(new URL('../atlas-dentaloop/assets/crown-studio.js', import.meta.url), 'utf8');
const THREE = {...realThree, WebGLRenderer: class { constructor(){ throw new Error('No canvas renderer in offline test'); } }};
class Element {
  constructor() { this.attrs={}; this.handlers={}; this.children=[]; this.nodes={}; this.style={}; this.dataset={}; this.disabled=false; this.textContent=''; this.value=''; }
  set innerHTML(html) {
    this.html=html;
    if (html.includes('data-clear-studio') || html.includes('data-example')) {
      for (const [selector, value] of Object.entries({'[data-gap]':'30','[data-thick]':'120','[data-tilt]':'0','[data-kind]':'auto'})) this.querySelector(selector).value=value;
      this.querySelector('[data-download]').disabled=html.includes('data-download disabled');
      this.querySelector('[data-clear-studio]').disabled=html.includes('data-clear-studio disabled');
    }
  }
  get innerHTML(){return this.html||'';}
  querySelector(s){return this.nodes[s]||(this.nodes[s]=new Element());}
  querySelectorAll(s){return s==='dt,dd'?[...this.children]:[];}
  appendChild(el){this.children.push(el);el.parentElement=this;return el;}
  append(...els){els.forEach(el=>this.appendChild(el));}
  replaceChildren(...els){this.children=[];this.append(...els);}
  remove(){if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(x=>x!==this);}
  addEventListener(type,fn){this.handlers[type]=fn;}
  removeEventListener(){}
  setAttribute(k,v){this.attrs[k]=String(v);}
  removeAttribute(k){delete this.attrs[k];}
  getAttribute(k){return this.attrs[k]??null;}
  closest(){return null;}
  focus(){this.focused=true;}
  async click(){if(!this.disabled && this.handlers.click)await this.handlers.click({currentTarget:this});}
}
function setup(locale) {
  const docEl=new Element();docEl.lang=locale;
  const caseList={reference:'fictional-unchanged'};
  let pending, resolvePending;
  const noFetchExceptFixture = async url=>{
    if(url.endsWith('prepared-tooth-library.json'))return {ok:false};
    assert.equal(url,'/dentaloop/assets/prepared-36-G1-R-1-A.stl');
    return pending;
  };
  const c={console,THREE,document:{documentElement:docEl,head:new Element(),querySelector:()=>null,createElement:()=>new Element(),addEventListener:()=>{},readyState:'complete'},
    addEventListener:()=>{},removeEventListener:()=>{},location:{pathname:'/',href:'http://fixture/'},navigator:{language:locale},fetch:noFetchExceptFixture,AbortController,
    HTMLCanvasElement:class{},requestAnimationFrame:()=>0,setTimeout,clearTimeout,URL,Blob};
  c.window=c;c.globalThis=c;
  vm.runInNewContext(src,c,{filename:'crown-studio.js'});
  const root=new Element();
  c.AtlasCrownStudio.mount(root);
  const wrap=root.children[0];
  const node=s=>wrap.querySelector(s);
  const {toSTL}=c.AtlasCrownStudio;
  const synthetic=toSTL(new Float32Array([0,0,0,4,0,0,0,4,0,0,0,4]),new Uint32Array([0,2,1,0,1,3,1,2,3,2,0,3]));
  const serveClosed=()=>({ok:true,arrayBuffer:async()=>synthetic});
  return {c,node,wrap,docEl,caseList,loadFile:root._csLoadFile,prepareFixture:()=>{pending=new Promise(r=>{resolvePending=()=>r(serveClosed());});},resolve:()=>resolvePending()};
}
const labels={en:'Clear studio preview',ar:'مسح معاينة التصميم',fr:'Effacer l’aperçu du studio',de:'Studio-Vorschau leeren',es:'Borrar vista previa del estudio',ru:'Очистить предпросмотр в студии',hi:'स्टूडियो का पूर्वावलोकन साफ़ करें','zh-hans':'清除设计预览'};
for (const [locale,label] of Object.entries(labels)) test(locale+' generated example clears real studio state',async()=>{
  const {c,node,wrap,docEl,caseList}=setup(locale);
  const clear=node('[data-clear-studio]'),dl=node('[data-download]'),example=node('[data-example]');
  assert.ok(wrap.innerHTML.includes('data-clear-studio disabled>'+label+'<'));
  assert.equal(clear.disabled,true);assert.equal(dl.disabled,true);
  await example.click();
  assert.equal(clear.disabled,false);assert.equal(dl.disabled,false);assert.ok(node('.cs-out').children.length);
  assert.equal(c.crownStudio.counters().selection.kind,'example');
  await clear.click();
  assert.equal(clear.disabled,true);assert.equal(dl.disabled,true);assert.equal(node('.cs-out').children.length,0);
  assert.ok(example.focused);assert.equal(c.crownStudio.counters().selection.kind,null);
  assert.equal(c.crownStudio.counters().selection.designed,0);
  assert.equal(docEl.getAttribute('data-atlas-busy'),null);
  assert.equal(node('[data-example-note]').textContent,c.AtlasCrownStudio.selectionCopy(null,'idle',false).note);
  assert.equal(caseList.reference,'fictional-unchanged');
});
test('licensed-selection refusal using synthetic closed geometry can clear; pending read stays stale',async()=>{
  const {c,node,prepareFixture,resolve}=setup('en');
  const clear=node('[data-clear-studio]'),dl=node('[data-download]'),licensed=node('[data-licensed]');
  prepareFixture();let selected=licensed.click();resolve();await selected;
  assert.equal(c.crownStudio.counters().selection.kind,'licensed');assert.equal(dl.disabled,true);assert.equal(clear.disabled,false);
  assert.equal(c.crownStudio.counters().selection.designed,0);
  await clear.click();
  assert.equal(c.crownStudio.counters().selection.kind,null);assert.equal(dl.disabled,true);
  prepareFixture();selected=licensed.click();
  assert.equal(c.crownStudio.counters().selection.pending,true);await clear.click();resolve();await selected;
  assert.equal(c.crownStudio.counters().selection.pending,false);assert.equal(c.crownStudio.counters().selection.kind,null);
  assert.equal(clear.disabled,true);assert.equal(dl.disabled,true);assert.equal(node('.cs-out').children.length,0);
});
test('preview clear is scoped to the studio DOM and does not call case handlers',()=>{
  const clear=src.slice(src.indexOf('function clearResult()'),src.indexOf('function setControlsEnabled'));
  assert.match(clear,/wrap.querySelector\('input\[type=file\]'\)/);
  assert.doesNotMatch(clear,/removeStl|#stl|localStorage|fetch\(/);
});

test('case-file removal clears only file-derived preview, and cancels a delayed local selection',async()=>{
  const {c,node,loadFile,prepareFixture,resolve}=setup('en');
  const dl=node('[data-download]'),example=node('[data-example]');
  await example.click();assert.equal(dl.disabled,false);
  assert.equal(c.crownStudio.clearSelectedFile(),false);
  assert.equal(c.crownStudio.counters().selection.kind,'example');assert.equal(dl.disabled,false);
  prepareFixture();let licensed=node('[data-licensed]').click();resolve();await licensed;
  assert.equal(c.crownStudio.clearSelectedFile(),false);
  assert.equal(c.crownStudio.counters().selection.kind,'licensed');assert.equal(dl.disabled,true);
  const model=c.AtlasCrownStudio.exampleScan();
  const bytes=c.AtlasCrownStudio.toSTL(model.pos,model.idx);
  await loadFile({name:'synthetic.stl',size:bytes.byteLength,arrayBuffer:async()=>bytes});
  assert.equal(c.crownStudio.counters().selection.kind,'file');
  assert.equal(dl.disabled,false);
  assert.equal(c.crownStudio.clearSelectedFile(),true);
  assert.equal(c.crownStudio.counters().selection.kind,null);assert.equal(dl.disabled,true);
  assert.equal(node('.cs-out').children.length,0);
  let finish;const pending=loadFile({name:'synthetic-late.stl',size:bytes.byteLength,arrayBuffer:()=>new Promise(r=>{finish=r;})});
  assert.equal(c.crownStudio.counters().selection.pending,true);
  assert.equal(c.crownStudio.clearSelectedFile(),true);finish(bytes);await pending;
  assert.equal(c.crownStudio.counters().selection.kind,null);assert.equal(c.crownStudio.counters().selection.pending,false);
  assert.equal(dl.disabled,true);assert.equal(node('.cs-out').children.length,0);
});
test('only explicit removal/clear calls feed the studio reset; new-file preparation does not',()=>{
  const lab=fs.readFileSync(new URL('../atlas-dentaloop/lab/denta.js',import.meta.url),'utf8');
  assert.match(lab,/function removeStl\(clearPreview\)\{[\s\S]*?if\(clearPreview\)clearCaseFilePreview\(\)/);
  assert.match(lab,/\$\('stl-remove'\)\.onclick=function\(\)\{removeStl\(true\)/);
  assert.match(lab,/\$\('cl'\)\.onclick=function\(\)\{clearCaseFilePreview\(\)/);
  assert.match(lab,/removeStl\(\);var gen=st.gen;st.pending=true/);
});
