import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../atlas-pages/procad.js',import.meta.url),'utf8').replace(/^import .*$/gm,'');
const {triangulateLandmark,measureRegions}=new Function(source+'\nreturn {triangulateLandmark,measureRegions};')();

const views=[-30,20,70].map((angle,i)=>({angle,width:500,height:400,scale:0.5+i/5}));
function project([x,y,z]){
  return views.map(({angle,scale})=>{
    const r=angle*Math.PI/180;
    return [250+(x*Math.cos(r)+z*Math.sin(r))/scale,200-y/scale];
  });
}
for(const n of [2,3])test(n+' views recover known points with different pixel scales',()=>{
  const p=[-12,7,45];
  const result=triangulateLandmark(views.slice(0,n),project(p).slice(0,n));
  assert.ok(result.errorPx<1e-10);
  result.xyz.forEach((x,i)=>assert.ok(Math.abs(x-p[i])<1e-10));
});
test('one group can hold a full arch and bone segments',()=>{
  const regions=Array.from({length:20},(_,i)=>({id:i+1,type:i<16?'tooth':'bone',a:project([i,20,12]),b:project([i,17,16])}));
  const results=measureRegions(views,regions);
  assert.equal(results.length,20);
  results.forEach(r=>assert.ok(Math.abs(r.length-5)<1e-10));
});
test('degenerate angles and missing marks fail',()=>{
  const p=project([0,0,0]);
  for(const angle of [-30,-28,150])assert.throws(()=>triangulateLandmark([views[0],{...views[1],angle}],p.slice(0,2)),/geometry/);
  assert.throws(()=>triangulateLandmark(views,p.slice(0,2)),/views/);
});
test('inconsistent horizontal or vertical marks fail',()=>{
  for(const k of [0,1]){
    const p=project([1,2,3]);p[1][k]+=20;
    assert.throws(()=>triangulateLandmark(views,p),/alignment/);
  }
});
test('reject invalid scales, angles, off-image and zero-length points',()=>{
  const p=project([1,2,3]);
  for(const bad of [{scale:0},{scale:NaN},{angle:Infinity},{angle:181}]){
    assert.throws(()=>triangulateLandmark([{...views[0],...bad},...views.slice(1)],p),/calibration/);
  }
  assert.throws(()=>measureRegions(views,[{a:p,b:p}]),/zero/);
  p[0][0]=-1;
  assert.throws(()=>triangulateLandmark(views,p),/calibration/);
});

import {gzipSync} from 'node:zlib';
import {readOBJ} from '../atlas-pages/mesh-obj.js';
const {readGridVolume,gridSurface,gridOBJ}=new Function(source+'\nreturn {readGridVolume,gridSurface,gridOBJ};')();
const header=['NRRD0005','dimension: 3','sizes: 5 4 3','type: short','endian: big','encoding: raw',
  'space directions: (0,0.5,0) (-0.6,0,0) (0,0,2)','space units: "mm" "mm" "mm"','content: do-not-export'].join('\n');
const values=Buffer.alloc(120);
for(let i=0;i<60;i++)values.writeInt16BE(i===26||i===28?900:-1024,i*2);
const nrrd=(h=header,p=values)=>Buffer.concat([Buffer.from(h+'\n\n'),p]);
test('calibrated raw volume, separate objects, native volume and OBJ round trip',async()=>{
  const volume=await readGridVolume(nrrd());
  assert.deepEqual(volume.step,[0.5,0.6,2]);
  assert.equal(volume.min,-1024);
  assert.equal(volume.max,900);
  const mesh=gridSurface(volume,500,1);
  assert.equal(mesh.occupied,2);
  assert.equal(mesh.edge,false);
  assert.equal(mesh.volume,1.2);
  assert.deepEqual(mesh.extent,[1.5,0.6,2]);
  assert.equal(mesh.faces.length,12);
  const text=gridOBJ(mesh,volume.mm);
  assert.ok(!text.includes('do-not-export'));
  const parsed=readOBJ(text,{strict:true});
  assert.equal(parsed.points.length,16);
  assert.equal(parsed.faces.length,24);
  const edges=new Map();
  for(const face of parsed.faces)for(let i=0;i<3;i++){
    const k=[face[i],face[(i+1)%3]].sort().join(',');
    edges.set(k,(edges.get(k)||0)+1);
  }
  assert.ok([...edges.values()].every(n=>n===2));
});
test('gzip, partial blocks, original statistics retained under coarsening',async()=>{
  const volume=await readGridVolume(nrrd(header.replace('raw','gzip'),gzipSync(values)));
  const m=gridSurface(volume,900,3);
  assert.equal(m.volume,1.2);
  assert.equal(Math.max(...m.vertices.map(p=>p[0])),2.5);
  assert.equal(m.faces.length,10);
  assert.throws(()=>gridSurface(volume,-1024,1),/range/);
  assert.throws(()=>gridSurface(volume,100,1.5),/range/);
});
test('unsigned 8-bit, edge warning, unspecified units stay unspecified',async()=>{
  const v=await readGridVolume(nrrd('NRRD0004\r\ndimension: 3\r\nsizes: 2 2 2\r\ntype: uchar\r\nspacings: 1 2 3\r\nencoding: raw',Buffer.from([99,0,0,0,0,0,0,0])));
  assert.equal(v.mm,false);assert.equal(gridSurface(v,99,1).edge,true);
});
test('reject malformed, detached, oversized, non-orthogonal or ambiguous data',async()=>{
  for(const h of [header+'\ndata file: remote.raw',header.replace('5 4 3','2048 2048 2048'),header.replace('0,0,2','1,0,2'),header.replace('mm','cm'),header.replace('short','float'),header.replace('big','other'),header+'\nbyte skip: 8',header+'\ntype: ushort']){
    await assert.rejects(readGridVolume(nrrd(h)));
  }
  await assert.rejects(readGridVolume(nrrd(header,values.subarray(1))),/length/);
  await assert.rejects(readGridVolume(nrrd(header.replace('raw','gz'),gzipSync(Buffer.alloc(500)))),/length/);
});

