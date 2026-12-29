import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const src=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
function mock(tag,attrs={},...children){return {tag,attrs,children,style:{},calls:0,click(){this.calls++;}};}
for(const [file,start,end,name,button,input] of [
 ['atlas-genopedia/sequence-tools-ui.mjs'," const file=node('input'"," const out=node",'quality','seq-quality-pick','seq-quality-file'],
 ['atlas-genopedia/profile.mjs',"  const fileInput=el('input'","  /* The file's own line",'analysis','seq-analysis-pick','seq-analysis-file']
]){
 test(name+' local picker uses one native keyboard-operable button, preserves localized input name',()=>{
  const s=src(file);const fragment=s.slice(s.indexOf(start),s.indexOf(end,s.indexOf(start)));
  for(const lang of ['en','ar','fr','es','de','ru','hi','zh-hans']){
   const label='localized '+lang;
   const execute=new Function('node','el','lang','c','sequenceToolLabels','fileCopy',fragment+'\nreturn fileLabel;');
   const wrap=execute(mock,mock,lang,[null,null,null,label],{[lang]:{pick:label},en:{pick:label}},()=>label);
   const [native,trigger]=wrap.children;
   assert.equal(native.attrs.id,input);assert.equal(native.attrs.type,'file');assert.equal(native.attrs['aria-label'],label);
   assert.equal(native.attrs.tabindex,'-1');assert.equal(native.hidden,true);assert.match(native.style.cssText,/display:none/);
   assert.equal(trigger.tag,'button');assert.equal(trigger.attrs.type,'button');assert.equal(trigger.attrs.id,button);
   assert.equal(trigger.children[0],label);assert.match(trigger.style.cssText,/min-height:44px/);
   trigger.onfocus();assert.equal(trigger.style.outline,'2px solid currentColor');assert.equal(trigger.style.outlineOffset,'3px');trigger.onblur();assert.equal(trigger.style.outline,'');assert.equal(trigger.style.outlineOffset,'');
   assert.equal(native.calls,0);trigger.onclick();assert.equal(native.calls,1);trigger.onclick();assert.equal(native.calls,2);
  }
  if(name==='quality'){assert.match(s,/file\.onchange=\(\)=>\{void load\(\);\}/);assert.match(s,/readBoundedFile\(chosen\)/);}
  else assert.match(s,/wireFileInput\(\{document,input:fileInput,lang/);
 });
}
