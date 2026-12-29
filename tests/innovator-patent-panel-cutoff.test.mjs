import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../atlas-pages/innovator.js',import.meta.url),'utf8');
const start=source.indexOf('function loadPatents('),end=source.indexOf('function run(nextPage)',start);
assert.ok(start>0&&end>start);
const actual=source.slice(start,end);
function fixture(){
 const calls=[],paints=[],sourcePaint=[];
 const ctx=vm.createContext({window:{AbortController},AbortController,patentGeneration:1,
   fetch:(url,opts)=>new Promise(resolve=>calls.push({url,opts,resolve})),
   paintPatentState:(rows,state,summary)=>paints.push({ids:Array.from(rows,r=>r.publicationNumber),state,summary:summary&&JSON.parse(JSON.stringify(summary))}),
   paintPatentSources:()=>sourcePaint.push(ctx.patentSources),renderSources:()=>{},setTimeout:(_,ms)=>0});
 vm.runInContext(actual,ctx);
 const row=(id,date)=>({publicationNumber:id,title:'fictional numbered metadata',dates:{publication:date},source:'fictional provider'});
 const answer=(index,rows,extra={})=>calls[index].resolve({ok:true,json:()=>Promise.resolve({patents:rows,sourceStatus:[{source:'fictional provider',count:rows.length}],...extra})});
 return {ctx,calls,paints,sourcePaint,row,answer};
}
test('valid selected cutoff accompanies captured topic and filters display, separately accounting dropped dates',async()=>{
 const f=fixture(),p=f.ctx.loadPatents('fictional topic',1,'2024-02-29');
 const u=new URL(f.calls[0].url,'https://local.invalid');
 assert.equal(u.searchParams.get('q'),'fictional topic');assert.equal(u.searchParams.get('until'),'2024-02-29');
 f.answer(0,[f.row('A','2024-02-29'),f.row('B','2024-03-01'),f.row('C',null),f.row('D','2023-02-29'),f.row('E','2020-01-01'),{...f.row('F','2020-01-01'),dateStatus:'conflicting'}]);
 await p;assert.deepEqual(f.paints.at(-1),{ids:['A','E'],state:'ok',summary:{date:'2024-02-29',after:1,unknown:3}});
 assert.equal(f.sourcePaint.at(-1)[0].count,6,'provider count must not be silently rewritten');
});
test('unbounded selection leaves the previous display behavior and query unchanged',async()=>{
 const f=fixture(),p=f.ctx.loadPatents('fictional topic',1,'');
 const u=new URL(f.calls[0].url,'https://local.invalid');assert.equal(u.searchParams.has('until'),false);
 f.answer(0,[f.row('A',null),f.row('B','2025-01-01')]);await p;
 assert.deepEqual(f.paints.at(-1).ids,['A','B']);assert.equal(f.paints.at(-1).summary,undefined);
});
test('all returned rows outside the valid cutoff show the separate cutoff-empty state',async()=>{
 const f=fixture(),p=f.ctx.loadPatents('fictional topic',1,'2024-01-01');
 f.answer(0,[f.row('A','2024-02-01'),f.row('B',null)]);await p;
 assert.deepEqual(f.paints.at(-1),{ids:[],state:'cutoff-empty',summary:{date:'2024-01-01',after:1,unknown:1}});
});
test('older answer with a different captured cutoff does not replace current results',async()=>{
 const f=fixture(),p=f.ctx.loadPatents('first',1,'2025-01-01');
 f.ctx.patentGeneration=2;const p2=f.ctx.loadPatents('second',2,'2020-01-01');
 f.answer(1,[f.row('B','2019-01-01')]);await p2;
 f.answer(0,[f.row('A','2024-01-01')]);await p;
 assert.equal(f.paints.length,1);assert.deepEqual(f.paints[0].ids,['B']);assert.equal(f.paints[0].summary.date,'2020-01-01');
});
test('actual page passes captured cutoff when requesting topic results',()=>{
 assert.ok(/loadPatents\(p\.q, patentTicket, p\.cut\)/.test(source));
});

test('actual cutoff state copy shows distinct counts and no unqualified absence claim in eight locales',()=>{
 const start=source.indexOf('var EP_CUTOFF ='),end=source.indexOf('srcEl.before(epPanel)',start);
 assert.ok(start>0&&end>start);
 const actualCopy=source.slice(start,end);
 for(const lang of ['en','ar','de','es','fr','ru','hi','zh-hans']){
  const ctx=vm.createContext({
    document:{documentElement:{lang}},epLead:{},epIntro:{},EP_STATE:{en:{empty:'UNFILTERED_NO_RESULT',failed:'FAILED'}},
    EP_SEARCHED:{en:'SEARCHED'},EP_LEAD:{en:'LEAD'},patentPending:false,patentIndexAt:'',
    L:(_,fallback)=>fallback,fmt:(value,params)=>value.replace(/\{(\w+)\}/g,(_,key)=>String(params[key])),
  });
  vm.runInContext(actualCopy,ctx);
  ctx.paintPatentState([], 'cutoff-empty', {date:'2024-01-01',after:3,unknown:2});
  assert.equal(ctx.epIntro.hidden,true);
  const shown=ctx.epLead.textContent;
  assert.ok(shown.includes('2024-01-01')&&shown.includes('3')&&shown.includes('2'));
  assert.ok(!shown.includes('UNFILTERED_NO_RESULT')&&!shown.includes('{date}')&&!shown.includes('{unknown}'));
 }
});

test('valid-looking date with explicit unknown status is separate from a row whose status is absent',async()=>{
 const f=fixture(),p=f.ctx.loadPatents('fictional topic',1,'2024-01-01');
 f.answer(0,[f.row('ABSENT','2020-01-01'),{...f.row('UNKNOWN','2020-01-01'),dateStatus:'unknown'}]);
 await p;
 assert.deepEqual(f.paints.at(-1),{ids:['ABSENT'],state:'ok',summary:{date:'2024-01-01',after:0,unknown:1}});
});
