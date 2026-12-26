import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const src=readFileSync(new URL('../atlas-pages/procad.js',import.meta.url),'utf8');
const limits={source:5_000_000,vertices:100_000,faces:90_000};
const fragment=(s,a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)));
const parse=new Function('MESH_LIMITS',fragment(src,'function dedupe(triples)','  function parseOBJ(text)')+';return parseSTL;')(limits);
const binary=(n,decl=n,val=0,header='solid sample')=>{const b=new ArrayBuffer(84+50*n),d=new DataView(b);new Uint8Array(b).set(Buffer.from(header),0);d.setUint32(80,decl,true);for(let i=0;i<n;i++)for(const [j,x] of [val,0,0,1,0,0,0,1,0].entries())d.setFloat32(96+i*50+j*4,x,true);return b;};
const ascii=t=>new TextEncoder().encode(t).buffer;
const valid='solid x\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid x';
test('binary solid/facet header accepted',()=>assert.equal(parse(binary(1,1,0,'solid facet')).tris.length,1));
test('truncated binary refused',()=>assert.throws(()=>parse(binary(1,100))));
test('NaN coordinate refused',()=>assert.throws(()=>parse(binary(1,1,NaN))));
test('strict ASCII accepted',()=>assert.equal(parse(ascii(valid)).tris.length,1));
test('ASCII missing facet end refused',()=>assert.throws(()=>parse(ascii(valid.replace('endfacet\n','')))));
test('ASCII huge coordinate refused',()=>assert.throws(()=>parse(ascii(valid.replace('vertex 0 0 0','vertex 1e308 0 0')))));
test('oversized binary refused before parse',()=>assert.throws(()=>parse(new ArrayBuffer(limits.source+1))));
test('duplicate and collinear facets refused',()=>{
 assert.throws(()=>parse(ascii(valid.replace('vertex 1 0 0','vertex 0 0 0'))));
 assert.throws(()=>parse(ascii(valid.replace('vertex 0 1 0','vertex 2 0 0'))));
});
test('nonfinite binary normal is refused',()=>{const b=binary(1);new DataView(b).setFloat32(84,NaN,true);assert.throws(()=>parse(b));});
function svg(state,res,unitKnown=false){return new Function('state','unitKnown','LANG','L','res',fragment(src,'function sectionSvg(res)','  /* The note helper')+';return sectionSvg(res);')(state,unitKnown,'en',(k,d)=>d,res);}
const state={name:'a<&"><script>alert(1)</script>.obj',integrity:{valid:true}};
const res={loops:[[[0,0,0],[1,0,0],[1,0,1]]],unresolved:false};
test('SVG filename escaped and no physical-scale assumption',()=>{const out=svg(state,res);assert.match(out,/&lt;&amp;&quot;&gt;&lt;script&gt;/);assert.doesNotMatch(out,/<script>|1 mm = 1 unit/);});
test('SVG refuses unresolved or invalid sections',()=>{assert.equal(svg(state,{...res,unresolved:true}),'');assert.equal(svg({...state,integrity:{valid:false}},res),'');});
function exportHarness(){
 let cb,saved=false,data,filename,resolve;
 const element={addEventListener:(event,f)=>{cb=f},setAttribute:()=>{}};
 const document={getElementById:()=>element,createElement:()=>({click(){saved=true;filename=this.download}}),body:{appendChild(){},removeChild(){}}};
 const oldState={name:'A.stl',frameVerts:[],tris:Array(12),integrity:{valid:true},labelWords:['x','y','z']};
 const oldSlice={h:10,area:400,perimeter:80,width:20,depth:20,refused:false};
 const mod={toCsv(x){data=x;return 'csv'},buildRows:x=>x};
 const handler=fragment(src,"var ex = document.getElementById('pc-export');","  window.atlasProCAD = {").replace("import('/lib/procad/measure-export.mjs')","deferred");
 const f=new Function('document','L','state','measure','meshStateWords','unitKnown','lastSlice','LANG','Blob','URL','setTimeout','deferred','exportEpoch',handler+';return {invalidate(){exportEpoch++}};');
 const p=new Promise(r=>resolve=r);
 const h=f(document,(k,d)=>d,oldState,()=>({maxX:20,minX:0,maxY:20,minY:0,maxZ:20,minZ:0,vol:8000,area:2400}),()=>'',false,oldSlice,'en',Blob,{createObjectURL:()=>'',revokeObjectURL:()=>{}},()=>{},p,100);
 return {cb,oldState,oldSlice,h,resolve:()=>resolve(mod),saved:()=>saved,data:()=>data,filename:()=>filename};
}
test('stale asynchronous export cancelled',async()=>{const h=exportHarness();h.cb();h.oldState.name='B.stl';h.oldState.tris=Array(10);h.oldSlice.area=100;h.h.invalidate();h.resolve();await new Promise(r=>setImmediate(r));assert.equal(h.saved(),false);});
test('unchanged export uses snapshot, actual triangle count and no invented physical unit',async()=>{const h=exportHarness();h.cb();h.resolve();await new Promise(r=>setImmediate(r));assert.equal(h.saved(),true);assert.equal(h.filename(),'A-measurements.csv');assert.equal(h.data().mesh,'A.stl');assert.equal(h.data().tris,12);assert.equal(h.data().slice.area,400);assert.equal(h.data().unitKnown,false);assert.doesNotMatch(h.data().notes[0],/millimetres assumed/);});
test('failed import disables stale downloads and leaves the last good file named',()=>{
 const loadCode=fragment(src,'var meshGen =',"  input.addEventListener('change'");
 let mesh='prior.obj',messages=[],readers=[],input={value:'bad.stl'};
 const buttons={};const button=id=>buttons[id]||(buttons[id]={disabled:false,hidden:false,textContent:'',setAttribute(){this.disabled=true},removeAttribute(){this.disabled=false}});
 const window={atlasProCAD:{meshName:()=>mesh,invalidateExports(){},example:()=>{mesh='example'},apply(){},draw(){}}};const document={getElementById:button};
 class FileReader{constructor(){readers.push(this)}abort(){}readAsArrayBuffer(){}readAsText(){}}
 const f=new Function('window','document','input','FileReader','MESH_LIMITS','say','scaleWarning','parseSTL','parseOBJ','t','word','fillCopy',loadCode+';return {load,syncDownloads,cancelPending};')(window,document,input,FileReader,limits,(...a)=>messages.push(a),()=>{},()=>{throw Error('invalid')},()=>{throw Error('invalid')},{},(k,d)=>d,(t,m)=>String(t).replace(/\{(\w+)\}/g,(x,k)=>m[k]==null?'':String(m[k])));
 f.syncDownloads(false);assert.equal(button('pc-export').disabled,false);assert.equal(button('pc-svg').disabled,false);
 f.load({name:'bad.stl',size:84});assert.equal(button('pc-export').disabled,true);readers[0].onload();assert.equal(button('pc-svg').disabled,true);assert.equal(mesh,'prior.obj');assert.equal(input.value,'');assert.equal(button('pc-export').disabled,true);assert.equal(messages.at(-1)[1],true);f.cancelPending();assert.equal(button('pc-svg').disabled,true);
});
test('exact slice is clamped in model units in all eight locales, typed value corrected on blur',()=>{
 const code=fragment(src,"  var exactMm = document.getElementById('pc-slice-mm');","  var slice = document.getElementById('pc-slice');");
 for(const lang of ['en','ar','es','de','fr','ru','hi','zh-hans']){
  const handlers={},attrs={},label={textContent:'legacy mm'};
  const exact={value:'999999',addEventListener:(name,f)=>{handlers[name]=f},setAttribute:(name,value)=>{attrs[name]=value}};
  const slider={value:''},state={height:0.001};
  const doc={getElementById:x=>x==='pc-slice-mm'?exact:slider,querySelector:()=>label};
  const run=new Function('document','state','LANG','unitKnown','paintSlice','draw','L', 'var sliceFrac=0.5,sliceOn=true;'+code+';return ()=>sliceFrac;');
  const frac=run(doc,state,lang,false,()=>{},()=>{},(k,d)=>d);
  handlers.input();assert.equal(frac(),0.999);handlers.blur();assert.equal(Number(exact.value),0.000999);
  assert.equal(label.textContent,attrs['aria-label']);assert.notEqual(label.textContent,'legacy mm');assert.equal(attrs.step,'any');
  exact.value='';handlers.input();assert.equal(frac(),0.999);
 }
});
test('uncalibrated import never guesses dimensions in millimetres',()=>{
 const code=fragment(src,'function scaleWarning()','  function dedupe(triples)');
 const node={hidden:false,textContent:'stale'};
 new Function('document',code+';scaleWarning();')({getElementById:()=>node});
 assert.equal(node.textContent,'');assert.equal(node.hidden,true);
});
