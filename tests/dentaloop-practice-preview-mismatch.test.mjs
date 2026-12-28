import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const lab=fs.readFileSync(new URL('../atlas-dentaloop/lab/denta.js',import.meta.url),'utf8');
const studio=fs.readFileSync(new URL('../atlas-dentaloop/assets/crown-studio.js',import.meta.url),'utf8');
const delegated=studio.slice(studio.indexOf('function registerDocListeners()'),studio.indexOf('/* ---------------- copy'));
const removal=lab.slice(lab.indexOf('function clearCaseFilePreview(){'),lab.indexOf('function readStl(f){'));
const practice=lab.slice(lab.indexOf('async function pickPracticeStl(file){'),lab.indexOf('/* ------------------------------------------------------------ radiograph'));
function fixture(){
 let selection=null,clears=0,listener,reads=[],notices=[],matches=[];
 const el={id:'stl',value:'',files:[]};
 const st={gen:2,pending:false,practiceExpected:{fixture:true}};
 const h={STUDIO:{instance:{loadFile(file){selection={kind:'file',file}}},docL:{added:0}},DOC_LISTENERS:[],
  document:{getElementById:()=>el,addEventListener(_type,fn){listener=fn}},window:{crownStudio:{clearSelectedFile(){if(selection?.kind!=='file')return false;selection=null;clears++;return true}}},
  st,refreshFile(){},practiceSay(x){notices.push(x)},DentaStl:{LIMIT:1e6},
  root:{DentaPracticeTransfer:{match:()=>new Promise(resolve=>matches.push(resolve))}},
  readStl(file){reads.push(file)}};
 vm.runInNewContext(delegated+removal+practice+'\nregisterDocListeners()',h);
 function pick(file){el.value=file.name;el.files=[file];listener({target:el});return h.pickPracticeStl(file);}
 return {pick,st,el,matches,reads,notices,selection:()=>selection,clears:()=>clears,example(){selection={kind:'example'}}};
}
test('rejected fictional practice file clears the preview selected by the capture listener',async()=>{
 const f=fixture(),file={name:'fictional-a.stl'};
 const pending=f.pick(file);assert.equal(f.selection().file,file);assert.equal(f.st.pending,true);assert.equal(f.clears(),0);
 f.matches[0](false);await pending;
 assert.equal(f.selection(),null);assert.equal(f.clears(),1);assert.equal(f.st.file,null);assert.equal(f.st.fileBlob,null);assert.equal(f.st.pending,false);
 assert.equal(f.el.value,'');assert.deepEqual(f.reads,[]);assert.equal(f.notices.at(-1),9);
});
test('a matching fictional practice file remains selected, and proceeds to existing file reader',async()=>{
 const f=fixture(),file={name:'fictional-b.stl'};
 const pending=f.pick(file);assert.equal(f.clears(),0);f.matches[0](true);await pending;
 assert.equal(f.selection().file,file);assert.equal(f.clears(),0);assert.deepEqual(f.reads,[file]);
});
test('late rejected result does not clear the newer file or independently chosen worked example',async()=>{
 const f=fixture(),first={name:'fictional-old.stl'},second={name:'fictional-new.stl'};
 const a=f.pick(first),b=f.pick(second);f.matches[0](false);await a;
 assert.equal(f.selection().file,second);assert.equal(f.clears(),0);
 f.example();f.matches[1](false);await b;
 assert.equal(f.selection().kind,'example');assert.equal(f.clears(),0);assert.equal(f.st.pending,false);
});
