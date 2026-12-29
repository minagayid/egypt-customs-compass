import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
const source=readFileSync(new URL('../atlas-pages/customs.js',import.meta.url),'utf8');
function fn(name,optional=false){
 const start=source.indexOf('  function '+name+'(');
 if(start<0){if(optional)return '';throw Error(name+' absent');}
 const end=source.indexOf('\n  }\n',start);assert.ok(end>start,name);
 return source.slice(start,end+4);
}
const row=()=>({jurisdiction:'EG',regime:'MFN',component:'duty',code:'1234567890',currency:'EGP',receipt_version:1,cif:1000,rate:10,en:'synthetic item',shown:{currency:'EGP',customs_value:1000,total:100,landed:1100,charges:[{label:'Duty',rate:'10%',base:1000,amount:100}]},fx:null});
function harness(rows=[row()],lang='en'){
 const nodes={},events=[];
 function node(){const self={textContent:'',innerHTML:'',hidden:false,disabled:false,value:'',attrs:{},handlers:{},children:[],setAttribute(k,v){this.attrs[k]=v;},getAttribute(k){return this.attrs[k];},appendChild(c){this.children.push(c);},addEventListener(k,f){this.handlers[k]=f;},querySelector(q){return this[q]??=node();},querySelectorAll(){return [];}};return self;}
 const context={sheet:rows,sheetSaved:true,localStorage:{getItem:()=>'yes',setItem(){},removeItem(){}},LANG:lang,t:{},MAX_AMOUNT:1e9,CONSENT_DAYS:30,selected:null,repriceGate:null,boundCurrent:()=>false,cardAnswer:null,fx:{base:'EGP'},mode:'EG',marketGen:1,chosenTreatment:'',pendingMoney:null,moneyOnScreen:false,
 sheetBox:node(),sheetList:node(),sheetCount:node(),sheetTotal:node(),status:node(),csvBtn:node(),addBtn:node(),download:node(),inv:{value:'1000'},frt:{value:''},ins:{value:''},
 document:{createElement:node,getElementById:(id)=>nodes[id]??=node()},
 L:(k,d)=>d,fmt:(s,v)=>s.replace(/\{(\w+)\}/g,(_,x)=>v[x]??''),esc:x=>String(x??''),counted:String,regimeWord:r=>r.regime,tariffText:String,money:n=>Number(n).toFixed(2),
 saveSheet(){context.saved=JSON.parse(JSON.stringify(context.sheet));return true;},
 readSheet:()=>JSON.parse(JSON.stringify(context.saved??context.sheet)),
 setStatus(s,state){context.status.textContent=s;context.status.setAttribute('data-state',state);},quoteBindings:new WeakMap()
 };
 const names=['round2','amountShape','parseAmount','sheetConsent','consentRecord','toEgp','rateOnlyWorksheetRow','rateOnlyValueLabel','marketSubtotalLabel','knownRows','sheetMarkets','marketSubtotal','sheetTotalNow','paintSubtotals','sheetRows','csvCell','declarationScopeNotice','sheetCsv','syncActions','chargesShown','answerForRow','worksheetRowIssue','receiptMatches','validReceiptMoney','fxReceipt','sameReceiptFx','editWorksheetRow','worksheetBlocked','sheetIssueCopy','currentQuoteInput','currentCif','quoteInputMatches','cardReceipt','cardExportReady','canReplaceWorksheetRow'];
 const numberFormat=/var NUMBER_FORMAT = (\{[\s\S]*?\n  \});/.exec(source);
 assert.ok(numberFormat,'NUMBER_FORMAT is in the page source');
 runInNewContext('var NUMBER_FORMAT = '+numberFormat[1]+';\n'+names.map(n=>fn(n,true)).join('\n'),context);
 context.sheetRows();
 context.edit=(raw,i=0)=>{const field=context.sheetList.children[i]['input.sval'];field.value=raw;field.handlers.input();};
 return context;
}
test('editing a priced row invalidates the amount and the old export',()=>{
 const h=harness();h.edit('2000');
 assert.equal(h.sheet[0].cif,2000);
 assert.equal(h.sheet[0].shown,null);
 assert.equal(h.sheet[0].reprice_required,true);
 assert.equal(h.sheet[0].fx,null);
 assert.equal(h.csvBtn.disabled,true);
 assert.equal(h.sheetCsv(),null);
 assert.equal(h.saved[0].reprice_required,true);
});
test('invalid and blank inputs cannot leave a previous total or export usable',()=>{
 for(const bad of ['','-5','bad','1e2']){
  const h=harness();h.edit(bad);
  assert.equal(h.sheet[0].cif,1000);
  assert.equal(h.sheet[0].needs_value,true,bad);
  assert.equal(h.csvBtn.disabled,true);
  assert.equal(h.sheetCsv(),null);
 }
});
test('reload quarantines an old stale estimate with mismatched CIF',()=>{
 const r=row();r.cif=2000;const h=harness([r]);
 assert.equal(h.csvBtn.disabled,true);
 assert.equal(h.sheetCsv(),null);
});
test('editing and fixing a rate-only reference row does not invent duties or stale FX',()=>{
 const r=row();r.shown=null;const h=harness([r]);h.edit('bad');h.edit('2500');
 assert.equal(h.sheet[0].cif,2500);
 assert.equal(h.sheet[0].needs_value,false);
 assert.equal(h.sheet[0].fx,null);
 assert.equal(h.csvBtn.disabled,false);
 assert.ok(h.sheetCsv().includes('"2500.00"'));
 assert.ok(!h.sheetCsv().includes('"1100.00"'));
});
test('ordinary untouched priced row remains downloadable',()=>{
 const h=harness();assert.equal(h.csvBtn.disabled,false);
 assert.match(h.sheetCsv(),/"1000.00"[\s\S]*"100.00"/);
});
function validCard(h){
 const a={jurisdiction:'EG',line:{code:'1234567890'},estimate:{currency:'EGP',customs_value:1000,total_charges:100,landed_total:1100,components:[{status:'applied',component:'duty',percent:10,base:1000,amount:100}]}};
 h.selected={code:a.line.code};h.boundCurrent=()=>true;h.cardAnswer=a;h.moneyOnScreen=true;
 h.quoteBindings.set(a,{gen:1,market:'EG',treatment:'',value:{invoice:1000,freight:0,insurance:0,currency:'EGP'}});
 return a;
}
test('fresh exact card receipt enables TXT; same CIF from changed split does not',()=>{
 const h=harness();validCard(h);
 assert.equal(h.cardExportReady(),true);h.syncActions();assert.equal(h.download.disabled,false);
 h.inv.value='900';h.frt.value='100';
 assert.equal(h.currentCif(),1000);
 assert.equal(h.cardExportReady(),false);h.syncActions();assert.equal(h.download.disabled,true);
});
test('changed treatment, market, pending confirmation, stale amount, FX failure cannot be exported',()=>{
 for(const key of ['treatment','market','confirmation','amount','fx','nonfinite']){
  const h=harness();const a=validCard(h);
  if(key==='treatment')h.chosenTreatment='different';
  if(key==='market')h.mode='AU';
  if(key==='confirmation')h.pendingMoney={answer:a,needed:true};
  if(key==='amount')a.estimate.customs_value=2000;
  if(key==='fx')h.fx={base:'USD',rate:50,state:'error',as_of:'2026-12-25',source:{name:'synthetic'}};
  if(key==='nonfinite')a.estimate.total_charges=NaN;
  assert.equal(h.cardExportReady(),false,key);
 }
});
test('only a matching fresh quote can replace a dirty row, never another regime or value',()=>{
 const h=harness();h.edit('2000');const dirty=h.sheet[0];
 const fresh={...row(),cif:2000,shown:{...row().shown,customs_value:2000,total:200,landed:2200,charges:[{label:'Duty',rate:'10%',base:2000,amount:200}]}};
 assert.equal(h.canReplaceWorksheetRow(dirty,fresh),true);
 for(const x of [{...fresh,regime:'preferential'},{...fresh,cif:1500},{...fresh,jurisdiction:'AU'},{...fresh,shown:null},{...fresh,shown:{...fresh.shown,currency:'AUD'}}])
  assert.equal(h.canReplaceWorksheetRow(dirty,x),false);
 h.sheet[0]=fresh;h.syncActions();assert.equal(h.csvBtn.disabled,false);
 const csv=h.sheetCsv();assert.match(csv,/"2000.00"[\s\S]*"200.00","2200.00"/);assert.ok(!csv.includes('"1100.00"'));
});
test('unsaved invalid row stays blocked after reload and second row edit',()=>{
 const h=harness([row(),{...row(),code:'2',shown:null}]);h.edit('bad',0);h.edit('2500',1);
 const fresh=harness(h.saved);
 assert.equal(fresh.sheet[0].needs_value,true);assert.equal(fresh.csvBtn.disabled,true);
 assert.equal(fresh.sheetCsv(),null);
});

