'use strict';
// Offline exact-source value summary regression. The UI function is extracted;
// no full app initialization, provider, network, rate engine or actual invoice.
function runTests(source) {
  function grab(text,name,next) {
    var start=text.indexOf("  function "+name+"(");
    var end=text.indexOf("\n  function "+next+"(",start+1);
    if(start<0||end<0) throw Error(name);
    return text.slice(start,end);
  }
  // The parser reads the page's own number format, so the table and the shape test it uses
  // come out of the same source rather than being restated here.
  var numberFormat=/var NUMBER_FORMAT = (\{[\s\S]*?\n  \});/.exec(source);
  if(!numberFormat) throw Error("NUMBER_FORMAT");
  var helpers=["var LANG='en';","var NUMBER_FORMAT = "+numberFormat[1]+";",
    grab(source,"amountShape","parseAmount"),grab(source,"parseAmount","num"),grab(source,"num","tariffUrl"),
    grab(source,"badAmountMessage","clearCandidateNote").split("\n  var candidateNoteGen")[0]].join("\n");
  var localState=source.includes("  var valueInputWarning = '';") ? "var valueInputWarning='';\n" : "";
  var fn=localState+grab(source,"paintValue","paintMissing");
  var harness=`
var MAX_AMOUNT=1e9, labels={'cc-inv':'Invoice','cc-frt':'Freight','cc-ins':'Insurance'};
function node(value=''){return {value,hidden:false,textContent:'',attrs:{},setAttribute(k,v){this.attrs[k]=v},getAttribute(k){return this.attrs[k]??null}}}
var inv=node(''),frt=node(''),ins=node(''),status=node(),valueBox=node(),fx={base:'EGP',rate:1};
var map={};
var document={getElementById:id=>map[id]||(map[id]=node()),querySelector:s=>({textContent:labels[s.match(/for="([^"]+)"/)[1]]})};
var t={partial:'Partial',cif:'VALUE {v}'};
function L(_,d){return d};function setStatus(m,s){status.textContent=m;status.setAttribute('data-state',s||'')};
function money(v){return String(v)};function fmt(s,v){return s.replace('{v}',v.v)};function toEgp(v){return v};function fxRateText(){return '1'};
`;
  var a=new Function(harness+helpers+"\n"+fn+"\nreturn {inv,frt,ins,status,valueBox,map,paint:paintValue,setStatus,labels};")();
  var results=[];var ck=(name,v)=>results.push({name,pass:!!v});
  a.inv.value='invalid';a.frt.value='10';a.paint();
  ck('bad invoice hides summary even with another positive field',a.valueBox.hidden);
  ck('bad invoice aria-invalid',a.inv.getAttribute('aria-invalid')==='true');
  ck('bad invoice has an error',a.status.getAttribute('data-state')==='error');
  a.inv.value='100';a.paint();
  ck('corrected invoice shows value summary',!a.valueBox.hidden);
  ck('corrected invoice aria-invalid cleared',a.inv.getAttribute('aria-invalid')==='false');
  ck('owned error cleared immediately on correction',a.status.textContent==='');
  ck('valid synthetic summary arithmetic unchanged',a.map['cc-v-cif'].textContent==='110');
  a.setStatus('Source unavailable','error');a.paint();
  ck('unrelated source error preserved',a.status.textContent==='Source unavailable');
  a.ins.value='wrong';a.paint();
  ck('invalid insurance hides summary',a.valueBox.hidden);
  a.ins.value='0';a.paint();
  ck('insurance error clears after correction',a.status.textContent==='');
  ck('corrected insurance resumes summary',!a.valueBox.hidden);
  a.setStatus('That is not a number I can use: enter an amount in digits, up to two decimals, not negative.','error');a.paint();
  ck('legacy generic amount-validation error clears',a.status.textContent==='');
  a.inv.value='';a.frt.value='';a.paint();
  ck('empty input still hides summary',a.valueBox.hidden);
  a.inv.value='12,34';a.frt.value='1';a.paint();
  ck('ambiguous grouping stays invalid and hides summary',a.valueBox.hidden&&a.inv.getAttribute('aria-invalid')==='true');
  a.labels['cc-inv']='قيمة الفاتورة';a.inv.value='bad';a.paint();
  ck('error names the existing localized field label',a.status.textContent.includes('قيمة الفاتورة'));
  a.inv.value='١٢';a.paint();
  ck('Arabic numeric input clears error without change of parser',a.status.textContent===''&&a.map['cc-v-cif'].textContent==='13');
  a.setStatus('Awaiting source','warn');a.paint();
  ck('unrelated warning state preserved',a.status.textContent==='Awaiting source'&&a.status.getAttribute('data-state')==='warn');
  return results;
}
if(typeof module!=='undefined') module.exports={runTests};

// Persist and execute the exact receipt's assertions against the combined source.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../atlas-pages/customs.js'),'utf8');
const results=runTests(source);
assert.equal(results.length,17);
for(const row of results)test(row.name,()=>assert.equal(row.pass,true));
