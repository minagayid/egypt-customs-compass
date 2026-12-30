import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const prefix=process.argv[2]||'source';
globalThis.location={pathname:'/dentaloop/lab/'};
globalThis.document={documentElement:{lang:'en'},readyState:'loading',addEventListener(){}};
await import('./'+prefix+'/atlas-dentaloop/assets/crown-studio.js');
const D=globalThis.AtlasCrownStudio;
const {readOBJ,LIMITS}=await import('./'+prefix+'/atlas-pages/mesh-obj.js');
const src=fs.readFileSync(prefix+'/atlas-pages/procad.js','utf8');
function part(a,b){const i=src.indexOf(a),j=src.indexOf(b,i+1);assert.ok(i>=0&&j>i);return src.slice(i,j)}
const P=Function('readOBJ','MESH_LIMITS','state','unitKnown','L',
part("'use strict';","import {readOBJ}")+part('function dedupe(triples)','/* One mesh at a time')+
part('function sectionSvg(res)','/* The note helper')+
'return {measureMesh,integrityOf,contourSection,sectionSvg,parseSTL,parseOBJ}')(
readOBJ,LIMITS,{name:'test & <mesh>.obj',integrity:{valid:true}},false,(k,s)=>s);
const results=[];
function test(id,fn){
 try{fn();results.push({id,pass:true})}
 catch(e){results.push({id,pass:false,message:e.message.slice(0,130)})}
}
const encode=s=>new TextEncoder().encode(s).buffer;
const tri='facet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet';
const ascii='solid part\n'+tri+'\nendsolid part';
const points='v 0 0 0\nv 1 0 0\nv 0 1 0\n';
const one='f 1 2 3\n';
function binary(n=1){
 const b=Buffer.alloc(84+50*n);
 b.write('solid binary');
 b.writeUInt32LE(n,80);
 const record=Buffer.alloc(50);
 record.writeFloatLE(1,8);record.writeFloatLE(1,24);record.writeFloatLE(1,40);
 b.fill(record,84);
 return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
}
const asBad={truncated:ascii.slice(0,-13),empty:'solid\nendsolid',extra:ascii.replace('endloop','vertex 0 0 1\nendloop'),badOuter:ascii.replace('outer loop','outer'),noNormal:ascii.replace('normal',''),mixed:ascii+'\n'+ascii.replace('endloop','bad'),orphan:ascii+'\n'+tri};
for(const [app,a] of Object.entries({ProCAD:P,DentaLoop:D})){
 const tag=app+' ';
 const stl=b=>{const m=a.parseSTL(b);return m.idx?m.idx.length/3:m.tris.length};
 const obj=s=>{const m=a.parseOBJ(s);return m.idx?m.idx.length/3:m.tris.length};
 for(const [name,s] of Object.entries({standard:ascii,crlf:ascii.replaceAll('\n','\r\n'),cr:ascii.replaceAll('\n','\r'),bom:'\uFEFF'+ascii,upper:ascii.toUpperCase(),extraSpace:ascii.replaceAll(' ','\t ').replaceAll('\n','\n  \n'),packed:'solid mesh\n'+tri.replaceAll('\n',' ')+'\nendsolid mesh',twoSolids:ascii+'\n'+ascii,legacyEnd:ascii.replace('endsolid','end solid')})){
  test(tag+'ASCII '+name,()=>{const m=a.parseSTL(encode(s)),count=name==='twoSolids'?2:1;
   const v=m.idx?Array.from(m.pos):m.tris.flatMap(t=>t.flatMap(i=>m.verts[i]));
   assert.deepEqual(v,Array(count).fill([0,0,0,1,0,0,0,1,0]).flat())});
 }
 for(const [name,s] of Object.entries(asBad))test(tag+'reject ASCII '+name,()=>assert.throws(()=>stl(encode(s))));
 test(tag+'large ASCII 32000',()=>assert.equal(stl(encode('solid a\n'+(tri+'\n').repeat(32000)+'endsolid a')),32000));
 test(tag+'binary solid header',()=>assert.equal(stl(binary()),1));
 for(const [name,modify] of Object.entries({badNormal:v=>v.setFloat32(88,Infinity,true),badCoord:v=>v.setFloat32(104,-Infinity,true),wrongCount:v=>v.setUint32(80,4,true),badSecond:v=>v.setFloat32(158,NaN,true),collinear:v=>v.setFloat32(124,0,true)})){
  test(tag+'reject binary '+name,()=>{const b=binary(2);modify(new DataView(b));assert.throws(()=>stl(b))});
 }
 for(const n of [83,84,85,133,135,183])test(tag+'reject truncated binary '+n,()=>assert.throws(()=>stl(binary(2).slice(0,n))));
 for(const s of ['1//1 2//2 3//3','+1/1/+1 2/2/2 3/3/3','-3/-3 -2/-2 -1/-1'])test(tag+'OBJ slash '+s,()=>assert.equal(obj(points+'f '+s),1));
 test(tag+'OBJ CR',()=>assert.equal(obj((points+one).replaceAll('\n','\r')),1));
 test(tag+'OBJ 60000 faces',()=>assert.equal(obj(points+one.repeat(60000)),60000));
 for(const s of ['1//a','1/0/1','1/1/1/1','1/','1//','1/2/','1/abc','+0','-0','1.0','99999999999999999999'])test(tag+'reject OBJ '+s,()=>assert.throws(()=>obj(points+one+'f '+s+' 2 3')));
 test(tag+'reject collinear OBJ',()=>assert.throws(()=>obj(points.replace('0 1 0','2 0 0')+one)));
}
for(const [kind,limit] of Object.entries({faces:90000,vertices:100000,source:5000000})){
 for(const n of [limit-1,limit,limit+1])test('ProCAD OBJ '+kind+' '+n,()=>{
  const data=kind==='source'?(points+one+'#').padEnd(n,' '):kind==='vertices'?points+'v 0 0 1\n'.repeat(n-3)+one:points+one.repeat(n);
  const parse=()=>P.parseOBJ(data);
  if(n>limit)assert.throws(parse);else assert.equal(parse().tris.length,kind==='faces'?n:1);
 });
}
for(const n of [89999,90000,90001])test('ProCAD binary '+n,()=>{
 const b=binary(n);
 if(n>90000)assert.throws(()=>P.parseSTL(b));else assert.equal(P.parseSTL(b).tris.length,n);
});
for(const n of [-1000001,-1000000,1000000,1000001]){
 const b=binary();new DataView(b).setFloat32(108,n,true);
 for(const [kind,fn] of [['binary',()=>P.parseSTL(b)],['OBJ',()=>P.parseOBJ(points.replace('1 0 0',n+' 0 0')+one)]])test('ProCAD '+kind+' coordinate '+n,()=>Math.abs(n)>1e6?assert.throws(fn):assert.equal(fn().tris.length,1));
}
test('DentaLoop typed offset',()=>{const m=new Uint8Array(201);m.set(new Uint8Array(binary()),4);assert.equal(D.parseSTL(m.subarray(4,138)).idx.length,3)});
test('DentaLoop largest whole binary below 64 MiB UI cap',()=>{
 const n=Math.floor((64*1024*1024-84)/50);
 const mesh=D.parseSTL(binary(n));assert.equal(mesh.idx.length,n*3);assert.equal(mesh.pos.length,n*9);assert.deepEqual([...mesh.pos.slice(-9)],[0,0,0,1,0,0,0,1,0]);
});
const failed=results.filter(t=>!t.pass);
fs.writeFileSync(prefix+'-extended.json',JSON.stringify({total:results.length,failed:failed.length,results},null,2));
console.log(prefix,results.length,failed.length,failed.map(t=>t.id));process.exitCode=failed.length?1:0;