test('pre-version monetary rows remain visible but need a new receipt before export',()=>{
 const r=row();delete r.receipt_version;const h=harness([r]);
 assert.equal(h.csvBtn.disabled,true);assert.equal(h.sheetCsv(),null);
 assert.equal(h.sheet[0].shown.total,100); // preserved; no silent rewrite or deletion
});
test('all eight locales explain paused exports',()=>{
 const h=harness();
 for(const lang of ['en','ar','de','es','fr','hi','ru','zh-hans']){
  h.LANG=lang;assert.ok(h.sheetIssueCopy('value'));assert.ok(h.sheetIssueCopy('price'));
  if(lang!=='en')assert.notEqual(h.sheetIssueCopy('price'),'The old estimate is invalid. Reprice this same line from the invoice, freight and insurance, then Add to replace it, or remove the row.');
 }
});

test('extreme receipt and erroneous FX values refuse without throwing',()=>{
 const r=row();r.shown.customs_value=1e30;const h=harness([r]);assert.equal(h.sheetCsv(),null);
 validCard(h);h.fx={base:'USD',state:'ready',rate:1e30,as_of:'2026-12-25',source:{name:'synthetic'}};
 assert.equal(h.currentCif(),null);assert.equal(h.cardExportReady(),false);
});

test('every worksheet CSV row has the same 19 columns',()=>{
 const h=harness();
 const csv=h.sheetCsv().trim().split(/\r?\n/);
 assert.equal(csv.length,5); // header, data, subtotal, total, declaration-scope note
 assert.ok(csv[4].includes(h.declarationScopeNotice()));
 for(const line of csv) assert.equal(line.split('","').length,19);
});

