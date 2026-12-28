import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const root=new URL('../',import.meta.url);
const lab=fs.readFileSync(new URL('atlas-homz/homzdoctor/model-lab/lab.js',root),'utf8');
const fixture=lab.slice(lab.indexOf('const FIXTURE_LANGUAGE'),lab.indexOf('function show(){'));
const blocks=lab.slice(lab.indexOf('function showBlocks('),lab.indexOf('let fixtures='));
class Node {
 constructor(tag='text',text=''){this.tag=tag;this.data=text;this.children=[];this.lang=undefined;this.dir=undefined;}
 get textContent(){return this.data+this.children.map(c=>typeof c==='string'?c:c.textContent).join('');}
 set textContent(text){this.data=text;this.children=[];}
 replaceChildren(...children){this.data='';this.children=children;}
}
for(const locale of ['fr','de','es','ru','hi','zh-hans','en','ar'])test(locale+' known fixtures, mixed story language and unknown model output',()=>{
 const input=new Node('pre'),result=new Node('div');
 const context={input,result,document:{documentElement:{lang:locale},createElement:t=>new Node(t),createTextNode:t=>new Node('text',t)}};
 vm.runInNewContext(fixture+'\n'+blocks,context);
 const en={id:'cough',intake:{story:'FICTIONAL: mild dry cough for three days, no breathing difficulty'},labs:[]};
 context.showFixture(en);assert.equal(input.lang,'en');assert.equal(input.textContent,JSON.stringify(en,null,2));
 const ar={id:'throat-ar',intake:{story:'حالة خيالية: زوري بيوجعني وسخونية بقالي يومين'},labs:[]};
 context.showFixture(ar);assert.equal(input.lang,'en');assert.equal(input.textContent,JSON.stringify(ar,null,2));
 const story=input.children.find(x=>x.lang==='ar');assert.ok(story);assert.equal(story.dir,'rtl');assert.equal(story.textContent,JSON.stringify(ar.intake.story));
 context.showFixture({id:'future',intake:{story:'unverified'}});assert.equal(input.lang,'');assert.equal(input.children.some(x=>x.lang==='ar'),false);
 context.showFixture({id:'cough',intake:{story:'unverified changing fixture'}});assert.equal(input.lang,'');
 context.showBlocks([{text:'unverified model output'}]);assert.equal(result.children[0].lang,'');assert.equal(result.children[0].textContent,'unverified model output');
 context.showBlocks([{text:'fixed',lang:'en'},{text:'ثابت',lang:'ar'}]);
 assert.equal(result.children[0].lang,'en');assert.equal(result.children[0].dir,'ltr');
 assert.equal(result.children[1].lang,'ar');assert.equal(result.children[1].dir,'rtl');
});
for(const locale of ['fr','de','es','ru','hi','zh-hans','en','ar'])test(locale+' handover language boundary preserves existing copy and print control',async()=>{
 globalThis.document={documentElement:{lang:locale}};
 const {handoverCard}=await import('../atlas-homz/homzdoctor/render.js?locale='+locale);
 const story='synthetic fixturé <not executable>';
 const html=handoverCard({intake:{story},triage:{level:'routine'}},{screened:false});
 if(!['en','ar'].includes(locale)) {
  assert.match(html,/<section class="hd-card hd-handover" data-handover="1" lang="en" dir="ltr">/);
  assert.match(html,/<span lang="" dir="auto">synthetic fixturé &lt;not executable&gt;<\/span>/);
 } else {
  assert.doesNotMatch(html,/data-handover="1" lang=/);
  assert.doesNotMatch(html,/<span lang="" dir="auto">/);
 }
 assert.match(html,/data-act="print"/);
 assert.ok(html.includes(locale==='ar'?'دي مش روشتة.':'Not a prescription.'));
});

