import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const src=fs.readFileSync(new URL('../atlas-dentaloop/assets/crown-studio.js',import.meta.url),'utf8');
function load(locale) {
 const c={console, document:{querySelector:()=>null,createElement:()=>({getContext:()=>null,style:{}}),addEventListener:()=>{},readyState:'complete',documentElement:{lang:locale}},requestAnimationFrame:()=>0,devicePixelRatio:1,location:{pathname:'/',search:'',href:'http://x/'},navigator:{language:locale,userAgent:'node'},localStorage:{getItem:()=>null,setItem:()=>{}},HTMLCanvasElement:class{}};
 c.window=c;c.globalThis=c;
 vm.runInNewContext(src,c,{filename:'crown-studio.js'});
 return c.AtlasCrownStudio;
}
for (const locale of ['en','ar','fr','de','es','ru','hi','zh-hans']) test(locale+' selection state transitions and unavailable renderer',()=>{
 const {selectionCopy}=load(locale);
 const blank=selectionCopy(null,'idle',true), ex=selectionCopy('example','designed',true), held=selectionCopy('licensed','loading',true), refused=selectionCopy('licensed','refused',true), failed=selectionCopy('file','failed',true), uploaded=selectionCopy('file','designed',true);
 for(const x of [blank,ex,held,refused,failed,uploaded]) for(const k of ['note','label','heading','fine']) assert.ok(x[k]);
 assert.equal(blank.tag,''); assert.equal(held.tag,''); assert.equal(refused.tag,''); assert.equal(failed.tag,'');
 assert.equal(blank.heading,refused.heading);assert.equal(held.heading,refused.heading);assert.equal(failed.heading,refused.heading);
 assert.notEqual(ex.heading,refused.heading);assert.equal(ex.heading,uploaded.heading);
 assert.notEqual(ex.note,refused.note);assert.notEqual(ex.note,failed.note);assert.equal(failed.note,uploaded.note);
 if(locale==='en') {assert.equal(uploaded.note,'Selected local file.');assert.doesNotMatch(uploaded.note,/upload/i);}
 if(locale==='ar') {assert.equal(uploaded.note,'الملف المحلي المختار.');assert.doesNotMatch(uploaded.note,/مرفوع|رفع/);}
 assert.equal(ex.tag,ex.label);assert.equal(uploaded.tag,uploaded.label);
 assert.equal(held.note,refused.note);assert.notEqual(held.label,refused.label);
 assert.equal(selectionCopy('licensed','refused',false).tag,'');assert.notEqual(selectionCopy('file','designed',false).label,uploaded.label);
 assert.equal(selectionCopy(null,'idle',false).label,selectionCopy('licensed','refused',false).label);
 assert.ok(refused.note.includes('36'));assert.equal(blank.fine,uploaded.fine);
});
test('actual handler wiring clears stale strings and updates each existing refusal and failure branch',()=>{
 const begin=src.slice(src.indexOf('function beginSelection'),src.indexOf('function clearResult'));
 const design=src.slice(src.indexOf('function design()'),src.indexOf('function loadScan'));
 const file=src.slice(src.indexOf('async function useFile'),src.indexOf('root._csLoadFile'));
 const licensed=src.slice(src.indexOf("on(wrap.querySelector('[data-licensed]')"),src.indexOf('/* ---------------- the study panel'));
 assert.match(begin,/resetScanState\(\);[\s\S]*setSelectionCopy\('loading'\)/);
 assert.equal((design.match(/setSelectionCopy\('refused'\)/g)||[]).length,3);
 assert.match(design,/setSelectionCopy\('designed'\)/);
 assert.match(file,/setSelectionCopy\('failed'\)/); assert.match(licensed,/setSelectionCopy\('failed'\)/);
 assert.doesNotMatch(src,/aria-label="\$\{t\.label\}"/);assert.doesNotMatch(src,/\$\{t\.out\}<\/div>/);
 assert.match(src,/canvas\.setAttribute\('aria-label', copy\.label\)/);
 assert.match(src,/\[data-result-heading\]'\)\.textContent = copy\.heading/);
});

