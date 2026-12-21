import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
test('ProCAD screen-reader output shares the measured mesh verdict, even when zero edges are open',()=>{
 const s=readFileSync(new URL('../atlas-pages/procad.js',import.meta.url),'utf8');
 assert.match(s.slice(s.indexOf('desc.textContent ='),s.indexOf('var badge = document',s.indexOf('desc.textContent ='))),/meshStateWords\(integ\)/);
 const get=runInNewContext(s.slice(s.indexOf('function meshStateWords'),s.indexOf('/* ---- slice the mesh'))+'\nmeshStateWords',{L:(_,f)=>f});
 assert.match(get({checked:true,duplicate:1,open:0}),/withheld/);
 assert.match(get({checked:true,open:2}),/2 open edges.*withheld/);
 assert.match(get({checked:false,open:0}),/withheld/);
 assert.equal(get({checked:true,open:0}),'closed mesh');
});
