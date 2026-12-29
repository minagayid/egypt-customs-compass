import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../atlas-pages/customs.js',import.meta.url),'utf8');
function fn(name,optional=false){
 const a=source.indexOf('  function '+name+'(');if(a<0&&optional)return '';
 const b=source.indexOf('\n  }\n',a);assert.ok(a>=0&&b>a,name);return source.slice(a,b+4);
}
function fixture(sheet,mode='US',shown=null){
 function node(){return {textContent:'',innerHTML:'',hidden:false,children:[],setAttribute(){},addEventListener(){},querySelector(){return node()},querySelectorAll(){return []},appendChild(x){this.children.push(x)}}}
 const context={sheet,mode,LANG:'en',t:{},sheetList:node(),sheetBox:node(),sheetTotal:node(),sheetCount:node(),status:node(),
 document:{createElement:node},worksheetBlocked:()=>false,worksheetRowIssue:()=>'',sheetIssueCopy:()=>'',syncActions:()=>{},
 L:(_,d)=>d,fmt:(s,v)=>s.replace(/\{(\w+)\}/g,(_,k)=>v[k]??''),esc:x=>String(x??''),money:n=>Number(n).toFixed(2),
 counted:String,regimeWord:r=>r.regime,tariffText:String,declarationScopeNotice:()=> 'No filing fixture',
 cardExportReady:()=>true,currentCif:()=>0,cardReceipt:()=>({ok:true,shown}),
 num:()=>0,toEgp:()=>0,inv:{},frt:{},ins:{},fx:{base:'EGP'},selected:{code:'FICTION',rateLabel:'published fixture rate',read_on:'2026-01-01'},
 label:()=> 'fictional description',tariffUrl:()=> 'https://example.invalid/fixture',gazetteUrl:()=>null,missing:node()
 };
 const names=['rateOnlyWorksheetRow','rateOnlyValueLabel','marketSubtotalLabel','marketSubtotal','knownRows','sheetMarkets','sheetTotalNow','paintSubtotals','sheetRows','csvCell','sheetCsv','worksheet'];
 vm.runInNewContext(names.map(n=>fn(n,true)).join('\n'),context);
 context.sheetRows();
 return context;
}
const reference=market=>({jurisdiction:market,regime:'fixture',component:'fixture',code:'REF-'+market,en:'fictional reference',rateLabel:'published fixture rate',rate:0,currency:'EGP',cif:0,shown:null,source:'fictional source',read_on:'2026-01-01'});
const priced=(market,cif)=>({jurisdiction:market,regime:'fixture',component:'fixture',code:'PRICED-'+market,en:'fictional priced row',rateLabel:'fixture label',currency:'EGP',cif,shown:{currency:'EGP',customs_value:cif,total:null,landed:null,charges:[]},source:'fictional source',read_on:'2026-01-01'});
const cells=s=>s.trimEnd().split(/\r?\n/).map(row=>row.slice(1,-1).split('","'));
test('rate-only five-market list and CSV do not fabricate zero currency or value',()=>{
 const markets=['US','AU','EU','GB','CA'],h=fixture(markets.map(reference));
 assert.equal(h.sheetList.children.length,5);
 for(const li of h.sheetList.children){assert.ok(li.innerHTML.includes('value=""'));assert.ok(!li.innerHTML.includes('0.00'));assert.ok(!li.innerHTML.includes('EGP'));}
 const data=cells(h.sheetCsv());
 for(const m of markets){const row=data.find(r=>r[3]==='REF-'+m);assert.equal(row[5],'published fixture rate');assert.equal(row[6],'');assert.equal(row[7],'');assert.equal(row[8],'fictional source');assert.equal(row[9],'2026-01-01');}
 assert.ok(!h.sheetTotal.textContent.includes('0.00'));
 assert.ok(data.slice(1).every(r=>r[7]!=='0.00'&&r[6]!=='EGP'));
});
test('mixed priced and rate-only records retain priced value but do not count reference zero',()=>{
 const h=fixture([reference('AU'),priced('AU',123)]);
 assert.ok(h.sheetList.children[1].innerHTML.includes('123.00'));
 const data=cells(h.sheetCsv()),referenceRow=data.find(r=>r[3]==='REF-AU'),pricedRow=data.find(r=>r[3]==='PRICED-AU');
 assert.equal(referenceRow[7],'');assert.equal(pricedRow[7],'123.00');assert.equal(pricedRow[6],'EGP');
 assert.ok(h.sheetTotal.textContent.includes('123.00'));assert.ok(h.sheetTotal.textContent.includes('rate-only'));
});
test('actual numeric zero with stored priced receipt remains a numeric zero',()=>{
 const h=fixture([priced('AU',0)]);const row=cells(h.sheetCsv()).find(r=>r[3]==='PRICED-AU');
 assert.equal(row[6],'EGP');assert.equal(row[7],'0.00');assert.ok(h.sheetTotal.textContent.includes('0.00'));
});
test('rate-only selected-line TXT keeps code/rate/source, not fictitious monetary amounts',()=>{
 const h=fixture([reference('US')]);const text=h.worksheet();
 assert.ok(text.includes('FICTION'));assert.ok(text.includes('published fixture rate'));assert.ok(text.includes('https://example.invalid/fixture'));
 assert.ok(!text.includes('0.00 EGP'));assert.ok(text.includes('Published rate only'));assert.ok(text.includes('not calculated'));
});

test('all eight document locales identify reference rows without invented currency values',()=>{
 const h=fixture([reference('US')]);const labels=new Set();
 for(const lang of ['en','ar','de','es','fr','hi','ru','zh-hans']){
  h.document.documentElement={lang};const label=h.rateOnlyValueLabel(false),total=h.rateOnlyValueLabel(true);
  assert.ok(label&&total&&!label.includes('0.00')&&!label.includes('EGP'));labels.add(label);
 }
 assert.equal(labels.size,8);
});
