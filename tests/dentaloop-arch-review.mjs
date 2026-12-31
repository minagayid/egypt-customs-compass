// Run with node tests/dentaloop-arch-review.mjs. Real mesh engine, minimal DOM fixture.
import assert from 'node:assert/strict';
globalThis.THREE=await import('../atlas-pages/three.module.js');
globalThis.window=globalThis;
globalThis.location={pathname:'/dentaloop/'};
const elems={},$=s=>elems[s]??={style:{},replaceChildren(){},append(){},value:'0',getContext(){return {fillRect(){},fillText(){}}}};
const buttons='18 17 16 15 14 13 12 11 21 22 23 24 25 26 27 28 48 47 46 45 44 43 42 41 31 32 33 34 35 36 37 38'.split(' ').map(fdi=>({dataset:{fdi},setAttribute(){},style:{}}));
let report;
globalThis.URL.createObjectURL=blob=>{report=blob.text();return 'blob:'};
globalThis.document={addEventListener(){},readyState:'loading',querySelector(){return null},createElement(){return {click(){}}},documentElement:{lang:'ar'},getElementById(){return {querySelector:$,querySelectorAll:s=>s==='[data-fdi]'?buttons:[]}}};
await import('../atlas-dentaloop/assets/crown-studio.js');
await import('../atlas-dentaloop/assets/arch-review.js');
async function read(){$('[data-report]').onclick();return JSON.parse(await report).units}
await $('[data-demo]').onclick();
const units=await read();
assert.ok(units.every(x=>x.synthetic && x.volume_mm3>0 && !x.sharedOriginWarning));
buttons[0].onclick();assert.equal((await read())[0].state,'implant');
$('[data-reset]').onclick();$('[data-bottom]').onclick();assert.equal((await read()).length,16);
const picker=$('[data-batch]');
picker.files=[{name:'41.stl',arrayBuffer:async()=>new ArrayBuffer(1)}];picker.onchange();await waitForBatch();assert.equal((await read()).find(x=>x.fdi==='41').state,'invalid');
assert.equal(units.filter(x=>x.state==='preview').length,16);
const s=window.AtlasCrownStudio,raw=s.exampleScan(),die=s.compact(s.splitPrep(raw.pos,raw.idx).prep);
const buf=s.toSTL(die.pos,die.idx);
$('[data-reset]').onclick();
picker.files=['11','12'].map(f=>({name:f+'.stl',size:buf.byteLength,arrayBuffer:async()=>buf}));picker.onchange();
await waitForBatch();
const imported=await read();
assert.equal(imported.length,2);
assert.ok(imported.every(x=>x.state==='preview' && x.sharedOriginWarning && !x.synthetic));
assert.ok(imported.every(x=>!('points' in x) && !('center' in x)));
picker.files=[picker.files[0],picker.files[0]];
picker.onchange();
assert.deepEqual(await read(),imported);
async function waitForBatch(){
  for(let i=0;i<500;i++){
    if($('[role=status]').textContent.includes('راجع'))return;
    await new Promise(r=>setTimeout(r,10));
  }
  throw Error('batch timeout');
}
console.log('DentaLoop practice arch tests passed');
// Exercise both supplied, unmodified research assets. Neither is a millable crown.
const {readFileSync}=await import('node:fs');
for (const [suffix,state] of [['','scan_only'],['-36','precision_review']]) {
  const bytes=readFileSync(new URL('../atlas-dentaloop/assets/prepared-36-G1-R-1-A'+suffix+'.stl',import.meta.url));
  $('[data-reset]').onclick();
  picker.files=[{name:'36.stl',size:bytes.length,arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)}];
  picker.onchange();
  await waitForBatch();
  const [site]=await read();
  assert.equal(site.state,state);
  assert.equal('volume_mm3' in site,false);
  assert.equal('points' in site,false);
}
// PLY with interleaved color, reordered coordinates and an extra face property.
function ply(binary,shift=[0]){
  const header=Buffer.from(['ply','format '+(binary?'binary_little_endian':'ascii')+' 1.0',
    'comment local exercise','element vertex '+4*shift.length,'property float z',
    'property uchar red','property float x','property float y','element face '+4*shift.length,
    'property list uchar int vertex_indices','property uchar confidence','end_header',''].join('\r\n'));
  const verts=shift.flatMap(dx=>[[0,5,dx,0],[0,4,dx+1,0],[0,4,dx,1],[1,6,dx,0]]);
  const faces=shift.flatMap((_,i)=>[[0,2,1],[0,1,3],[0,3,2],[1,2,3]].map(tri=>[3,...tri.map(n=>n+i*4),255]));
  if(!binary)return Buffer.concat([header,Buffer.from([...verts,...faces].map(x=>x.join(' ')).join('\n'))]);
  const data=Buffer.alloc(13*verts.length+14*faces.length);
  let k=0;
  for(const [z,r,x,y] of verts){
    k=data.writeFloatLE(z,k);k=data.writeUInt8(r,k);
    k=data.writeFloatLE(x,k);k=data.writeFloatLE(y,k);
  }
  for(const [n,a,b,c,q] of faces){
    k=data.writeUInt8(n,k);
    for(const v of [a,b,c])k=data.writeInt32LE(v,k);
    k=data.writeUInt8(q,k);
  }
  return Buffer.concat([header,data]);
}
function file(name,data){
  return {name,size:data.byteLength,arrayBuffer:async()=>Uint8Array.from(data).buffer};
}
$('[data-reset]').onclick();
const badIndex=ply(true);badIndex.writeInt32LE(1000,badIndex.length-13);
const badFloat=ply(true);badFloat.writeFloatLE(NaN,badFloat.length-108);
picker.files=[file('11.ply',ply(true)),file('12.PLY',ply(false)),file('13.ply',ply(true).subarray(0,-1)),
 file('14.ply',badIndex),file('15.ply',badFloat),file('16.ply',Buffer.from(ply(false).toString().replace('ascii','binary_big_endian')))];
