// Offline component test: actual browser script and generator ids; no network, no WebGL.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const src=readFileSync(new URL('../atlas-pages/procad.js',import.meta.url),'utf8').replace(/^import .*$/gm,'');
const gen=readFileSync(new URL('../scripts/build-atlas-pages.py',import.meta.url),'utf8');
const demo=gen.slice(gen.indexOf('def demo_procad(t):'),gen.indexOf('\ndef ',gen.indexOf('def demo_procad(t):')+1));
const ids=[...demo.matchAll(/id="(pc-[^"]+)"/g)].map(m=>m[1]);
const ratioIds=['pc-example-w-ratio','pc-example-h-ratio','pc-example-d-ratio','pc-example-slice-ratio','pc-example-perim-ratio','pc-example-wd-ratio','pc-example-section-ratio'];
const ctx=new Proxy({direction:'ltr'},{get:(o,k)=>k in o?o[k]:()=>{},set:(o,k,v)=>(o[k]=v,true)});
function node(id=''){
  const attrs={},handlers={};
  const n={id,textContent:'',hidden:false,value:'',disabled:false,children:[],attrs,handlers,
    width:760,height:560,getContext:()=>ctx,appendChild(v){this.children.push(v);this.textContent+=v.textContent||'';},
    addEventListener(k,f){(handlers[k] ||= []).push(f);}, fire(k,e={}){for(const f of handlers[k]||[])f({preventDefault(){},...e});},
    setAttribute(k,v){attrs[k]=String(v);if(k==='disabled')this.disabled=true;},
    getAttribute:k=>attrs[k]??null,removeAttribute(k){delete attrs[k];if(k==='disabled')this.disabled=false;},
    closest(){return this.parentNode},parentNode:{nextElementSibling:{textContent:''},appendChild(){},removeChild(){}}
  };return n;
}
function mount(lang){
  const copy=JSON.parse(readFileSync(new URL('../atlas-copy/procad/'+lang+'.json',import.meta.url),'utf8'));
  const nodes=Object.fromEntries(ids.map(id=>[id,node(id)]));
  const get=id=>nodes[id]||null;
  nodes['pc-badge'].setAttribute('data-example','example mesh');
  nodes['pc-slice-mm'].value='4.3';
  const label=node(),heading=node();heading.textContent='ProCAD';
  const downloads=[];
  let currentBlob=null,raf=null;
  const body=node();body.removeChild=()=>{};
  const doc={documentElement:{lang},activeElement:null,getElementById:get,body,
    querySelector(sel){if(sel==='h1')return heading;if(sel==='label[for="pc-slice-mm"]')return label;return null;},
    createTextNode:text=>({textContent:text}),
    createElement(tag){
      const n=node();n.click=()=>{if(tag==='a')downloads.push({name:n.download,blob:currentBlob});};
      return n;
    }
  };
  // Status elements created by handlers are allowed in this component.
  body.appendChild=x=>{if(x.id)nodes[x.id]=x;};
  for(const n of Object.values(nodes))n.parentNode.appendChild=x=>{if(x.id)nodes[x.id]=x;};
  const win={atlasI18n:()=>copy};
  new Function('window','document','getComputedStyle','matchMedia','requestAnimationFrame','cancelAnimationFrame','Blob','URL','setTimeout','fetch',
    src)(win,doc,()=>({getPropertyValue:()=> '#0f6b52'}),()=>({matches:false}),f=>(raf=f,1),()=>{raf=null;},Blob,
    {createObjectURL:b=>(currentBlob=b,'blob:test'),revokeObjectURL(){}},()=>{},()=>{throw Error('network forbidden')});
  return {nodes,win,downloads,frame:()=>raf?.()};
}
const uniso=s=>s.replace(/[\u2066\u2069]/g,'');
const vals=(node,lang='en')=>[...uniso(node.textContent).matchAll(/[+-]?\d+(?:[.,]\d+)?/g)].map(m=>Number(m[0].replace(',','.')));
const near=(a,b,eps=.001)=>assert.ok(Math.abs(a-b)<eps, a+' ≈ '+b);
const locales=['en','ar','de','es','fr','hi','ru','zh-hans'];
const scaleCopy=JSON.parse(src.match(/var EXAMPLE_SCALE_WORDS = (\{.*\});/)[1]);
test('all eight locale generator labels and ratio controls exist; no duplicate ratio id',()=>{
  assert.equal(new Set(ids).size,ids.length);
  for(const id of ratioIds.concat('pc-example-view'))assert.equal(ids.filter(x=>x===id).length,1);
  assert.match(demo,/aria-describedby="pc-desc pc-example-view"/);
  assert.match(demo,/pc-slice-mm[^>]+aria-describedby="pc-example-slice-ratio"/);
});
for(const lang of locales)test('generated example mounts and scoped scale updates ('+lang+')',async()=>{
  const {nodes:n,win,downloads}=mount(lang);
  assert.equal(win.atlasProCAD.meshName(),'example');
  for(const id of ratioIds){assert.ok(n[id].textContent,id);assert.equal(n[id].hidden,false);}
  near(vals(n['pc-example-w-ratio'])[0],1.084);
  near(vals(n['pc-example-h-ratio'])[0],1);
  near(vals(n['pc-example-d-ratio'])[0],1.084);
  near(vals(n['pc-example-slice-ratio'])[0],.5);
  assert.equal(n['pc-mm-w'].hidden,true);assert.equal(n['pc-mu-w'].hidden,false);
  assert.equal(n['pc-export'].disabled,true);assert.equal(n['pc-svg'].disabled,false);
  const initial=n['pc-example-view'].textContent;
  n['pc-canvas'].fire('keydown',{key:'ArrowRight'});
  assert.notEqual(n['pc-example-view'].textContent,initial);
  n['pc-zoom'].value='140';n['pc-zoom'].fire('input');
  near(vals(n['pc-example-view']).at(-1),140);
  n['pc-slice-mm'].value='2';n['pc-slice-mm'].fire('input');
  near(vals(n['pc-example-slice-ratio'])[0],.233);
  near(vals(n['pc-example-section-ratio'])[0],.233);
  const before=n['pc-example-perim-ratio'].textContent;
  n['pc-slice'].value='70';n['pc-slice'].fire('input');
  near(vals(n['pc-example-slice-ratio'])[0],.7);
  assert.notEqual(n['pc-example-perim-ratio'].textContent,before);
  n['pc-reset'].fire('click');
  near(vals(n['pc-example-slice-ratio'])[0],.5);
  assert.equal(n['pc-example-view'].textContent,initial);
  n['pc-svg'].fire('click');
  assert.equal(downloads.length,1);
  const svg=await downloads[0].blob.text();
  assert.match(svg,/<svg /);assert.match(svg,/<desc>/);
  assert.doesNotMatch(svg,/width="[^"]+mm"|height="[^"]+mm"/);
  assert.ok(svg.includes(scaleCopy[lang][3].split('{0}')[0]),'localized section ratio in SVG');
  assert.ok(svg.includes(scaleCopy[lang][2].split('{0}')[0]),'localized crown ratio in SVG');
  assert.ok(svg.includes('1.084')||svg.includes('1,084'));
  n['pc-export'].fire('click');assert.equal(downloads.length,1,'do not enable a generated personal CSV');
  // Direct component apply of a benign tetrahedron stands for another model.
  win.atlasProCAD.apply([[0,0,0],[1,0,0],[0,1,0],[0,0,1]],[[0,2,1],[0,1,3],[1,2,3],[0,3,2]],'synthetic.obj',null);win.atlasProCAD.draw();
  for(const id of ratioIds.concat('pc-example-view')){assert.equal(n[id].hidden,true);assert.equal(n[id].textContent,'');}
  n['pc-svg'].fire('click');assert.equal(downloads.length,2);
  const other=await downloads[1].blob.text();
  assert.ok(!other.includes(scaleCopy[lang][3].split('{0}')[0]));
  assert.ok(!other.includes(scaleCopy[lang][2].split('{0}')[0]));
  win.atlasProCAD.example();
  assert.equal(n['pc-example-w-ratio'].hidden,false);
});
test('pure ratio/view negative controls use shipped implementation',()=>{
  const from=src.indexOf('function sampleLengthRatio('),to=src.indexOf('function sampleWords()',from);
  const f=new Function(src.slice(from,to)+';return {sampleLengthRatio,sampleShapeRatios,sampleSliceRatios,sampleViewAngles}');const x=f();
  assert.equal(x.sampleLengthRatio(1,0),null);
  assert.equal(x.sampleLengthRatio(-1,1),null);
  assert.equal(x.sampleLengthRatio(NaN,1),null);
  assert.equal(x.sampleLengthRatio(1,Infinity),null);
  assert.equal(x.sampleShapeRatios({w:1,h:0,d:1}),null);
  assert.equal(x.sampleShapeRatios({w:0,h:1,d:1}),null);
  assert.equal(x.sampleSliceRatios({w:1,h:1,d:1},{h:.5,loops:0,perimeter:1,width:1,depth:1}),null);
  assert.equal(x.sampleSliceRatios({w:1,h:1,d:1},{h:.5,loops:1,refused:true,perimeter:1,width:1,depth:1}),null);
  assert.equal(x.sampleSliceRatios({w:1,h:1,d:1},{h:2,loops:1,perimeter:1,width:1,depth:1}),null);
  assert.equal(x.sampleSliceRatios({w:1,h:1,d:1},{h:.5,loops:1,perimeter:null,width:1,depth:1}),null);
  assert.deepEqual(x.sampleShapeRatios({w:2,h:4,d:6}),[.5,1,1.5]);
  assert.deepEqual(x.sampleViewAngles(0,0,1),[0,0,100]);
  assert.equal(x.sampleViewAngles(2*Math.PI,0,1)[0],0);
  assert.equal(x.sampleViewAngles(Infinity,0,1),null);
  assert.equal(x.sampleViewAngles(1e308,0,1),null);
});


