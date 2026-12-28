import test from 'node:test';
import assert from 'node:assert/strict';
import {parseLabLine,parseLabRows} from '../lib/homz/lab-report.mjs';

test('short comparator results stay unread as printed, not numeric measurements',()=>{
 for(const text of ['Hb >5.2 g/dL 12-16','Hb > 5.2 g/dL 12-16','Hb >=5.2 g/dL 12-16','Hb ≤5.2 g/dL 12-16','Hb<5.2 g/dL 12-16','Hb: >5.2 g/dL','Hb >٥٫٢ g/dL','Hb < 5.2 g/dL','Hemoglobin >5.2 g/dL 12-16']){
  const parsed=parseLabRows(text);
  assert.equal(parseLabLine(text),null);
  assert.deepEqual(parsed.rows,[]);
  assert.equal(parsed.skipped,1);
  assert.deepEqual(parsed.unread,[{text}]);
 }
});
test('valid neighboring row remains separate from unread comparator',()=>{
 const result=parseLabRows('Hb 140 g/L 120-160\nHb >5.2 g/dL 12-16');
 assert.deepEqual(result.rows,[{name:'Hb',value:140,unit:'g/L',ref_low:120,ref_high:160}]);
 assert.deepEqual(result.unread,[{text:'Hb >5.2 g/dL 12-16'}]);
});
test('ordinary dated metadata remains omitted, printed invalid reference stays explicit',()=>{
 assert.deepEqual(parseLabRows('Collected 24/12/2026').unread,[]);
 const row=parseLabLine('Hb 5.2 g/dL >12');
 assert.equal(row.ref_uncertain,true);
 assert.equal(row.ref_text,'>12');
});
