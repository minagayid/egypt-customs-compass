import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeUspto} from '../functions/_lib/innovator-uspto.mjs';

const ui = readFileSync(new URL('../atlas-pages/innovator.js',import.meta.url),'utf8');
const code = ui.slice(ui.indexOf('  function patentWindow('),ui.indexOf('  function loadPatents('));
const filter = Function(code + '\nreturn patentWindow;')();
function row(meta){
  return normalizeUspto({results:[{applicationNumberText:'100',applicationMetaData:{
    inventionTitle:'Example',filingDate:'2010-12-12',...meta
  }}]})[0];
}
const records = ['2019-12-31','2020-01-01','2020-02-29','2020-12-31','2021-01-01'].map(date=>({dates:{publication:date}}));
const from='2020-01-01', until='2020-12-31';
test('only filing is unknown',()=>assert.equal(row({}).date,''));
test('application uses publication',()=>assert.equal(row({earliestPublicationDate:from}).date,from));
test('grant uses grant date',()=>assert.equal(row({patentNumber:'999',earliestPublicationDate:from,grantDate:until}).date,until));
test('grant without grant date stays unknown',()=>assert.equal(row({patentNumber:'999',earliestPublicationDate:from}).date,''));
test('invalid calendar date',()=>assert.equal(row({earliestPublicationDate:'2022-02-29'}).date,''));
test('from only',()=>assert.deepEqual(filter(records,from).rows,records.slice(1)));
test('until only',()=>assert.deepEqual(filter(records,'',until).rows,records.slice(0,-1)));
test('both inclusive',()=>assert.deepEqual(filter(records,from,until).rows,records.slice(1,-1)));
test('same day',()=>assert.deepEqual(filter(records,from,from).rows,[records[1]]));
test('unknown, conflicting, unverified dates never count for a range',()=>{
 const uncertain=[null,{}, {date:'2020-02-31'}, {dates:{filing:from}}, {dates:{publication:from},date:until},
 ...['unverified','conflicting','unknown'].map(dateStatus=>({dateStatus,date:from}))];
 const result=filter([...records,...uncertain],from,until);
 assert.equal(result.summary.unknown,uncertain.length);
 assert.equal(result.summary.after,1);
 assert.equal(result.summary.before,1);
 assert.deepEqual(result.rows,records.slice(1,-1));
 assert.equal(filter(uncertain).rows.length,uncertain.length);
});
test('initial and subsequent searches both supply boundaries',()=>{
 assert.match(ui,/patentWindow\(data.patents && data.patents.rows, p.from, p.cut\)/);
 assert.match(ui,/loadPatents\(p.q, patentTicket, p.cut, p.from\)/);
});
test('topic response filtered even if the upstream service ignored dates',async()=>{
 const loader=ui.slice(ui.indexOf('  function loadPatents('),ui.indexOf('  function run(nextPage)'));
 const run=Function('fetch','patentWindow',`'use strict';
 let patentGeneration=2, window={}, patentCtrl, patentSources, patentSearchedOn, patentIndexAt, patentPending, patents=[];
 const paintPatentState=()=>{},paintPatentSources=()=>{},renderSources=()=>{};
 ${loader}
 return async (...args)=>{await loadPatents(...args);return patents;}`);
 const all=records.map((x,i)=>({...x,title:'A',publicationNumber:'EP'+i}));
 const mock=async()=>({ok:true,json:async()=>({patents:all})});
 assert.deepEqual(await run(mock,filter)('example',2,until,from),all.slice(1,-1));
 assert.deepEqual(await run(mock,filter)('example',1,until,from),[]);
});
