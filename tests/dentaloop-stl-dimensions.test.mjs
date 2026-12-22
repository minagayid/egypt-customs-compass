import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const parse = async (path) => {
  const window = {};
  runInNewContext(await readFile(new URL(path, import.meta.url), 'utf8'), {window, TextDecoder});
  return window.DentaStl.validate;
};
function stl(x, width, binary, {normal=1, degenerate=false}={}) {
  const v = [[x,0,0],[x+width,0,0],degenerate?[x,0,0]:[x,12,8]];
  if (binary) {
    const b = new ArrayBuffer(134), d = new DataView(b);
    d.setUint32(80,1,true);
    v.flat().forEach((n,i)=>d.setFloat32(96+i*4,n,true));
    return b;
  }
  return new TextEncoder().encode(`solid demo\nfacet normal 0 0 ${normal}\nouter loop\n${v.map(a=>'vertex '+a.join(' ')).join('\n')}\nendloop\nendfacet\nendsolid demo\n`).buffer;
}
// One script serves every language now; the Arabic page loading this same file is asserted in
// dentaloop-stl-topology. Both names stay so the Arabic case is still run and still named.
for(const l of ['', 'ar/']) for(const binary of [false,true]) {
  test(`DentaLoop ${l||'en/'} ${binary?'binary':'ASCII'} bounds use extent, not origin`, async()=>{
    const parseStl=await parse('../atlas-dentaloop/lab/stl-check.js');
    for(const x of [0,491,1000,-1000]) {
      const r=parseStl(stl(x,10,binary));
      assert.equal(r.ok,true);
      assert.deepEqual([r.box.x,r.box.y,r.box.z],[10,12,8]);
    }
    assert.equal(parseStl(stl(-250,500,binary)).ok,true);
    assert.equal(parseStl(stl(0,500.25,binary)).code,'dimensions');
    assert.equal(parseStl(stl(-499,998,binary)).code,'dimensions');
    assert.equal(parseStl(stl(1000001,10,binary)).code,'coords');
    assert.equal(parseStl(stl(Infinity,10,binary)).code,'coords');
    assert.equal(parseStl(stl(0,10,binary,{degenerate:true})).code,'degenerate');
    if(!binary) assert.equal(parseStl(stl(0,10,false,{normal:501})).code,'struct');
  });
}
