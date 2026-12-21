import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveLookup,exportSequence} from '../atlas-genopedia/search-export.mjs';

test('Arabic names have explicit stable aliases; an untranslated term is not a no-hit',()=>{
  assert.deepEqual(resolveLookup('الهِيمُوغلوبين'),{source:'hemoglobin',mapped:true});
  assert.deepEqual(resolveLookup('الإنسولين'),{source:'insulin',mapped:true});
  assert.deepEqual(resolveLookup('جين TP53'),{source:'TP53',mapped:true});
  assert.deepEqual(resolveLookup('Q9NP10'),{source:'Q9NP10'});
  for(const term of ['تجدد نفرون غير موثق','بروتين مثال غير معروف','غير معروف TP53','TP٥٣','؟','َ'])assert.equal(resolveLookup(term).source,null);
});
test('FASTA headers use only validated accessions; export preserves and wraps sequence',()=>{
  const sequence='ACDEFGHIKLMNPQRSTVWY'.repeat(5);
  const out=exportSequence({id:'P02144',length:sequence.length,sequence});
  assert.equal(out.filename,'P02144.fasta');assert.equal(out.sequence,sequence);
  const [header,line1,line2,end]=out.fasta.split('\n');
  assert.equal(header,'>P02144 source=https://www.uniprot.org/uniprotkb/P02144/entry');assert.equal(header.split(' ')[0],'>P02144');assert.equal(line1.length,60);assert.equal(line1+line2,sequence);assert.equal(end,'');
  assert.equal(exportSequence({id:'P02144\n>bad',sequence,length:sequence.length}),null);
  assert.equal(exportSequence({id:'P02144',sequence:'ACD ',length:4}),null);
  assert.equal(exportSequence({id:'P02144',sequence:'ACA',length:2}),null);
});

test('specific Arabic chain names resolve to reviewed human accessions without assuming an ambiguous chain',()=>{
  for(const [term,source] of [
    ['الهيموغلوبين أَلْفَا','P69905'], ['أَلْفَا غـلُوبيـن','P69905'], ['جين هيموجلوبين آلفا','P69905'],
    ['الهيموجلوبين بِيْتَا','P68871'], ['بروتين هيموغلوبين بِيْتَا','P68871'], ['سلسلة بيتا للهيموغلوبين','P68871'],
  ])assert.deepEqual(resolveLookup(term),{source,mapped:true});
  assert.deepEqual(resolveLookup('خضاب الدم'),{source:'hemoglobin',mapped:true});
  for(const term of ['الهيموغلوبين الجنيني','هيموغلوبين ألفا بيتا','هيموغلوبين دلتا','مستوى الهيموغلوبين','علاج فقر الدم']) {
    assert.deepEqual(resolveLookup(term),{source:null});
  }
});
