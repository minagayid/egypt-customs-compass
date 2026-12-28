import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const src=fs.readFileSync(new URL('../atlas-pages/innovator.js',import.meta.url),'utf8');
const snippet=src.slice(src.indexOf('  var REASON_TEXT = {'),src.indexOf('  function renderSources()'));
assert.ok(snippet.includes('function sourceWords'));
const built={en:{reason_upstream:'answered with an error',reason_request:'could not be reached',src_failed:'did not answer ({s})'},ar:{reason_upstream:'رد بخطأ',reason_request:'مش قادر أوصله',src_failed:'مجاوبش ({s})'}};
for (const lang of ['en','ar','de','fr','es','ru','hi','zh-hans']) test(lang+' maps actual backend failure codes to existing local copy',()=>{
 const dict=built[lang]||JSON.parse(fs.readFileSync(new URL('../atlas-copy/innovator/'+lang+'.json',import.meta.url),'utf8'));
 assert.ok(dict.reason_upstream && dict.reason_request && dict.src_failed);
 const mock={L:(k,d)=>dict[k]||d,fmt:(tpl,vals)=>tpl.replace('{s}',vals.s),document:{documentElement:{lang}}};
 vm.runInNewContext(snippet,mock);
 assert.equal(mock.reasonText({reason:'upstream_error'}),dict.reason_upstream);
 assert.equal(mock.reasonText({reason:'request_failed'}),dict.reason_request);
 assert.equal(mock.sourceWords({reason:'upstream_error'}),dict.reason_upstream,'HTTP error was a response, not no answer');
 assert.equal(mock.sourceWords({reason:'request_failed'}),dict.src_failed.replace('{s}',dict.reason_request));
 assert.equal(mock.reasonText({reason:'upstream'}),dict.reason_upstream);
 assert.equal(mock.reasonText({reason:'request'}),dict.reason_request);
});

