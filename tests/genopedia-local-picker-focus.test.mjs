import test from 'node:test';
import assert from 'node:assert/strict';
import {createSequenceTools} from '../atlas-genopedia/sequence-tools-ui.mjs';
class MockNode{
 constructor(tag,text=''){this.tagName=tag;this.data=text;this.children=[];this.attrs={};this.style={};this.clicks=0;}
 click(){this.clicks++;}
 setAttribute(k,v){this.attrs[k]=v;}
 append(...x){this.children.push(...x);}
 replaceChildren(...x){this.children=x;}
 find(pred){if(pred(this))return this;return this.children.map(c=>c.find(pred)).find(Boolean);}
}
test('localized native picker button has visible focus, a 44px target and one local chooser',()=>{
 const oldN=globalThis.Node,oldD=globalThis.document;
 globalThis.Node=MockNode;globalThis.document={createElement:t=>new MockNode(t),createTextNode:t=>new MockNode('#text',t)};
 try{
  for(const lang of ['en','ar','fr','es','de','ru','hi','zh-hans']){
   const page=createSequenceTools(lang);
   const file=page.find(n=>n.attrs.id==='seq-quality-file');
   const proxy=page.find(n=>n.attrs.id==='seq-quality-pick');
   assert.equal(file.attrs.type,'file');assert.equal(file.hidden,true);assert.equal(file.attrs.tabindex,'-1');
   assert.match(file.style.cssText,/display:none/);assert.equal(proxy.tagName,'button');assert.equal(proxy.attrs.type,'button');assert.equal(proxy.attrs.tabindex,undefined);
   assert.ok(proxy.children[0].data);assert.equal(file.clicks,0);proxy.onclick();assert.equal(file.clicks,1);
   assert.match(proxy.style.cssText,/min-height:44px/);
   proxy.onfocus();assert.equal(proxy.style.outline,'2px solid currentColor');assert.equal(proxy.style.outlineOffset,'3px');
   proxy.onblur();assert.equal(proxy.style.outline,'');assert.equal(proxy.style.outlineOffset,'');
  }
 }finally{globalThis.Node=oldN;globalThis.document=oldD;}
});
