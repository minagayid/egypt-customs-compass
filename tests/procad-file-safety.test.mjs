import test from 'node:test';
import assert from 'node:assert/strict';
import { LIMITS, readOBJ } from '../atlas-pages/mesh-obj.js';
import { buildRows, toCsv, num } from '../lib/procad/measure-export.mjs';
const v = 'v 0 0 0\nv 1 0 0\nv 0 1 0\nv 0 0 1\n';
const read = text => readOBJ(text, {strict:false});
test('malformed vertex preserves original index space, not the compacted position', () => {
  const m=read('v 0 0 0\nv NaN 0 0\nv 0 1 0\nv 0 0 1\nf 1 3 4\nf 1 2 3\nf -4 -2 -1\n');
  assert.deepEqual(m.faces,[[0,1,2],[0,1,2]]);
  assert.deepEqual(m.discarded,{vertices:1,faces:1});
});
test('bad index anywhere rejects entire polygon, not a fabricated new triangle', () => {
  for(const f of ['f 1 2 99 3','f 1 2.5 3','f 1 0 2 3','f 1 2 2 3','f 1 0x2 3','f 1 2 -99 3']) {
    const m=read(v+f+'\n'); assert.deepEqual(m.faces,[],f); assert.equal(m.discarded.faces,1);
  }
});
test('OBJ tabs and trailing comments are valid; extreme coordinate is not',()=>{
  assert.deepEqual(read('v\t0 0 0 #a\nv 1 0 0\nv 0 1 0\nf 1 2 3 #triangle\n').faces,[[0,1,2]]);
  assert.equal(read(v+'v 1e300 0 0\n').discarded.vertices,1);
});
test('user geometry has same hard limits as reviewed geometry',()=>{
  assert.throws(()=>read(' '.repeat(LIMITS.source+1)),/limit/i);
  assert.throws(()=>read(Array.from({length:LIMITS.vertices+1},()=> 'v 1 2 3').join('\n')),/limit/i);
  assert.throws(()=>read(v+'f 1 2 3\n'.repeat(LIMITS.faces+1)),/limit/i);
});
test('CSV formulas in a user file name or text cell are inert; actual negatives remain numeric',()=>{
  const csv=toCsv([['mesh','=1+1'],['note','  @SUM(A1)'],['note','\t+1'],['note','\r-1+1'],['value','-1.5']]);
  for(const x of ["'=1+1","'  @SUM(A1)","'\t+1","'\r-1+1"]) assert.ok(csv.includes(x),csv);
  assert.match(csv,/value,-1\.5\r\n/);
});
test('missing measurement is blank, never a fabricated zero',()=>{
  for(const x of [null,undefined,'',' ',false]) assert.equal(num(x,1),'');
  assert.equal(num(0,1),'0.0');
  const rows=buildRows({dims:{w:null},integrity:{valid:true}, volume:null});
  assert.equal(rows.find(r=>r[0]==='w')[1],'');
});
test('measurement import checks loss and file size before parsing/applying', async()=>{
  const {readFileSync}=await import('node:fs');
  const source=readFileSync(new URL('../atlas-pages/procad.js',import.meta.url),'utf8');
  assert.match(source,/if \(mesh\.discarded\) throw new Error\('incomplete mesh'\)/);
  assert.ok(source.indexOf('file.size > MESH_LIMITS.source') < source.indexOf('var reader = new FileReader()'));
});