picker.onchange();await waitForBatch();
assert.deepEqual((await read()).map(u=>u.state),['invalid','invalid','invalid','invalid','scan_only','scan_only']);
const arch=$('[data-arch]'),mapping=$('[data-map]'),apply=$('[data-apply]');
arch.files=[file('arch.ply',ply(false,[0,7]))];
await arch.onchange();
assert.equal($('[data-assign]').hidden,false);
assert.equal((await read()).length,0);
assert.equal(JSON.parse(await report).scan.component_count,2);
mapping.value='11 11';await apply.onclick();assert.deepEqual(await read(),[]);
mapping.value='١١، ١٢';await apply.onclick();
assert.deepEqual((await read()).map(x=>[x.fdi,x.part,x.state]),[['12',2,'scan_only'],['11',1,'scan_only']]);
arch.files=[file('scan.ply',badIndex)];await arch.onchange();
assert.equal((await read()).length,2);
arch.files=[file('scan.ply',ply(true))];await arch.onchange();
assert.equal($('[data-assign]').hidden,true);
assert.deepEqual(await read(),[]);
assert.equal(JSON.parse(await report).scan.component_count,1);
const positions=new Float32Array([...die.pos,...die.pos.map((v,i)=>i%3===0?v+16:v)]);
const indices=new Uint32Array([...die.idx,...die.idx.map(x=>x+die.pos.length/3)]);
arch.files=[file('arch.stl',new Uint8Array(s.toSTL(positions,indices)))];
await arch.onchange();mapping.value='14 15';await apply.onclick();
assert.deepEqual((await read()).map(x=>x.state),['preview','preview']);
assert.equal(JSON.parse(await report).manufacturing,false);
let release;
arch.files=[{size:120,name:'late.ply',arrayBuffer:()=>new Promise(resolve=>{release=resolve})}];
const pending=arch.onchange();
$('[data-reset]').onclick();release(Uint8Array.from(ply(true)).buffer);await pending;
assert.deepEqual(await read(),[]);assert.equal(JSON.parse(await report).scan,undefined);
console.log('PLY, continuous scan, disconnected components, assignment, stale read and existing real-asset checks passed');
// Connected 12 x 2 mm strip. Known 24 mm² surface and 48 triangles.
let strip='';
for(let i=0;i<=12;i++)for(let j=0;j<=2;j++)strip+='v '+i+' 0 '+j+'\n';
for(let i=0;i<12;i++)for(let j=0;j<2;j++){
  const a=3*i+j+1;
  strip+='f '+[a,a+1,a+3].join(' ')+'\nf '+[a+1,a+4,a+3].join(' ')+'\n';
}
const canvas=$('canvas'), seed=$('[data-seed]'), radius=$('[data-radius]');
Object.assign(canvas,{width:780,height:400,getBoundingClientRect:()=>({width:390,height:200,left:20,top:10})});
const click=(x,y)=>canvas.onclick({clientX:20+x/2,clientY:10+y/2});
async function scanReport(){await read();return JSON.parse(await report).scan}
arch.files=[file('strip.obj',Buffer.from(strip))];await arch.onchange();
assert.equal($('[data-guided]').hidden,false);
seed.value='11';radius.value='20';
click(35+710*2.333/12,200-710*0.667/12);
assert.equal((await scanReport()).regions[0].surface_mm2,24);
seed.value='12';click(35+710*9.667/12,200+710*0.667/12);
const reportStrip=await scanReport();
assert.equal(reportStrip.regions.length,2);
assert.equal(reportStrip.regions.reduce((a,x)=>a+x.faces,0),48);
assert.equal(reportStrip.regions.reduce((a,x)=>a+x.surface_mm2,0),24);
assert.ok(reportStrip.regions.every(x=>x.faces>0 && x.faces<48 && !('points' in x) && !('point' in x)));
assert.deepEqual(await read(),[]);
radius.value='1';radius.onchange();
assert.ok((await scanReport()).regions[1].faces<reportStrip.regions[1].faces);
$('[type=range]').value='180';$('[type=range]').oninput();
click(1,1);assert.equal((await scanReport()).regions.length,2);
$('[data-delete-seed]').onclick();assert.equal((await scanReport()).regions.length,1);
const real=readFileSync(new URL('../atlas-dentaloop/assets/prepared-36-G1-R-1-A.stl',import.meta.url));
arch.files=[file('reference.stl',real)];await arch.onchange();
assert.equal((await scanReport()).component_count,1);
assert.equal((await scanReport()).regions.length,0);
seed.value='36';radius.value='2';
for(let x=150;x<650;x+=20){
  click(x,200);
  if((await scanReport()).regions.length)break;
}
const realReport=await scanReport();
assert.ok(realReport.regions[0].faces>0 && realReport.regions[0].faces<realReport.triangles);
console.log('Connected strip, radius, marker and unmodified research STL passed',realReport.triangles,realReport.regions);

