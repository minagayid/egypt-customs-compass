import test from 'node:test';
import assert from 'node:assert/strict';
import {surfaceFromLogits,toObj,SIZE,VOXELS} from '../atlas-homz/procad/prep.mjs';
import {measureSurface,buildReport,reportHtml} from '../atlas-homz/procad/report.mjs';
function make(cells) {
  const logits = new Float32Array(VOXELS).fill(-1);
  for (const [x,y,z] of cells) logits[(z*SIZE+y)*SIZE+x]=1;
  return surfaceFromLogits(logits);
}
// Independent parser of the emitted artifact (not the geometry passed to the exporter).
function readObj(obj,occupied) {
  const points=[],indices=[];
  for(const l of obj.trim().split('\n')) {
    if(l.startsWith('v ')) points.push(...l.slice(2).split(' ').map(Number));
    if(l.startsWith('f ')) indices.push(...l.slice(2).split(' ').map(x=>Number(x)-1));
  }
  return {points,indices,occupied};
}
function edgeCounts(s) {
  const edges=new Map();
  for(let i=0;i<s.indices.length;i+=3) {
    const a=s.indices.slice(i,i+3);
    for(let j=0;j<3;j++) {
      const x=a[j],y=a[(j+1)%3],key=[x,y].sort((a,b)=>a-b).join(':');
      const old=edges.get(key)||[0,0];old[0]++;old[1]+=x<y?1:-1;edges.set(key,old);
    }
  }
  return [...edges.values()];
}
for(const [name,cells,vertices,triangles] of [
  ['one voxel',[[4,4,4]],8,12],
  ['face-sharing pair',[[4,4,4],[5,4,4]],12,20],
  ['disconnected pair',[[4,4,4],[8,8,8]],16,24],
]) test(name+' exported indices, outward volume and report agree',()=>{
  const s=make(cells), out=readObj(toObj(s),s.occupied);
  assert.equal(out.points.length/3,vertices);
  assert.equal(out.indices.length/3,triangles);
  assert.deepEqual(out.points,s.points);
  assert.deepEqual(out.indices,s.indices);
  assert.ok(edgeCounts(out).every(([count,dir])=>count===2&&dir===0));
  const g=measureSurface(out), r=buildReport({surface:s});
  assert.equal(g.closed,true);
  assert.equal(g.vertices,r.geometry.vertices);
  assert.equal(g.triangles,r.geometry.triangles);
  assert.equal(g.volume,cells.length/SIZE**3);
  assert.equal(g.volume,r.geometry.volume);
});
test('edge-touching voxels are nonmanifold, no volume certified',()=>{
  const s=make([[4,4,4],[5,5,4]]),g=measureSurface(readObj(toObj(s),s.occupied));
  assert.equal(g.closed,false);
  assert.ok(g.non_manifold_edges>0);
  assert.equal(g.volume,null);
});
test('corner-touching voxels have pinched vertex despite closed edges',()=>{
  const s=make([[4,4,4],[5,5,5]]),g=measureSurface(readObj(toObj(s),s.occupied));
  assert.equal(g.boundary_edges,0);
  assert.equal(g.non_manifold_edges,0);
  assert.ok(g.non_manifold_vertices>0);
  assert.equal(g.closed,false);
  assert.equal(g.volume,null);
});
test('an inverted face invalidates orientation despite edge count two',()=>{
  const s=readObj(toObj(make([[4,4,4]])),1);
  [s.indices[0],s.indices[1]]=[s.indices[1],s.indices[0]];
  const g=measureSurface(s);
  assert.equal(g.closed,false);
  assert.ok(g.inconsistent_edges>0);
  assert.equal(g.volume,null);
});
test('unwelded artifact is not reported index-closed',()=>{
  const raw=make([[4,4,4]]),s={points:[],indices:[],occupied:1};
  for(const i of raw.indices){s.points.push(...raw.points.slice(i*3,i*3+3));s.indices.push(s.indices.length);}
  const g=measureSurface(s);
  assert.ok(g.boundary_edges>0);
  assert.equal(g.closed,false);
});
test('nonfinite output or threshold is rejected',()=>{
  const a=new Float32Array(VOXELS).fill(1);a[1]=NaN;
  assert.throws(()=>surfaceFromLogits(a),/finite/i);
  a[1]=0;assert.throws(()=>surfaceFromLogits(a,NaN),/finite/i);
});
test('bad indices and nonfinite coordinates refused',()=>{
  const s=make([[4,4,4]]);
  s.indices[0]=1e6;assert.throws(()=>measureSurface(s),/index/i);
  s.indices[0]=0;s.points[0]=Infinity;assert.throws(()=>measureSurface(s),/finite/i);
});
test('report on open surface omits volume and no blanket closed claim',()=>{
  const s=make([[4,4,4]]);s.indices.splice(0,3);
  const r=buildReport({surface:s});
  assert.equal(r.geometry.volume,null);
  assert.ok(r.geometry.boundary_edges>0);
  assert.ok(!reportHtml(r).includes('and a closed surface usable'));
});
test('hollow synthetic block preserves outward outer faces and inward cavity faces',()=>{
  const cells=[];
  for(let x=4;x<7;x++)for(let y=4;y<7;y++)for(let z=4;z<7;z++)if(x!==5||y!==5||z!==5)cells.push([x,y,z]);
  const s=make(cells),out=readObj(toObj(s),s.occupied),g=measureSurface(out);
  assert.equal(g.closed,true);
  assert.equal(g.volume,26/SIZE**3);
  assert.equal(g.volume_agreement,1);
});
test('duplicated or zero-area facets are reported, not certified',()=>{
  const s=make([[4,4,4]]);
  s.indices.push(...s.indices.slice(0,3));
  assert.equal(measureSurface(s).duplicate_triangles,1);
  s.indices.push(0,0,0);
  const g=measureSurface(s);
  assert.equal(g.degenerate_triangles,1);
  assert.equal(g.closed,false);
});
test('Arabic report has explicit no-volume warning on invalid surface',()=>{
  const s=make([[4,4,4]]);s.indices.splice(0,3);
  assert.match(reportHtml(buildReport({surface:s}),{lang:'ar'}),/لا نعرض الحجم المحصور/);
});
