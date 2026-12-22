import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const locales=['ar','de','en','es','fr','hi','ru','zh-hans'];
function table(path) {
 const source=readFileSync(new URL(path,import.meta.url),'utf8');
 const start=source.indexOf('var PRACTICE_COPY='),end=source.indexOf('function pt(');
 assert.ok(start>=0&&end>start);
 return JSON.parse(JSON.stringify(runInNewContext(source.slice(start,end)+';PRACTICE_COPY')));
}
test('both public DentaLoop lab controllers provide 15 localized practice messages in all eight languages',()=>{
 // One controller now, in every language, so the Arabic messages are asserted where they live
 // rather than by comparing a second copy to the first.
 const main=table('../atlas-dentaloop/lab/denta.js');
 assert.deepEqual(Object.keys(main).sort(),locales);
 for(const locale of locales) {
  const entries=main[locale];
  assert.equal(entries.length,15,locale);
  entries.forEach((msg,i)=>{
   assert.ok(typeof msg==='string'&&msg.trim(),locale+' key '+i);
   if(locale!=='en') assert.notEqual(msg,main.en[i],locale+' key '+i+' falls back to English');
  });
 }
});
