import test from 'node:test';
import assert from 'node:assert/strict';
import {createSequenceTools} from '../atlas-genopedia/sequence-tools-ui.mjs';
class MockNode {
 constructor(tag,text=''){this.tagName=tag;this.data=text;this.children=[];this.attrs={};this.style={};this._value='';this.files=[];}
 setAttribute(k,v){this.attrs[k]=v;}
 append(...x){this.children.push(...x);}
 replaceChildren(...x){this.children=[...x];}
 get textContent(){return this.data+this.children.map(c=>c.textContent).join('');}
 set value(v){this._value=v;if(v===''&&this.tagName==='input')this.files=[];}
 get value(){return this._value;}
 choose(path,blob){ // Model browser change dispatch only when selection differs.
   if(this.value===path)return false;
   this._value=path;this.files=[blob];this.onchange?.();return true;
 }
 find(id){if(this.attrs.id===id)return this;return this.children.map(c=>c.find(id)).find(Boolean);}
}
const originalNode=globalThis.Node,originalDocument=globalThis.document;
globalThis.Node=MockNode;
globalThis.document={createElement:t=>new MockNode(t),createTextNode:t=>new MockNode('#text',t)};
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const fq=(letters)=>new Blob(['@synthetic\n'+letters+'\n+\n'+'I'.repeat(letters.length)+'\n']);
test('same local pathname can be reselected after success or error; old asynchronous result never wins',async()=>{
 try{
  const page=createSequenceTools('en'),file=page.find('seq-quality-file'),out=page.find('seq-quality-result');
  const path='C:\\fakepath\\sample.fastq';
  assert.equal(file.choose(path,fq('AC')),true);
  await tick();
  assert.match(out.textContent,/Results/);assert.equal(file.value,'');
  assert.equal(file.choose(path,new Blob(['invalid'])),true);await tick();
  assert.match(out.textContent,/Select a valid file/);assert.equal(file.value,'');
  let resolve;
  const slow={size:12,arrayBuffer:()=>new Promise(r=>{resolve=r;})};
  assert.equal(file.choose(path,slow),true);
  assert.equal(file.choose(path,fq('ACGT')),true);await tick();
  const latest=out.textContent;assert.match(latest,/Results/);assert.match(latest,/Total letters4/);
  resolve(await fq('AC').arrayBuffer());await tick();
  assert.equal(out.textContent,latest);assert.equal(file.value,'');
 }finally{
  globalThis.Node=originalNode;globalThis.document=originalDocument;
 }
});

