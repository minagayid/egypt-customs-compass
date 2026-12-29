import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {copy} from '../atlas-genopedia/locales.mjs';
test('Arabic search hint is compact and preserves both a supported name and full accession',()=>{
  assert.equal(copy.ar.arabicExample,'إنسولين أو P02144');
  assert.ok(copy.ar.arabicExample.length <= 18);
  assert.match(copy.ar.arabicHint,/الاسم الإنجليزي أو رمز الجين أو رقم UniProt/);
  assert.equal(copy.en.example,'Myoglobin: P02144');
  assert.ok(copy.en.example.length <= 17);
  for(const lang of ['en','ar','de','fr','es','ru','hi','zh-hans']){
    const placeholder=copy[lang][lang==='ar'?'arabicExample':'example'];
    assert.match(placeholder,/P02144/);
  }
  const profile=fs.readFileSync(new URL('../atlas-genopedia/profile.mjs',import.meta.url),'utf8');
  assert.match(profile,/id:'q',type:'search',name:'q',placeholder:val\(lang==='ar'\?'arabicExample':'example'\)/);
});