test('warning translation follows the actual HTML document locale, not binary legacy LANG',()=>{
 const h=harness(); h.LANG='en'; h.document.documentElement={lang:'fr'};
 assert.match(h.sheetIssueCopy('value'),/Saisissez/);
 assert.match(h.sheetIssueCopy('price'),/Ancienne estimation/);
});

test('stored receipt cannot export negative or internally contradictory monetary amounts',()=>{
 for(const mutate of [
  r=>{r.shown.total=-100;r.shown.landed=900;r.shown.charges[0].amount=-100},
  r=>{r.shown.charges[0].base=-1000},
  r=>{r.shown.total=200;r.shown.landed=1200},
  r=>{r.shown.landed=1200},
 ]){
  const r=row();mutate(r);const h=harness([r]);assert.equal(h.sheetCsv(),null);assert.equal(h.csvBtn.disabled,true);
 }
});
test('foreign-currency quote binds exactly to source name, URL and date, not merely rate/CIF',()=>{
 const source={name:'Synthetic FX',url:'https://example.invalid/source'};
 const h=harness();const a=validCard(h);h.inv.value='20';h.fx={base:'USD',rate:50,state:'ready',as_of:'2026-12-25',source};
 h.quoteBindings.set(a,{gen:1,market:'EG',treatment:'',value:{invoice:20,freight:0,insurance:0,currency:'USD'}});
 a.fx={base:'USD',rate:50,as_of:'2026-12-25',source:{...source}};
 assert.equal(h.cardExportReady(),true);
 for(const bad of [{...a.fx,as_of:'2026-12-24'},{...a.fx,source:{...source,name:'Old FX'}},{...a.fx,source:{...source,url:'https://example.invalid/old'}}]){
  a.fx=bad;assert.equal(h.cardExportReady(),false);
 }
});
test('a deliberately unpriced component remains unpriced while the known subtotal balances',()=>{
 const r=row();r.shown.charges.push({label:'Unknown charge',rate:'',base:null,amount:null});
 const h=harness([r]);assert.equal(h.csvBtn.disabled,false);assert.match(h.sheetCsv(),/Unknown charge.*not priced/);
});