test('synthetic interactive volume view renders and invalidates the export after threshold changes',()=>{
  let root,draws=0;
  const ctx=new Proxy({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),fill(){draws++;}},
    {get(obj,k){return obj[k]||(()=>{});}});
  class Element {
    children=[];style={};textContent='';
    constructor(tag){this.tag=tag;}
    append(child){this.children.push(child);}
    before(child){root??=child;}
    replaceChildren(){this.children=[];}
    setAttribute(){}
    getContext(){return ctx;}
    get valueAsNumber(){return Number(this.value);}
    all(){return [this,...this.children.flatMap(c=>c.all())];}
  }
  const document={documentElement:{lang:'en'},createElement:tag=>new Element(tag),getElementById:()=>null};
  const mount=new Function('document',source+'\nreturn mountGridLab;')(document);
  mount(new Element('div'));
  root.all().find(e=>e.textContent.startsWith('Try synthetic')).onclick();
  assert.ok(draws>0);
  const out=root.all().find(e=>e.textContent.startsWith('Selected voxels'));
  assert.ok(out);
  const level=root.all().find(e=>e.type==='number');
  level.value=200;level.oninput();
  assert.equal(out.textContent,'');
  assert.ok(root.all().find(e=>e.children.some(c=>c.textContent==='Download preview OBJ')).hidden);
  root.all().find(e=>e.textContent==='Build 3D').onclick();
  assert.match(out.textContent,/Selected voxels/);
});

const perspectiveHull=new Function(source+'\nreturn perspectiveHull;')();
const rect=(x,y,w=8,h=8)=>[[x-w,y-h],[x+w,y-h],[x+w,y+h],[x-w,y+h]];
function camera(angle,outlines){
  return {width:200,height:200,sod:200,sdd:400,pitch:1,angle,outlines};
}
test('perspective hull intersects each of two regions independently and avoids ghost cross-pairs',()=>{
  const views=[0,90].map(a=>camera(a,[rect(70,100),rect(130,100)]));
  const grid=perspectiveHull(views,64);
  assert.ok(grid.hits.every(n=>n>0));
  const at=(x,z)=>grid.samples[x+64*(32+64*z)];
  assert.equal(at(17,17),1);assert.equal(at(47,47),1);
  assert.equal(at(17,47),0);assert.equal(at(47,17),0);
  const mesh=gridSurface(grid,1,1);
  assert.ok(mesh.occupied>0&&!mesh.edge);
  assert.equal(readOBJ(gridOBJ(mesh,true),{strict:true}).faces.length,mesh.faces.length*2);
});
test('third view reduces hull and rejects inconsistent silhouettes',()=>{
  const views=[0,90].map(a=>camera(a,[rect(100,100,22,22)]));
  const first=perspectiveHull(views,64);
  const next=perspectiveHull([...views,camera(45,[rect(100,100)])],64);
  assert.ok(first.hits[0]>next.hits[0]&&next.hits[0]>0);
  assert.throws(()=>perspectiveHull([...views,camera(45,[rect(100,170)])],64),/empty/);
});
test('reject duplicate angles, invalid geometry, missing outlines and degenerate polygons',()=>{
  const v=camera(0,[rect(100,100)]);
  assert.throws(()=>perspectiveHull([v,v],64),/parallel/);
  assert.throws(()=>perspectiveHull([v,{...v,angle:45,sod:10}],64),/geometry/);
  assert.throws(()=>perspectiveHull([v,camera(45,[])],64),/geometry/);
  assert.throws(()=>perspectiveHull([v,camera(45,[[[0,0],[1,1],[2,2]]])],64),/outlines/);
});