// Submicro formatting regression: actual source formatter plus full local component.
import {num,buildRows,toCsv} from '../lib/procad/measure-export.mjs';
const LOCALE_CODES={en:'en-US',ar:'en-US',de:'de-DE',es:'es-ES',fr:'fr-FR',hi:'hi-IN',ru:'ru-RU','zh-hans':'zh-Hans-CN'};
function localNum(text,lang){
  const fmt=new Intl.NumberFormat(LOCALE_CODES[lang],{notation:'scientific'});
  const part=fmt.formatToParts(-1.2e-7);
  const decimal=part.find(p=>p.type==='decimal')?.value||'.';
  const exponent=part.find(p=>p.type==='exponentSeparator')?.value||'E';
  const minus=part.find(p=>p.type==='minusSign')?.value||'-';
  const exponentMinus=part.find(p=>p.type==='exponentMinusSign')?.value||'-';
  return Number(text.replace(/\u2066|\u2069|\u200e|\u200f|\u061c/g,'').replaceAll(exponentMinus,'-').replaceAll(minus,'-').replaceAll(decimal,'.').replaceAll(exponent,'e'));
}
const makeFormat=lang=>{
 const start=src.indexOf('function n1(v)'),end=src.indexOf('/* ---- what the three numbers are called',start);
 return new Function('LOC',src.slice(start,end)+';return {n1,n0,nMeasure,nLength}')(LOCALE_CODES[lang]);
};
for(const lang of locales)test('positive submicro and actual tiny synthetic geometry remain nonzero ('+lang+')',()=>{
  const f=makeFormat(lang);
  for(const value of [1e-7,1e-10,1.23456e-12,Number.MIN_VALUE,0.027,0.54]){
    for(const format of [f.nMeasure,f.nLength]){
      const result=localNum(format(value),lang);
      assert.ok(result>0,lang+' '+value+' rendered '+format(value));
      assert.ok(Math.abs(result/value-1)<.006,lang+' excessive relative roundoff');
    }
  }
  assert.equal(localNum(f.nMeasure(0),lang),0);
  assert.equal(localNum(f.nLength(0),lang),0);
  assert.ok(localNum(f.nMeasure(-1e-7),lang)<0);
  for(const invalid of [NaN,Infinity,-Infinity]){
    assert.equal(f.nMeasure(invalid),'–');assert.equal(f.nLength(invalid),'–');
  }
  const {nodes:n,win}=mount(lang);
  const side=1e-4;
  const v=[[0,0,0],[side,0,0],[0,side,0],[0,0,side]];
  const t=[[0,2,1],[0,1,3],[1,2,3],[0,3,2]];
  win.atlasProCAD.apply(v,t,'tiny-synthetic.obj',null);win.atlasProCAD.draw();
  assert.equal(win.atlasProCAD.integrity().valid,true);
  const expectedV=side**3/6,expectedA=side**2*(3+Math.sqrt(3))/2;
  const volume=localNum(n['pc-vol'].textContent,lang),area=localNum(n['pc-area'].textContent,lang);
  assert.ok(volume>0&&Math.abs(volume/expectedV-1)<.006);
  assert.ok(area>0&&Math.abs(area/expectedA-1)<.006);
  for(const id of ['pc-w','pc-h','pc-d'])assert.ok(Math.abs(localNum(n[id].textContent,lang)/side-1)<.006);
  assert.ok(n['pc-desc'].textContent.includes(n['pc-w'].textContent));
  assert.equal(n['pc-mm-w'].hidden,true);assert.equal(n['pc-mu-w'].hidden,false);
  assert.equal(n['pc-example-w-ratio'].hidden,true);
});
test('actual synthetic geometry measurements stay positive in spreadsheet-ready CSV',()=>{
 const base=src.slice(0,src.indexOf("/* ProCAD: a crown mesh"));
 const measure=new Function(base+';return measureMesh')();
 const side=1e-4,v=[[0,0,0],[side,0,0],[0,side,0],[0,0,side]],t=[[0,2,1],[0,1,3],[1,2,3],[0,3,2]];
 const result=measure(v,t);
 const rows=buildRows({mesh:'tiny-synthetic.obj',unitKnown:false,labels:['X','Y','Z'],dims:{w:result.maxX-result.minX,h:result.maxY-result.minY,d:result.maxZ-result.minZ},tris:t.length,integrity:{valid:true},volume:result.vol,area:result.area});
 for(const [label,expect] of [['X',side],['Mesh volume',result.vol],['Surface area',result.area]]){
  const row=rows.find(r=>r[0]===label);
  assert.ok(Number(row[1])>0&&Math.abs(Number(row[1])/expect-1)<.006);
  assert.equal(row[2],''); assert.match(row[3],/no units/);
  assert.ok(toCsv(rows).includes(label+','+row[1]+','));
 }
 assert.equal(num(0,1),'0.0');assert.equal(num(-0.01,1),'0.0');
 assert.equal(num(NaN,1),'');assert.equal(num(Infinity,1),'');
 assert.equal(Number(num(Number.MIN_VALUE,1)),Number.MIN_VALUE);
});

