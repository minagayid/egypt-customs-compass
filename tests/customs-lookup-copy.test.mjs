import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../atlas-pages/customs.js',import.meta.url),'utf8');
const build=readFileSync(new URL('../scripts/build-atlas-pages.py',import.meta.url),'utf8');
const langs=['en','ar','de','es','fr','hi','ru','zh-hans'];
const labels=['Other published lines that also fit','بنود منشورة تانية بتطابق كمان','Andere veröffentlichte Positionen, die ebenfalls passen','Otras líneas publicadas que también encajan','D’autres lignes publiées qui correspondent aussi','अन्य प्रकाशित पंक्तियाँ जो भी मेल खाती हैं','Другие опубликованные позиции, которые тоже подходят','其他同样吻合的公布税则行'];
for(const label of labels)assert.ok(build.includes("sheet_alt='"+label+"'"));
function fn(name){const start=source.indexOf('  function '+name+'(');assert.ok(start>=0,name);const end=source.indexOf('\n  }\n',start);assert.ok(end>start,name);return source.slice(start,end+4)}
function el(){return {innerHTML:'stale',hidden:false,textContent:'stale',attrs:{},children:[],setAttribute(k,v){this.attrs[k]=v},getAttribute(k){return this.attrs[k]},querySelectorAll(s){if(s!=='[data-pick]')return [];this.children=Array.from(this.innerHTML.matchAll(/data-pick="([^"]+)"/g),m=>({getAttribute:()=>m[1],addEventListener(k,f){this.click=f;}}));return this.children;}}}
function harness(lang){
 const nodes={};const node=id=>nodes[id]??=el();const picks=[];
 const h={LANG:lang==='ar'?'ar':'en',document:{documentElement:{lang},getElementById:node},mode:'US',L:(k,d)=>k==='sheet_alt'?labels[langs.indexOf(lang)]:d,esc:x=>String(x??''),bdi:String,latinDigits:String,arSpelling:String,readSheetBlock:()=>'',storeFor:()=>({name_en:'United States',name_ar:'الولايات المتحدة'}),askAmounts:()=>({value:{invoice:0,freight:0,insurance:0}}),detectHints:()=>({places:[],amount:null}),askEl:{value:'fixture product',focus(){h.focused=true}},EXCL:{'unknown charge':{}},exclText:x=>x,specialUseCandidate:()=>null,specialUse:null,inputWords:String,pickAlternative:c=>picks.push(c),picks,
  confirmBox:node('confirmBox'),askHead:node('head'),askList:node('list'),askCovers:node('covers'),askBox:node('box'),askStatus:node('status'),exclBox:node('exclBox'),exclList:node('exclList'),clearCandidateNote(){},foldCardCharges(){},moneyOnScreen:true,pendingMoney:{},cardAnswer:{},askSeq:1,renderSpecial(){},cancelPendingAdd(){},pendingAddMatches:()=>false,repriceGate:null,
  clearLine(){h.oldCard=false;h.oldList=false},oldCard:true,oldList:true,askSay(message,state){h.message=message;h.state=state;h.askStatus.textContent=message;h.askStatus.setAttribute('data-state',state)}};
 runInNewContext(['paintAlts','classifySheet','clearAnswerDetails','askClear','invalidateMoney','emptyAskCopy','askSubmit'].map(fn).join('\n'),h);
 return h;
}
const line={code:'01012100',description_ar:'Fixture item',effective_from:'2026-12-20'};
const answer={line,rates:{parts:[{applied:true,category_en:'Import duty',percent:5,rate_text:'5%'}]},classification:{alternatives:[{code:'01012900',duty:'0%',vat:''},{code:'01022100',duty:'10%',vat:''}]}};
test('one localized alternatives heading/list, accessible buttons and expert explanation in all eight locales',()=>{
 for(const lang of langs){const h=harness(lang);const sheet=h.classifySheet(answer,line);
  h.paintAlts(answer,line);const external=h.document.getElementById('cc-a-alts');
  assert.equal((sheet+external.innerHTML).split(labels[langs.indexOf(lang)]).length-1,1,lang);
  assert.equal((sheet.match(/data-pick=/g)||[]).length,0,lang);
  assert.equal((external.innerHTML.match(/data-pick=/g)||[]).length,2,lang);
  assert.match(sheet,/Needs expert confirmation|not a classification opinion/i,lang);
  assert.match(sheet,/more than one published line at different rates/i,lang);
  assert.equal(external.hidden,false);external.children[0].click();assert.deepEqual(h.picks,['01012900']);
 }
});
test('new/failed reading and empty submission clear old alternatives, disagreement and confirmation',()=>{
 for(const lang of langs){const h=harness(lang);
  for(const id of ['cc-a-alts','cc-a-disagree','cc-a-sheet']) h.document.getElementById(id).innerHTML='stale item';
  h.askEl.value=' ';h.askSubmit();
  assert.equal(h.state,'warn',lang);assert.equal(h.focused,true,lang);assert.equal(h.oldCard,false);assert.equal(h.oldList,false);
  assert.equal(h.askBox.hidden,false);assert.equal(h.message,h.emptyAskCopy());assert.ok(h.message.length>10);
  if(lang!=='en')assert.notEqual(h.message,'Enter a tariff code, product link or description first.');
  for(const id of ['cc-a-alts','cc-a-disagree','cc-a-sheet']) assert.equal(h.document.getElementById(id).innerHTML,'',lang);
  assert.equal(h.document.getElementById('cc-a-alts').hidden,true);assert.equal(h.document.getElementById('cc-a-disagree').hidden,true);assert.equal(h.confirmBox.hidden,true);
  // New reading clears auxiliary result panels too, before asynchronous work.
  h.document.getElementById('cc-a-alts').innerHTML='stale';h.confirmBox.hidden=false;h.askClear();
  assert.equal(h.document.getElementById('cc-a-alts').innerHTML,'');assert.equal(h.confirmBox.hidden,true);
 }
});
test('no alternatives hides the single list without leaving earlier buttons',()=>{
 const h=harness('en');h.paintAlts(answer,line);h.paintAlts({classification:{alternatives:[]}},line);
 const external=h.document.getElementById('cc-a-alts');assert.equal(external.hidden,true);assert.equal(external.innerHTML,'');
});
