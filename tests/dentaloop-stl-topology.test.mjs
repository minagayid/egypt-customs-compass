import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
const p=[[0,0,0],[10,0,0],[0,10,0],[0,0,10]];
const faces=[[0,2,1],[0,1,3],[0,3,2],[1,2,3]];
function binary(faces){
  const b=Buffer.alloc(84+50*faces.length);b.writeUInt32LE(faces.length,80);
  for(let i=0;i<faces.length;i++)faces[i].flatMap(n=>p[n]).forEach((x,j)=>b.writeFloatLE(x,96+i*50+j*4));
  return b.buffer;
}
function ascii(faces){
  return new TextEncoder().encode('solid mesh\n'+faces.map(face=>'facet normal 0 0 1\nouter loop\n'+face.map(n=>'vertex '+p[n].join(' ')).join('\n')+'\nendloop\nendfacet').join('\n')+'\nendsolid\n').buffer;
}
const file = new URL('../atlas-dentaloop/lab/stl-check.js', import.meta.url);
const ar = new URL('../atlas-dentaloop/ar/lab/stl-check.js', import.meta.url);
assert.equal(fs.readFileSync(ar,'utf8'),fs.readFileSync(file,'utf8'));
const window={};vm.runInNewContext(fs.readFileSync(file,'utf8'),{window,TextDecoder});
const parse=(buf)=>window.DentaStl.validate(buf);
for(const [name,encode] of [['binary',binary],['ASCII',ascii]]){
 test(name+' exact boundaries, extra faces, and winding are distinguished',()=>{
  const closed=parse(encode(faces));assert.equal(closed.ok,true);
  assert.equal(closed.topology.boundary_edges,0);assert.equal(closed.topology.vertex_count,4);assert.equal(closed.topology.edge_count,6);assert.equal(closed.topology.non_manifold_edges,0);assert.equal(closed.topology.same_direction_pairs,0);
  assert.equal(parse(encode(faces.slice(1))).topology.boundary_edges,3);
  assert.equal(parse(encode([...faces,faces[0]])).topology.non_manifold_edges,3);
  assert.equal(parse(encode([[...faces[0]].reverse(),...faces.slice(1)])).topology.same_direction_pairs,3);
  const degenerate=parse(encode([...faces,[0,0,0]]));assert.equal(degenerate.degenerate,1);assert.equal(degenerate.topology.boundary_edges,0);
 });
}
test('edge analysis is skipped above the cap without refusing a structurally readable file',()=>{
 const record=parse(binary(Array(100001).fill(faces[0])));
 assert.equal(record.ok,true);assert.equal(record.triangles,100001);
 assert.equal(record.topology.status,'skipped_triangle_budget');assert.equal(record.topology.max_triangles,100000);
});
