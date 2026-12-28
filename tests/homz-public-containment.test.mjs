import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {onRequestPost} from '../functions/api/homz/cases.js';

test('public intake is denied before reading any body or touching storage',async()=>{
  for(const mode of [undefined,'demo','unknown']){
    const attempted=[];
    const request=new Proxy({}, {get(_target,key){attempted.push('request:'+String(key));throw Error('No request body or identity should be read');}});
    const binding=new Proxy({}, {get(_target,key){attempted.push('storage:'+String(key));throw Error('No storage should be read');}});
    const response=await onRequestPost({request,env:{HOMZ_MODE:mode,HOMZ_KV:binding}});
    assert.equal(response.status,403);
    assert.match(response.headers.get('cache-control'),/no-store/);
    const result=await response.json();
    assert.equal(result.error,'demo_read_only');assert.equal(result.case,undefined);
    assert.match(result.message,/No case was assessed or saved/);
    assert.deepEqual(attempted,[]);
  }
});

const locales=['en','ar','es','de','fr','ru','hi','zh-hans'];
test('each generated public landing contains standing help before the only research action, no intake or triage module',()=>{
  const json=execFileSync('python3',['-c',`
import importlib, json, pathlib, sys
sys.path.insert(0, 'scripts')
m=importlib.import_module('build-atlas-pages')
p=m.make_pages(pathlib.Path('.'))
print(json.dumps({lang: p[('' if lang=='en' else lang+'/')+'homzdoctor/index.html'] for lang in m.LANGS}))
`],{encoding:'utf8',maxBuffer:2e6});
  const pages=JSON.parse(json);
  assert.deepEqual(Object.keys(pages).sort(),[...locales].sort());
  for(const lang of locales){
    const p=pages[lang].match(/<main\b[\s\S]*?<\/main>/)[0];
    assert.match(p,/data-standing-help="1"/);
    assert.match(p,/data-homz-nonassessment="1"/);
    const link=(lang==='en'?'':'/'+lang)+'/homzdoctor/model-lab/';
    assert.equal(p.indexOf('data-standing-help="1"')<p.indexOf('href="'+link+'"'),true);
    assert.doesNotMatch(p,/<(?:form|input|textarea|select)\b|hd-one|\/api\/homz\/cases|homzdoctor\/enter|\/homzdoctor\/app\//);
    assert.doesNotMatch(pages[lang],/src="\/site\/homzdoctor.js/);
  }
});
test('both direct public case routes have same no-assessment boundary, no inputs, no app module or draft storage activation',()=>{
  for(const lang of ['en','ar']){
    const p=fs.readFileSync(new URL('../atlas-homz/'+(lang==='ar'?'ar/':'')+'homzdoctor/app/index.html',import.meta.url),'utf8');
    const main=p.match(/<main\b[\s\S]*?<\/main>/)[0];
    assert.match(main,/data-standing-help="1"/);
    assert.match(main,/data-homz-nonassessment="1"/);
    assert.match(main,/\/homzdoctor\/model-lab\//);
    assert.doesNotMatch(p,/<(?:form|input|textarea|select)\b|homzdoctor\/app\.js|hd-story|hd-form|hd-draft/);
  }
});
test('fixed fictional model-lab selector remains, local OCR no longer requests real reports',()=>{
  for(const lang of locales){
    const path='../atlas-homz/'+(lang==='en'?'':lang+'/')+'homzdoctor/model-lab/index.html';
    const p=fs.readFileSync(new URL(path,import.meta.url),'utf8');
    assert.match(p,/id="fixture"/);assert.match(p,/id="run"/);
    assert.doesNotMatch(p,/<textarea\b|type="file"/);
  }
  const ocr=fs.readFileSync(new URL('../atlas-homz/homzdoctor/ocr-check.html',import.meta.url),'utf8');
  assert.match(ocr,/Use only fictional, synthetic lab report images/);
  assert.match(ocr,/This checks transcription, not clinical interpretation/);
  assert.match(ocr,/type="file"/);assert.doesNotMatch(ocr,/Drop in real reports/);
});
