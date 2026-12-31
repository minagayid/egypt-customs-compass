import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

class Element {
  constructor(tag){this.tag=tag;this.children=[];this.style={};this.textContent='';}
  appendChild(n){this.children.push(n);}
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this.children=nodes;}
  addEventListener(name,fn){this['on'+name]=fn;}
  setAttribute(k,v){this[k]=v;}
  all(tag){return [this,...this.children.flatMap(n=>n instanceof Element?n.all(tag):[])].filter(n=>n.tag===tag);}
}
const document={createElement:tag=>new Element(tag),createTextNode:s=>String(s)};
function load(file, ranges, fn, context={}){
  const src=readFileSync(new URL('../'+file,import.meta.url),'utf8');
  const body=ranges.map(([start,end])=>{
    const a=src.indexOf(start),b=src.indexOf(end,a+1);
    assert.ok(a>=0 && b>a,start);
    return src.slice(a,b)+(end==='\n  }\n'?'\n  }':'');
  }).join('\n');
  return vm.runInNewContext(body+'\n'+fn,{document,Node:Element,URL,...context});
}

test('Estimate uses the answer receipt and clears invalid quantities',()=>{
  const askList=new Element('ul');
  const cost=load('atlas-pages/customs.js', ['round2','latinDigits','moneyText','validReceiptMoney','fxReceipt','costPerUnit']
    .map(n=>['function '+n+'(', '\n  }\n']), 'costPerUnit',{askList,LANG:'ar'});
  const answer={estimate:{currency:'EGP',total_charges:100,landed_total:600,customs_value:500},
    fx:{base:'USD',rate:50,as_of:'2026-01-02',source:'test',source_url:'https://example.org'}};
  cost(answer);
  const input=askList.all('input')[0], result=askList.all('p')[0];
  input.value='٣';input.oninput();
  assert.match(result.textContent,/4.00 USD/);
  assert.match(result.textContent,/200.00 EGP/);
  input.value='0';input.oninput();assert.doesNotMatch(result.textContent,/USD/);
  answer.estimate.complete=false;cost(answer);assert.equal(askList.children.length,1);
  answer.estimate.complete=true;answer.fx.rate=0;cost(answer);
  assert.doesNotMatch(askList.all('p')[1].textContent,/USD/);
});

test('Batch budgets include every material and invalidate missing prices',()=>{
  const host=new Element('div');
  const mount=load('atlas-pages/innovator.js',[['function projectBudget','function renderInvention']],'projectBudget',{lang:'ar'});
  const read=mount({parts:[{name:'A'},{name:'B'}]},host);
  assert.equal(read(),null);
  const fields=host.all('input');
  ['EGP','١٠','100','2','30','2','5','1','8'].forEach((v,i)=>fields[i].value=v);
  assert.equal(read().batch_cost,300);assert.equal(read().break_even_units,10);
  fields[4].value='15';assert.equal(read().break_even_units,null);
  fields[6].value='-1';assert.equal(read(),null);
});

test('Pin multiple public profiles without retaining sequence or losing rows on rerender',()=>{
  const mount=load('atlas-genopedia/profile.mjs',[['function append(','function svg('],['const comparison =','function proteinView(']],'comparisonPanel',
    {lang:'en',section:()=>new Element('section'),note:String,anchor:(_,id)=>id,code:String});
  const record=id=>({id,genes:['GENE'],sequence:'PRIVATE',organism:'Example',name:id});
  assert.equal(mount(null),null);
  for(const id of ['P1','P2'])mount(record(id)).all('button')[0].onclick();
  const panel=mount(null);
  assert.equal(panel.all('tr').length,3);
  assert.doesNotMatch(JSON.stringify(panel),/PRIVATE/);
  panel.all('button').at(-1).onclick();assert.equal(panel.all('tr').length,2);
  panel.all('button')[1].onclick();assert.equal(mount(null),null);
});

test('Batch lookup admits public accessions, deduplicates and rejects free text before any request',()=>{
  const ids=load('atlas-genopedia/profile.mjs',[['function accessionBatch','function batchPanel']],'accessionBatch');
  assert.deepEqual(Array.from(ids('p04637، P69905 P04637')),['P04637','P69905']);
  assert.equal(ids('name@example.org'),null);
  assert.equal(ids('P04637,not-an-id'),null);
  assert.equal(ids(''),null);
});
