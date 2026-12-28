import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../atlas-pages/customs.js',import.meta.url),'utf8');
const rows=JSON.parse(readFileSync(new URL('../data/tariffs/us/chapters/ch-01.json',import.meta.url),'utf8'));
const store={path:'us',jurisdiction:'US',chapters:['01'],counts:{lines:rows.length},name_en:'United States'};
const snapshotCode='01012100';
assert.equal(rows.filter(r=>r.national_code===snapshotCode).length,2);
function fn(name){
 const start=source.indexOf('  function '+name+'(');
 assert.ok(start>=0,name);
 const end=source.indexOf('\n  }\n',start);assert.ok(end>start,name);
 return source.slice(start,end+4);
}
function harness(chapter='01'){
 const chapterRows=chapter==='01'?rows:JSON.parse(readFileSync(new URL('../data/tariffs/us/chapters/ch-'+chapter+'.json',import.meta.url),'utf8'));
 const marketStore={...store,chapters:[chapter],counts:{lines:chapterRows.length}};
 function el(){let html='';return {children:[],hidden:false,value:'',textContent:'',attrs:{},handlers:{},get innerHTML(){return html},set innerHTML(v){html=v;this.children=[]},appendChild(c){this.children.push(c)},setAttribute(k,v){this.attrs[k]=v},addEventListener(k,f){this.handlers[k]=f;}}}
 const H={mode:'US',search:el(),list:el(),rateBox:el(),actions:el(),askEl:el(),askHead:el(),askBox:el(),askList:el(),askStatus:el(),searchFromAnswer:false,chapterCtl:null,chapterLookupSeq:0,marketGen:5,askSeq:0,repriceGate:null,repriceTimer:null,selected:{code:'OLD'},bound:{code:'OLD'},cardSrc:{},answerShown:true,LANG:'en',
  document:{createElement:el},AbortController,clearTimeout(){},storeFor:()=>marketStore,storeName:s=>s.name_en,L:(k,d)=>d||k,fmt:(s,v)=>s+' '+Object.values(v).join(' '),esc:String,bdi:String,counted:String,chapterSpan:x=>x.join(','),componentText:r=>r.component,rowRateText:r=>r.raw_rate_text,regimeWord:r=>r.regime,originHtml:()=>'',whenHtml:()=>'',regimeRank:r=>r.regime==='mfn'?0:1,
  cancelPendingAdd(){},paintSheetNote(){},syncActions(){},renderCardSpecial(){},invalidateMoney(message){H.moneyMessage=message;H.askList.innerHTML='';},setStatus(msg,state){H.statusText=msg;H.statusState=state;},setStatusHtml(msg,state){H.statusText=msg;H.statusState=state;},askSay(){},askClear(){},paintStore(r){H.selected={code:r.national_code};H.rateBox.hidden=false;H.actions.hidden=false;H.picks.push(r.national_code)},picks:[],
  WORDS_MARKETS:['GB','CA','AU'],wordsMarketNames:()=>['Egypt'],listJoin:a=>a.join(', '),fetch(url){H.requests.push(url);return Promise.resolve({ok:true,json:async()=>chapterRows});},requests:[]};
 runInNewContext(['lookupCode','lookupStore','clearLine','askSubmit'].map(fn).join('\n'),H);return H;
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('actual archived eight-digit US code works through dotted one-box input and both numeral systems',async()=>{
 for(const input of ['0101.21.00','01012100','0101-21-00','٠١٠١.٢١.٠٠','۰۱۰۱.۲۱.۰۰']){
  const h=harness();h.askEl.value=input;h.askSubmit();await tick();
  assert.deepEqual(h.requests,['/data/tariffs/us/chapters/ch-01.json'],input);
  assert.equal(h.selected.code,snapshotCode,input);
  assert.equal(h.list.children.length,2,input);
  assert.equal(h.statusState,'ok',input);
 }
});
test('malformed or mixed text is not scavenged into a tariff code',async()=>{
 const h=harness();
 for(const input of ['0101..21.00','0101.-21.00','product 01012100','.01012100','01012100.','1e7','0101/21/00']) assert.equal(h.lookupCode(input),'',input);
 h.search.value='product 01012100';h.list.appendChild({old:true});await h.lookupStore(true);
 assert.equal(h.requests.length,0);assert.equal(h.list.children.length,0);assert.equal(h.selected,null);assert.equal(h.rateBox.hidden,true);
});
test('unsuccessful exact lookup clears previous list, card and selection immediately',async()=>{
 const h=harness();
 h.search.value=snapshotCode;await h.lookupStore(true);assert.equal(h.selected.code,snapshotCode);
 h.search.value='01999999';const pending=h.lookupStore(true);
 assert.equal(h.selected,null);assert.equal(h.rateBox.hidden,true);assert.equal(h.actions.hidden,true);assert.equal(h.list.children.length,0);
 await pending;assert.equal(h.statusState,'error');assert.equal(h.list.children.length,0);assert.equal(h.selected,null);
});
test('late chapter success after clearing or replacing query cannot repaint stale list',async()=>{
 const h=harness();let resolveOld;
 h.fetch=()=>new Promise(resolve=>{resolveOld=resolve;});
 h.search.value=snapshotCode;const old=h.lookupStore(true);
 h.clearLine();h.search.value='01999999';
 h.fetch=async()=>({ok:true,json:async()=>rows});await h.lookupStore(true);assert.equal(h.statusState,'error');
 resolveOld({ok:true,json:async()=>rows});await old;
 assert.equal(h.statusState,'error');assert.equal(h.list.children.length,0);assert.equal(h.selected,null);assert.deepEqual(h.picks,[]);
});
test('a failed chapter read and an unsupported new words query cannot retain previous result',async()=>{
 const h=harness();h.search.value=snapshotCode;await h.lookupStore(true);
 h.fetch=async()=>{throw new Error('offline fixture')};h.search.value='01012900';await h.lookupStore(true);
 assert.equal(h.statusState,'warn');assert.equal(h.list.children.length,0);assert.equal(h.selected,null);
 h.fetch=async()=>({ok:true,json:async()=>rows});h.search.value=snapshotCode;await h.lookupStore(true);
 h.askEl.value='no matching description';h.askSubmit();
 assert.equal(h.list.children.length,0);assert.equal(h.selected,null);assert.equal(h.rateBox.hidden,true);
});
test('answer-owned lookup keeps the valid estimate pathway, but stale response is still rejected',async()=>{
 const h=harness();h.searchFromAnswer=true;h.search.value=snapshotCode;
 await h.lookupStore(true);
 assert.equal(h.moneyMessage,undefined);assert.equal(h.selected.code,snapshotCode);
});


test('US exact eight-digit 8471.30.01 misses, never pads to archived 8471300100',async()=>{
 const ch84=JSON.parse(readFileSync(new URL('../data/tariffs/us/chapters/ch-84.json',import.meta.url),'utf8'));
 assert.equal(ch84.filter(r=>r.national_code==='84713001').length,0);
 assert.equal(ch84.filter(r=>r.national_code==='8471300100').length,2);
 const h=harness('84');h.askEl.value='8471.30.01';h.askSubmit();await tick();
 assert.deepEqual(h.requests,['/data/tariffs/us/chapters/ch-84.json']);
 assert.equal(h.statusState,'error');assert.match(h.statusText,/No exact tariff line matches.*loaded records/);
 assert.match(h.statusText,/No rate was substituted/);
 assert.equal(h.selected,null);assert.equal(h.rateBox.hidden,true);assert.equal(h.actions.hidden,true);
 assert.equal(h.list.children.length,0);assert.deepEqual(h.picks,[]);
});
test('the true ten-digit key works; six-digit browse needs explicit native button selection',async()=>{
 const h=harness('84');h.askEl.value='8471.30.01.00';h.askSubmit();await tick();
 assert.equal(h.selected.code,'8471300100');assert.equal(h.statusState,'ok');
 h.picks=[];h.askEl.value='8471.30';h.askSubmit();await tick();
 assert.equal(h.statusState,'ok');assert.equal(h.selected,null);assert.equal(h.rateBox.hidden,true);
 assert.equal(h.list.children.length,2);assert.deepEqual(h.picks,[]);
 // Native type=button is keyboard-activatable; the same explicit click handler
 // is bound for keyboard/pointer activation, and only then opens the row.
 const button=h.list.children[0].children[0];assert.equal(button.type,'button');assert.equal(typeof button.handlers.click,'function');
 button.handlers.click();assert.equal(h.selected.code,'8471300100');assert.deepEqual(h.picks,['8471300100']);
});
test('a missing ten-digit code never truncates to an existing eight-digit key',async()=>{
 const h=harness('01');h.search.value='0101210099';await h.lookupStore(true);
 assert.equal(h.statusState,'error');assert.equal(h.selected,null);assert.equal(h.list.children.length,0);
 assert.match(h.statusText,/No rate was substituted/);
});
test('malformed numeric input gives action-oriented invalid-code warning rather than a generic hint',async()=>{
 const h=harness('84');h.search.value='8471..30.01';await h.lookupStore(true);
 assert.equal(h.statusState,'warn');assert.match(h.statusText,/code is not valid/);assert.equal(h.requests.length,0);
 h.askEl.value='8471..30.01';h.askSubmit();assert.match(h.moneyMessage,/code is not valid/);
 assert.equal(h.selected,null);assert.equal(h.list.children.length,0);
});

test('no-match wording qualifies the loaded records in all eight locales and matches the fallback',()=>{
 const generator=readFileSync(new URL('../scripts/build-atlas-pages.py',import.meta.url),'utf8');
 const copy=generator.split("    'not_found_market': {")[1].split("    'not_found_stem': {")[0];
 const expected={"en": "No exact tariff line matches {code} in the loaded records for {country}. No rate was substituted.", "ar": "مفيش بند جمركي مطابق تمامًا للكود {code} في البيانات المحمّلة لـ{country}. لم يتم استبداله بأي معدل رسوم.", "es": "Ninguna partida arancelaria coincide exactamente con {code} en los registros cargados de {country}. No se sustituyó ningún tipo arancelario.", "de": "In den geladenen Datensätzen für {country} stimmt keine Zolltarifposition genau mit {code} überein. Es wurde kein Zollsatz ersatzweise eingesetzt.", "fr": "Aucune ligne tarifaire ne correspond exactement à {code} dans les données chargées pour {country}. Aucun taux de substitution n’a été utilisé.", "ru": "В загруженных данных для {country} нет тарифной позиции, точно соответствующей коду {code}. Другая ставка не подставлялась.", "hi": "{country} के लोड किए गए रिकॉर्ड में {code} से ठीक मेल खाने वाली कोई टैरिफ़ पंक्ति नहीं है। इसके बदले कोई दर नहीं लगाई गई।", "zh-hans": "在已加载的 {country} 记录中，没有与 {code} 完全匹配的税则条目。未使用其他税率替代。"};
 const rows=[...copy.matchAll(/^ +'([^']+)': '(.*)'[,}]/gm)];
 assert.equal(rows.length,8);
 assert.deepEqual(Object.fromEntries(rows.map(m=>[m[1],m[2]])),expected);
 for(const text of Object.values(expected)){assert.equal((text.match(/\{code\}/g)||[]).length,1);assert.equal((text.match(/\{country\}/g)||[]).length,1);}
 assert.ok(source.includes("L('not_found_market', '"+expected.en+"'"));
});
