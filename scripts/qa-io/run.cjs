const fs = require('node:fs'), vm = require('node:vm');
const src=fs.readFileSync(process.argv[2]||'customs.js','utf8');
const out=[];
function app(lang){
 const nodes = new Map(), storage = new Map(), blobs=[];
 function node(id) {
  return {id, textContent:'',value:'',style:{},classList:{add(){},remove(){},toggle(){}}, events:{},children:[],
   addEventListener(k,f){this.events[k]=f},click(){this.events.click?.()}, setAttribute(){},getAttribute(){return null},removeAttribute(){},
   appendChild(b){this.children.push(b)},removeChild(){},querySelector(){return null},querySelectorAll(){return []},closest(){return null},focus(){}};
 }
 function get(id){ if(!nodes.has(id)) nodes.set(id,node(id));return nodes.get(id)}
 const document={documentElement:{lang,style:{}},getElementById:get,createElement:node,body:node('body'),querySelector(){return null},querySelectorAll(){return []},addEventListener(){}};
 const location={pathname:'/'+lang+'/customs/',search:'',hash:''};
 const window={atlasI18n:()=>({}),atlasFmt:(s,x)=>String(s).replace(/{(\w+)}/g,(_,k)=>x[k]),location,addEventListener(){}};
 const localStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
 const env={document,window,location,URLSearchParams,localStorage,Blob,URL:{createObjectURL(blob){blobs.push(blob);return 'blob:test'}},setTimeout(){},clearTimeout(){},fetch:()=>new Promise(()=>{})};
 const hook='window.qa={parseAmount,currentCif,askAmounts,chargesShown,editWorksheetRow,canReplaceWorksheetRow,worksheetRowIssue,sheetCsv,sheetRows,get:()=>sheet,load:r=>{sheet=r},persist:()=>{saveSheet();sheet=readSheet()}};';
 vm.runInNewContext(src.replace(/\}\)\(\);\s*$/,hook+'})();'),env,{timeout:1500});
 return {qa:window.qa,get,blobs};
}
const samples={en:'1,234.56',ar:'١٬٢٣٤٫٥٦',de:'1.234,56',es:'1.234,56',fr:'1\u202f234,56',ru:'1\xa0234,56',hi:'1,234.56','zh-hans':'1,234.56'};
async function check(lang,sample){
 const {qa:q,get,blobs}=app(lang),comma=['de','es','ru','fr'].includes(lang),dec=comma?',':'.';
 const test=(name,ok)=>out.push({lang,name,ok:!!ok});
 const scope='SYNTHETIC · '+lang+' · لا إقرار، "تجريبي"';
 get('cc-declaration-scope').textContent=scope;
 const valid=[[sample,1234.56],['0',0],['1000000000',1e9],['999999999'+dec+'99',999999999.99],['12345'+dec+'075',12345.08]];
 if(lang==='hi')valid.push(['12,34,567.89',1234567.89],['१२,३४,५६७.८९',1234567.89]);
 if(lang==='ar')valid.push(['۱٬۲۳۴٫۵۶',1234.56]);
 for(const [v,expected] of valid){
  get('cc-inv').value=v;
  test('read '+v,q.askAmounts().ok&&q.askAmounts().value.invoice===expected&&q.currentCif()===expected)
 }
 get('cc-frt').value='0'+dec+'01';get('cc-inv').value='1000000000';
 test('sum overflow',q.currentCif()===null);get('cc-frt').value='';
 function row(cif=50,amt=2,market='EG'){
  const answer={jurisdiction:market,line:{citation:'مرجع, "A"\r\nline 2'},assumptions:['test only'],estimate:{currency:'EGP',customs_value:cif,components:[{category_en:'Test',rate_text:'sample',base:cif,amount:amt},{category_en:'ignore',status:'not_applied'}],total_charges:amt,landed_total:cif+amt,excludes:['X','Y']}};
  if(market==='AU')answer.estimate.total_kind='partial_standard_electronic_subtotal';
  return {jurisdiction:market,code:'001.20',component:'duty',currency:'EGP',cif,rate:0,rateLabel:'sample',en:'تجربة, &quot;A&quot; <br> 中国',ar:'تجربة',source:'Fixture',read_on:'2026-12-30',eff:'2026-01-01',shown:q.chargesShown(answer),receipt_version:1};
 }
 function emit(rows,name){
  q.load(rows);q.sheetRows();let n=blobs.length;get('cc-sheet-csv').click();
  if(blobs.length>n)return blobs.at(-1);
 }
 async function record(rows,name){
  let b=emit(rows,name),csv=b?Buffer.from(await b.arrayBuffer()).toString('utf8'):null;
  out.push({lang,name,scope,csv,mime:b?.type,display:get('cc-sheet-total').textContent});
 }
 await record([row()],'initial');
 const bad=['','  ','-1','12x','1e3','1000000000'+dec+'01','1000000001',comma?'1,234.56':'1.234,56','1 23 456'];
 for(const raw of bad){
  let a=row(); q.editWorksheetRow(a,raw);
  test('blocked edit '+JSON.stringify(raw),q.worksheetRowIssue(a)==='value'&&!emit([a],'blocked'));
 }
 let old=row();q.load([old]);q.editWorksheetRow(old,'60'+dec+'25');q.persist();old=q.get()[0];
 test('stale after persistence',q.worksheetRowIssue(old)==='price'&&!emit([old],'blocked')&&get('cc-sheet-total').textContent.startsWith('—'));
 const fresh=row(60.25,3);
 test('replacement identity',q.canReplaceWorksheetRow(old,fresh)&&['jurisdiction','code','component','regime','cif'].every(k=>!q.canReplaceWorksheetRow(old,{...fresh,[k]:'other'})));
 if(q.canReplaceWorksheetRow(old,fresh))q.load([fresh]);q.persist();
 await record(q.get(),'replaced');
 let html=get('cc-sheet-body').children.at(-1).innerHTML;
 let raw=/class="sval".*?value="([^"]*)"/.exec(html)?.[1];
 test('worksheet editable value',q.parseAmount(raw).value===60.25&&raw==='60'+dec+'25');
 let fx={base:'USD',rate:2,as_of:'2024-02-29',source:'Test',source_url:'https://example.org/test'},a=row();
 a.shown.fx=a.fx=fx;await record([a],'fx');
 for(const [k,v] of Object.entries({rate:0,as_of:'2026-02-29',source:'',source_url:'invalid'})){
  let r=row();r.shown.fx=r.fx={...fx,[k]:v};
  test('invalid FX '+k,!emit([r],'blocked'))
 }
 for(const [k,v] of Object.entries({total:3,landed:999,currency:'USD',customs_value:10,charges:[]})){
  let r=row();r.shown[k]=v;
  test('receipt mismatch '+k,!emit([r],'blocked'));
 }
 await record([row(40,3,'AU')],'partial');
 await record([row(),{code:'001',jurisdiction:'CA',rateLabel:'sample',cif:122,currency:'EGP'},{code:'002',cif:45,jurisdiction:'unknown'}],'mixed');
 await record([row(),row(40,3,'AU')],'multiple');
 test('empty worksheet',!emit([],'blocked'));
}
(async()=>{for(const [lang,sample] of Object.entries(samples))await check(lang,sample);
console.log(JSON.stringify(out))})();