test('stored FX receipt must agree with the original source, URL and date',()=>{
 const r=row(), fx={base:'USD',rate:50,as_of:'2026-12-25',source:'Synthetic',source_url:'https://example.invalid/source'};
 r.shown.fx={...fx};r.fx={...fx};assert.equal(harness([r]).csvBtn.disabled,false);
 for(const changed of [{...fx,as_of:'2026-12-24'},{...fx,source:'Other'},{...fx,source_url:'https://example.invalid/other'}]){ r.fx=changed; assert.equal(harness([r]).sheetCsv(),null); }
});


test('AU partial marker labels conditional subtotal in English and Arabic, never full landed', () => {
 const base={jurisdiction:'AU',line:{code:'8501100032'},assumptions:['standard electronic'],estimate:{currency:'AUD',customs_value:2000,total_kind:'partial_standard_electronic_subtotal',total_charges:381,landed_total:2591,complete:false,components:[{status:'applied',component:'duty',category_en:'Import duty',amount:100,base:2000},{status:'applied',component:'vat',category_en:'VAT',amount:231,base:2310},{status:'applied',component:'fixed_charge',category_en:'Fixed charge',amount:50}],excludes:['documentary IPC','biosecurity']}};
 // An erroneously supplied landed_total is intentionally injected: UI must suppress it.
 for(const LANG of ['en','ar']){
   const h=harness();h.LANG=LANG;
   const newList={innerHTML:'',children:[],appendChild(c){this.children.push(c);}};
   Object.assign(h,{askList:newList,moneyOnScreen:false,foldCardCharges:()=>{},latinDigits:String,arSpelling:String,isArabic:()=>false,bdi:String,moneyText:(n,c)=>String(n)+' '+c});
   runInNewContext(fn('askMoney'),h);h.askMoney(base);
   const joined=newList.children.map(c=>c.innerHTML).join(' ');
   assert.match(joined, LANG==='ar'?/المجموع الفرعي.*مش|المجموع الفرعي.*ليس التكلفة النهائية الكاملة/:/Conditional priced-charge subtotal, not full landed cost/);
   assert.ok(joined.includes('381 AUD'));assert.ok(!joined.includes('2591 AUD'));
   const shown=h.chargesShown(base);
   assert.equal(shown.total_kind,'partial_standard_electronic_subtotal');
   assert.equal(shown.landed,null);assert.equal(shown.total,381);
   assert.match(shown.assumptions,/Not full landed cost/);assert.match(shown.excludes,/documentary IPC.*biosecurity/);
   // Actual current worksheet policy rejects the non-Egypt receipt.
   const r={...row(),jurisdiction:'AU',currency:'AUD',cif:2000,shown};
   h.sheet=[r];assert.equal(h.sheetCsv(),null);
   // Independently inspect defensive serializer even if future worksheet policy allows AU.
   h.worksheetBlocked=()=>false;const csv=h.sheetCsv();const cells=csv.split(/\r?\n/)[1].split('","');
   assert.equal(cells.length,19);assert.match(cells[11],LANG==='ar'?/المجموع الفرعي/:/Conditional priced-charge subtotal/);
   assert.ok(cells[11].includes('381.00 AUD'));assert.equal(cells[12],'');assert.equal(cells[13],'');
   assert.match(cells[17],/documentary IPC.*biosecurity/);
 }
});

