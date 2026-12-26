import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
import {checkStl} from '../functions/_lib/stl-check.mjs';
const window={};runInNewContext(readFileSync(new URL('../atlas-dentaloop/lab/stl-check.js',import.meta.url),'utf8'),{window,TextDecoder});
const client=(b)=>window.DentaStl.validate(typeof b==='string'?new TextEncoder().encode(b).buffer:b);
const A='facet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\n';
const ascii=(body,name='synthetic sample')=>'solid '+name+'\n'+body+'endsolid '+name+'\n';
const expect=(b,ok)=>{const s=checkStl(b),c=client(b);assert.equal(s.ok,ok,'server '+JSON.stringify(s));assert.equal(c.ok,ok,'client '+JSON.stringify(c));if(ok)assert.equal(s.triangles,c.triangles)};
function bin(vertices, normal=[0,0,1]){const b=new ArrayBuffer(134),d=new DataView(b);d.setUint32(80,1,true);[...normal,...vertices.flat()].forEach((n,i)=>d.setFloat32(84+4*i,n,true));return b}
const triangle=[[0,0,0],[1,0,0],[0,1,0]];
test('named ASCII solid may have spaces and blank lines',()=>expect(ascii(A),true));
test('garbage between facet markers and between vertices is not an STL',()=>{
 for(const body of [A.replace('outer loop','unexpected'),A.replace('endloop','junk'),A.replace('vertex 1 0 0','noise\nvertex 1 0 0'),A.replace('facet normal 0 0 1','facet normal NaN 0 1'),A.replace('vertex 1 0 0','vertex 0x1 0 0')])expect(ascii(body,'test'),false)
});
test('global vertex counts cannot substitute for exactly three per facet',()=>{
 const b=A.replace('vertex 0 1 0\n','')+A.replace('endloop','vertex 1 1 0\nendloop');
 expect(ascii(b,'test'),false);
});
test('both reject a nonfinite stored binary normal',()=>expect(bin(triangle,[NaN,0,0]),false));
test('all degenerate mesh and excessive extent are refused in both formats',()=>{
 expect(bin([[0,0,0],[0,0,0],[0,0,0]]),false);
 expect(bin([[0,0,0],[501,0,0],[0,1,0]]),false);
 expect(ascii(A.replace('vertex 1 0 0','vertex 501 0 0'),'test'),false);
 expect(ascii(A.replace('vertex 1 0 0','vertex 0 0 0'),'test'),false)
});
test('width is not origin, including translated coordinates within the sanity bound',()=>{
 expect(bin([[200000,0,0],[200001,0,0],[200000,1,0]]),true);
});
test('ASCII accepts legal decimal exponent and CRLF, but nothing after endsolid',()=>{
 expect(ascii(A.replace('vertex 1 0 0','vertex +1e0 0.0 0'),'test').replaceAll('\n','\r\n'),true);
 expect(ascii(A,'test')+'garbage\n',false)
});
test('binary exact length including solid header is accepted, padded or truncated is not',()=>{
 const b=bin(triangle);new Uint8Array(b).set(new TextEncoder().encode('solid test'));
 expect(b,true);
 expect(b.slice(0,133),false);
 const padded=new Uint8Array(135);padded.set(new Uint8Array(b));expect(padded.buffer,false);
});

test('invalid UTF-8 in ASCII STL is rejected rather than repaired',()=>{
 const raw=new TextEncoder().encode(ascii(A,'test'));
 raw[6]=255; expect(raw.buffer,false);
});
test('UTF-8 BOM and leading blank lines are legal for complete ASCII text',()=>{
 expect('\ufeff\n'+ascii(A,'test'),true);
});
test('long blank ASCII preambles are not mistaken for binary counts',()=>{
 for(const n of [250,251,255,256,300,1000]) for(const bom of ['', '\ufeff'])expect(bom+'\n'.repeat(n)+ascii(A,'test'),true);
});