const study=readFileSync(new URL('../atlas-dentaloop/assets/prepared-36-G1-R-1-A-36.stl',import.meta.url));
const original=s.parseSTL(study,true);
assert.equal(original.idx.length/3,15058);
const preserved=s.weld(original.pos,original.idx,0);
assert.equal(preserved.pos.length/3,7708);
assert.equal(s.openBoundaryCount(preserved.idx),356);
assert.throws(()=>s.parseSTL(study),/Invalid triangle/);
// Known parallel planes exercise global registration and sampled envelope separation.
$('[data-reset]').onclick();
picker.files=[file('11.stl',new Uint8Array(buf))];picker.onchange();await waitForBatch();
const opp=$('[data-opponent]');
async function plane(y,dx=0){
  const data=Buffer.from('v '+(dx-10)+' '+y+' -10\nv '+(dx+10)+' '+y+' -10\nv '+(dx+10)+' '+y+' 10\nv '+(dx-10)+' '+y+' 10\nf 1 2 3 4\n');
  opp.files=[file('opposing.obj',data)];await opp.onchange();return (await read())[0];
}
const high=await plane(12),low=await plane(2);
assert.equal(high.bite.status,'sampled');assert.equal(high.bite.coverage_pct,100);
assert.equal(low.bite.status,'projected_overlap');
assert.ok(Math.abs(high.bite.min_gap_mm-low.bite.min_gap_mm-10)<0.0001);
assert.ok(high.mesh_check.manifold && high.mesh_check.min_paired_offset_mm>0 && high.mesh_check.margin_length_mm>0);
assert.equal('surface' in high,false);
assert.equal((await plane(12,80)).bite.status,'no_coverage');
$('[data-forget]').onclick();assert.equal((await read())[0].bite.status,'missing');
for(const f of ['12','13']){
  const b=buttons.find(x=>x.dataset.fdi===f);b.onclick();b.onclick();
}
const inputs=$('[data-axes]');
inputs.value='12 0 0 0 0 1 0\n13 3 4 0 0 0 2';inputs.oninput();await read();
const implant=JSON.parse(await report).implant_geometry;
assert.deepEqual(implant.pairs,[{sites:['12','13'],platform_spacing_mm:5,angle_deg:90}]);
inputs.value='12 0 0 0 0 0 0';inputs.oninput();await read();
assert.equal(JSON.parse(await report).implant_geometry.state,'invalid');
$('[data-reset]').onclick();assert.equal(inputs.value,'');
console.log('Known motion, overlap, noncoverage, offset and implant checks passed',high.bite,low.bite);