test('Egypt receipt and total display do not get Australian marker or subtotal wording',()=>{
 const h=harness();const a=validCard(h);
 const shown=h.chargesShown(a);assert.equal(shown.total_kind,undefined);assert.equal(shown.landed,1100);
 const newList={innerHTML:'',children:[],appendChild(c){this.children.push(c);}};
 Object.assign(h,{askList:newList,foldCardCharges:()=>{},latinDigits:String,arSpelling:String,isArabic:()=>false,bdi:String,moneyText:(n,c)=>String(n)+' '+c});
 runInNewContext(fn('askMoney'),h);h.askMoney(a);
 const joined=newList.children.map(c=>c.innerHTML).join(' ');
 assert.match(joined,/Total charges.*100 EGP/);assert.match(joined,/1100 EGP/);assert.doesNotMatch(joined,/Conditional priced-charge/);
});

test('consent can be withdrawn and it expires, and neither deletes the rows', () => {
  const store = new Map();
  const localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const g = new Function('localStorage', `
    var SHEET_CONSENT = 'atlas.customs.sheet.consent.v1', CONSENT_DAYS = 30;
    ` + fn('consentRecord') + fn('sheetConsent') + fn('writeConsentRecord') + fn('grantSheetConsent') + fn('withdrawSheetConsent') + `
    return { sheetConsent, grantSheetConsent, withdrawSheetConsent };
  `)(localStorage);

  assert.equal(g.sheetConsent(), false, 'no answer is not consent');
  assert.equal(g.grantSheetConsent(), true);
  assert.equal(g.sheetConsent(), true);
  const granted = JSON.parse(store.get('atlas.customs.sheet.consent.v1'));
  assert.equal(granted.state, 'granted');
  assert.ok(granted.at > 0, 'the answer carries the date it was given');

  assert.equal(g.withdrawSheetConsent(), true);
  assert.equal(g.sheetConsent(), false, 'unticking withdraws the answer');
  const withdrawn = JSON.parse(store.get('atlas.customs.sheet.consent.v1'));
  assert.equal(withdrawn.state, 'withdrawn');
  assert.ok(withdrawn.at > 0, 'the withdrawal carries its own date');

  // Thirty days, and a day past it.
  store.set('atlas.customs.sheet.consent.v1', JSON.stringify({ state: 'granted', at: Date.now() - 29 * 86400000 }));
  assert.equal(g.sheetConsent(), true, 'twenty-nine days is still inside the thirty');
  store.set('atlas.customs.sheet.consent.v1', JSON.stringify({ state: 'granted', at: Date.now() - 31 * 86400000 }));
  assert.equal(g.sheetConsent(), false, 'thirty days later the ask comes back');
});

test('a literal legacy yes is keep-prior and cannot be read as expired', () => {
  const store = new Map([['atlas.customs.sheet.consent.v1', 'yes']]);
  const localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const g = new Function('localStorage', `
    var SHEET_CONSENT = 'atlas.customs.sheet.consent.v1', CONSENT_DAYS = 30;
    ` + fn('consentRecord') + fn('sheetConsent') + `
    return { sheetConsent, consentRecord };
  `)(localStorage);
  assert.equal(g.consentRecord().keepPrior, true, 'an undated yes is keep-prior');
  assert.equal(g.sheetConsent(), true, 'a rule written after it must not expire it');
});

