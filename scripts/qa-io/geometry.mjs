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
function test(id,fn){try{fn();results.push({id,pass:true})}catch(e){results.push({id,pass:false,message:e.message.slice(0,170)})}}
function near(a,b){assert.ok(Math.abs(a-b)<=Math.max(1e-18,Math.abs(b)*0.00001),a+' != '+b)}
const base='v 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\n';
const T=[[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]];
const ascii='solid mesh\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1e-2 0 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid mesh';
const ab=s=>new TextEncoder().encode(s).buffer;
const valid=D.toSTL([0,0,0,1,0,0,0,1,0],[0,1,2]);
const bad=valid.slice(0);new DataView(bad).setFloat32(96,NaN,true);
for(const [app,impl] of Object.entries({DentaLoop:D,ProCAD:P})){
 const obj=s=>{const m=impl.parseOBJ(s);return Array.from(m.idx||m.tris.flat())};
 const stl=b=>{const m=impl.parseSTL(b);return Array.from(m.pos||m.verts.flat())};
 for(const f of ['f 1 2 3 4','f -4 -3 -2 -1','f 1/1 2/2 3/3 4/4 # face','  f\t1 2 3 4'])test(app+' OBJ '+f,()=>assert.deepEqual(obj(base+f),[0,1,2,0,2,3]));
 for(const f of ['f 0 1 2','f 1 2 5','f 1 2 3x','f 1 1 2','f 1 2 3 4\nf 2 3','v NaN 0 0\nf 1 2 3','f -5 -1 -2'])test(app+' reject '+f,()=>assert.throws(()=>obj(base+f)));
 test(app+' ASCII scientific',()=>{let v=stl(ab(ascii));assert.equal(v.length,9);near(v[3],.01)});
 test(app+' binary',()=>assert.deepEqual(stl(valid),[0,0,0,1,0,0,0,1,0]));
 for(const [name,b] of Object.entries({empty:new ArrayBuffer(0),zero:new ArrayBuffer(84),bad,short:valid.slice(0,-2),incomplete:ab(ascii.replace('endfacet','')),junk:ab(ascii.replace('1e-2','1e-2foo')),degenerate:ab(ascii.replace('0 1 0','0 0 0'))}))test(app+' reject STL '+name,()=>assert.throws(()=>stl(b)));
}
const svgCases=[];
for(const [x,y,z,k] of [[10,8,9,0],[1,2,3,-50],[.01,.02,.03,900000],[.00004,.00006,.00008,0],[17,11,7,20]]){
 const v=[[0,0,0],[x,0,0],[x,y,0],[0,y,0],[0,0,z],[x,0,z],[x,y,z],[0,y,z]].map(p=>p.map(q=>q+k));
 const label=' '+[x,y,z,k].join('/');
 for(const faces of [T,T.map(t=>t.slice().reverse())]){
 const id=label+(faces===T?' outward':' inward');
 const m=P.measureMesh(v,faces);
 test('ProCAD volume'+id,()=>near(m.vol,x*y*z));test('ProCAD area'+id,()=>near(m.area,2*(x*y+x*z+y*z)));
 test('ProCAD integrity'+id,()=>{assert.equal(P.integrityOf(faces).valid,true);assert.equal(P.integrityOf(faces.slice(1)).valid,false)});
 for(const fract of [.25,.5,.75]){
 const c=P.contourSection(v,faces,k+y*fract);
 test('ProCAD section'+id+' '+fract,()=>{near(c.area,x*z);near(c.perimeter,2*(x+z));assert.equal(c.count,1)});
 svgCases.push({id:id+' '+fract,svg:P.sectionSvg(c),x,z});
 }
 if(x>=1){
 const buf=Buffer.from(D.toSTL(v.flat(),faces.flat()));
 test('DentaLoop STL independent'+id,()=>{
 assert.match(buf.toString('ascii',0,80),/NOT a manufacturing file/);assert.equal(buf.length,684);assert.equal(buf.readUInt32LE(80),12);
 faces.forEach((tri,i)=>{const a=84+i*50;
 assert.equal(buf.readUInt16LE(a+48),0);
 const n=[0,1,2].map(j=>buf.readFloatLE(a+4*j));near(Math.hypot(...n),1);
 tri.forEach((u,j)=>v[u].forEach((coord,r)=>assert.equal(buf.readFloatLE(a+12+12*j+4*r),coord)));
 const center=tri.map(u=>v[u]).reduce((acc,p)=>acc.map((q,r)=>q+p[r]/3),[0,0,0]);
 const dot=center.reduce((d,q,j)=>d+(q-k-[x,y,z][j]/2)*n[j],0);assert.ok(faces===T?dot>0:dot<0);
 });});
 test('DentaLoop to ProCAD STL'+id,()=>{const a=P.parseSTL(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length));near(P.measureMesh(a.verts,a.tris).vol,x*y*z)});
 }
 }
}
results.push(...JSON.parse(execFileSync('python3',['svg.py'],{input:JSON.stringify(svgCases)})));
test('ProCAD SVG suppress incomplete',()=>assert.equal(P.sectionSvg({unresolved:true,loops:[[]]}),''));
for(const count of [LIMITS.source,LIMITS.source+1])test('ProCAD OBJ source length '+count,()=>{let f=()=>P.parseOBJ((base+'f 1 2 3\n#').padEnd(count,'x'));if(count===LIMITS.source)assert.equal(f().tris.length,1);else assert.throws(f)});
const failed=results.filter(r=>!r.pass);
fs.writeFileSync(prefix+'.json',JSON.stringify({total:results.length,failed:failed.length,results},null,2));
console.log(prefix,results.length,failed.length);console.log(failed.slice(0,20));process.exitCode=failed.length?1:0;
