import test from 'node:test';
import assert from 'node:assert/strict';
import {createSequenceTools} from '../atlas-genopedia/sequence-tools-ui.mjs';
class MockNode{
 constructor(tag,text=''){this.tagName=tag;this.data=text;this.children=[];this.attrs={};this.style={};}
 setAttribute(k,v){this.attrs[k]=v;}
 append(...x){this.children.push(...x);}
 replaceChildren(...x){this.children=x;}
 find(pred){if(pred(this))return this;return this.children.map(c=>c.find(pred)).find(Boolean);}
}
test('localized native picker visibly indicates focus on its proxy and has a 44px target',()=>{
 const oldN=globalThis.Node,oldD=globalThis.document;
 globalThis.Node=MockNode;globalThis.document={createElement:t=>new MockNode(t),createTextNode:t=>new MockNode('#text',t)};
 try{
  for(const lang of ['en','ar','fr','es','de','ru','hi','zh-hans']){
   const page=createSequenceTools(lang);
   const label=page.find(n=>n.tagName==='label'&&n.children.some(c=>c.attrs.id==='seq-quality-file'));
   const file=label.children[0],proxy=label.children[1];
   assert.equal(file.attrs.type,'file');assert.match(file.style.cssText,/clip-path:inset\(50%\)/);
   assert.match(proxy.style.cssText,/min-height:44px/);
   file.onfocus();assert.equal(proxy.style.outline,'2px solid currentColor');assert.equal(proxy.style.outlineOffset,'3px');
   file.onblur();assert.equal(proxy.style.outline,'');assert.equal(proxy.style.outlineOffset,'');
  }
 }finally{globalThis.Node=oldN;globalThis.document=oldD;}
});