test('no row is written before the worksheet opt-in is accepted', () => {
  const store = new Map();
  const localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
  };
  const g = new Function('localStorage', `
    var SHEET_PREFIX = 'atlas.customs.sheet.v2.', SHEET_LEGACY = 'atlas.customs.sheet.v1', SHEET_CONSENT = 'atlas.customs.sheet.consent.v1', CONSENT_DAYS = 30;
    var MARKETS = ['EG'], sheetSaved = false, sheetNeedsConsent = false;
    var sheet = [{ jurisdiction: 'EG', code: '1234567890' }];
    ` + fn('marketKey') + fn('consentRecord') + fn('writeConsentRecord') + fn('sheetConsent') + fn('grantSheetConsent') + fn('saveSheet') + `
    return { saveSheet, sheetConsent, grantSheetConsent, saved: () => sheetSaved, needs: () => sheetNeedsConsent };
  `)(localStorage);

  assert.equal(g.sheetConsent(), false, 'a fresh browser has not agreed to anything');
  assert.equal(g.saveSheet(), false, 'the save must be refused, not written and explained later');
  assert.equal(g.saved(), false);
  assert.equal(g.needs(), true, 'the page has to know the refusal was consent, not a browser that will not store');
  assert.equal(store.size, 0, 'nothing may reach storage before the box is ticked');

  assert.equal(g.grantSheetConsent(), true);
  assert.equal(g.sheetConsent(), true);
  assert.equal(g.saveSheet(), true);
  assert.equal(g.needs(), false);
  assert.deepEqual(JSON.parse(store.get('atlas.customs.sheet.v2.EG')), [{ jurisdiction: 'EG', code: '1234567890' }]);
});

test('an amount the API refuses is refused by the page, with the same limit', () => {
 const h=harness();
 assert.equal(h.parseAmount('999999999999').ok,false,'a trillion must not price');
 assert.equal(h.parseAmount('999999999999').code,'too_large');
 assert.equal(h.parseAmount('1000000001').ok,false,'one over the limit must not price');
 assert.equal(h.parseAmount('1000000000').ok,true,'exactly the limit prices');
 assert.equal(h.parseAmount('-100').ok,false);
 // The page and the API must not drift apart: one limit, read from both files.
 const pageLimit=/var MAX_AMOUNT = ([0-9.e+]+);/.exec(source)[1];
 const apiLimit=/const MAX_AMOUNT = ([0-9]+);/.exec(readFileSync(new URL('../lib/customs/handler.mjs',import.meta.url),'utf8'))[1];
 assert.equal(Number(pageLimit),Number(apiLimit),'the page prices a different ceiling than the API accepts');
});

test('each language reads its own number format and refuses the other one', () => {
 const cases=[
  ['en','1,234.56',1234.56],['en','1234.56',1234.56],
  ['de','1.234,56',1234.56],['de','1234,56',1234.56],
  ['es','1.234,56',1234.56],['fr','1\u202f234,56',1234.56],['fr','1 234,56',1234.56],
  ['ru','1 234,56',1234.56],['hi','1,234.56',1234.56],['zh-hans','1,234.56',1234.56],
  ['ar','1,234.56',1234.56]
 ];
 for (const [lang,text,want] of cases) {
  const h=harness([],lang);
  const got=h.parseAmount(text);
  assert.equal(got.ok,true,lang+' refused its own form '+text);
  assert.equal(got.value,want,lang+' misread '+text);
 }
 const foreign=[['de','1,234.56','1.234,56'],['fr','1,234.56','1\u202f234,56'],['es','1,234.56','1.234,56'],['ru','1,234.56','1 234,56'],['en','1.234,56','1,234.56']];
 for (const [lang,text,example] of foreign) {
  const h=harness([],lang);
  const got=h.parseAmount(text);
  assert.equal(got.ok,false,lang+' accepted the other locale form '+text);
  assert.equal(got.code,'other_locale',lang+' did not name the reason for '+text);
  assert.equal(got.example,example,lang+' did not carry its own example');
 }
 // The English page keeps every amount it prices today.
 const en=harness([],'en');
 for (const text of ['1000','1,000.50','0.99','12']) assert.equal(en.parseAmount(text).ok,true,'en lost '+text);
});
