import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
test('manual patent providers use fixed destinations with no input transfer',()=>{
 const s=read('atlas-pages/innovator.js'),start=s.indexOf('    var EP = {'),end=s.indexOf('    srcEl.before(epPanel);',start);
 const element=tag=>({tag,children:[],append(...nodes){this.children.push(...nodes)}});
 const ctx={document:{documentElement:{lang:'ar'},createElement:element}, privateSearch:'not yet published sample plans'};
 runInNewContext(s.slice(start,end),ctx);
 const links=ctx.epPanel.children[2].children.map(n=>n.children[0]);
 assert.deepEqual(links.map(x=>x.href),['https://worldwide.espacenet.com/','https://patents.google.com/','https://www.lens.org/lens/search/patent/structured']);
 assert(links.every(x=>x.target==='_blank'&&x.rel==='noopener noreferrer'));
 assert.match(ctx.epPanel.children[1].textContent,/مش بيتبعت/);
});
test('both STL reports explicitly exclude intersections and implementation leaves that limit visible',()=>{
 for(const dir of ['lab','ar/lab']){
  const s=read('atlas-dentaloop/'+dir+'/denta.js');
  const start=s.indexOf('var STL_SCOPE='),end=s.indexOf('function fileInfo()',start);
  const ctx=runInNewContext(s.slice(start,end)+';STL_SCOPE');
  assert.equal(Object.keys(ctx).length,8);assert.equal(new Set(Object.values(ctx)).size,8);
  assert.match(s.slice(end,end+1200),/stl-scope-note.*edgeInfo/);
  assert.match(s,/exact-edge counts do not detect surface intersections or validate fit or milling readiness/);
 }
});
