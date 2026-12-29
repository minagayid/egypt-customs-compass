import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const src=fs.readFileSync(new URL('../atlas-pages/customs.js',import.meta.url),'utf8');
const generator=fs.readFileSync(new URL('../scripts/build-atlas-pages.py',import.meta.url),'utf8');
const block=generator.slice(generator.indexOf("CUSTOMS_DECLARATION_SCOPE = {"),generator.indexOf("\ndef demo_customs(t, lang):"));
const scopes={};
for(const line of block.split("\n")){const m=line.match(/^    '([^']+)': '(.*)',$/);if(m)scopes[m[1]]=m[2];}
assert.equal(Object.keys(scopes).length,8);
function fn(n){const i=src.indexOf('  function '+n+'(');const j=src.indexOf('\n  }\n',i);assert(i>=0&&j>i,n);return src.slice(i,j+5);}
const funcs=["csvCell","declarationScopeNotice","rateOnlyWorksheetRow","rateOnlyValueLabel","marketSubtotal","sheetCsv","worksheet"].map(fn).join("\n");
function parseRow(row){const cells=[];let p=0;while(p<row.length){assert.equal(row[p],'"');p++;let v="";while(p<row.length){if(row[p]==='"'){if(row[p+1]==='"'){v+='"';p+=2;continue;}p++;break;}v+=row[p++];}cells.push(v);if(p<row.length){assert.equal(row[p],",");p++;}}return cells;}
for(const [lang,notice] of Object.entries(scopes))test(lang+' TXT/CSV include exact existing scope once and preserve 19-column data shape',()=>{
 const fixture={LANG:lang==="ar"?"ar":"en",document:{getElementById:id=>id==="cc-declaration-scope"?{textContent:" "+notice+" "}:null},worksheetBlocked:()=>false,sheet:[{jurisdiction:"EG",regime:"mfn",component:"duty",code:"SYNTH",en:'Fictional, "quoted"',currency:"EGP",cif:0,rate:0,source:"fixture"}],tariffText:s=>s,knownRows:()=>[],L:(_k,d)=>d,fmt:(s,v)=>s.replace("{market}",v.market).replace("{list}",v.list),cardExportReady:()=>true,num:()=>0,inv:{},frt:{},ins:{},toEgp:x=>x,selected:null,fx:{base:"EGP"},money:x=>String(x),cardReceipt:()=>({shown:null}),currentCif:()=>0,missing:{querySelectorAll:()=>[]}};
 const env=Function(...Object.keys(fixture),funcs+"\nreturn {sheetCsv,worksheet,declarationScopeNotice};")(...Object.values(fixture));
 const csv=env.sheetCsv(),txt=env.worksheet();
 const rows=csv.trimEnd().split("\r\n").map(parseRow);
 assert.ok(rows.every(r=>r.length===19));
 assert.deepEqual([rows[1][3],rows[1][4],rows[1][7]],["SYNTH",'Fictional, "quoted"',"0.00"]);
 assert.equal(rows.at(-1)[4],notice);assert.equal(rows.at(-1).filter(Boolean).length,1);
 assert.equal(txt.split(notice).length,2);assert.equal(csv.split(notice).length,2);
 assert.match(txt,lang==='ar'?/هذه المذكرة ليست رأيًا في التصنيف ولا تتبع أي جهة رسمية\./:/This is not a classification opinion and not affiliated with any authority\./);
});
for(const lang of ["en","ar"])test(lang+' missing rendered notice falls back to exact existing scope',()=>{
 assert.equal(Function("LANG","document",fn("declarationScopeNotice")+"\nreturn declarationScopeNotice();")(lang,{getElementById:()=>null}),scopes[lang]);
});
