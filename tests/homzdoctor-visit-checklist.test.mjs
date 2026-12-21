import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
const read=f=>readFileSync(new URL('../atlas-homz/'+f,import.meta.url),'utf8');
test('public visit checklist is a blank paper tool, not a new intake channel',()=>{
 for(const [p,lang,dir] of [['','en','ltr'],['ar/','ar','rtl']]){
  const html=read(p+'homzdoctor/visit-checklist.html');
  assert.match(html,new RegExp(`<html lang="${lang}" dir="${dir}">`));
  assert.doesNotMatch(html,/<(?:form|input|textarea|select|iframe)\b|\bcontenteditable\b|\/api\//i);
  assert.match(html,/connect-src 'none'; form-action 'none'/);
  assert.equal((html.match(/class="write"/g)||[]).length,5);
 }
 const js=read('homzdoctor/visit-checklist.js');
 assert.match(js,/window\.print\(\)/);
 assert.doesNotMatch(js,/fetch|XMLHttpRequest|localStorage|sessionStorage|sendBeacon/);
});
