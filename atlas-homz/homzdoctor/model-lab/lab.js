'use strict';
// A module, so the fallback below is the same rules the case page runs rather than a copy.
import { fixedScreenText } from './fixed-screen.mjs';
const select=document.getElementById('fixture'), button=document.getElementById('run'), status=document.getElementById('status'), result=document.getElementById('result'), input=document.getElementById('input'), resultTitle=document.getElementById('result-title');
// The heading is two elements: the English on its own line and the Arabic on its own line under
// it, right to left. One string carrying both wraps inside a left-to-right heading and drops the
// end of the Arabic phrase onto the next line, where an Arabic reader meets the tail first.
const TITLE_MODEL={en:'2 · Model output (research only)',ar:'مخرجات النموذج (بحث فقط)'}, TITLE_FIXED={en:'2 · Fixed screen answer, no model',ar:'إجابة الفحص الثابت، من غير موديل'};
const titleEn=document.getElementById('result-title-en'), titleAr=document.getElementById('result-title-ar');
function setTitle(title){
  // The heading is two spans in the English page. The other language pages carry a single
  // static heading of their own, so there is nothing to set there and nothing to throw:
  // an unguarded write here stopped the whole page at boot in seven languages.
  if(!titleEn||!titleAr) return;
  // Only the English and Arabic pages carry the two-language heading this writes. The other
  // six keep their own static heading, so their ids exist for parity but their text is theirs.
  const pageLang=document.documentElement.lang;
  // The English page shows both lines; the Arabic page shows its own and leaves the English
  // span empty, because an Arabic reader meeting an English heading first is the wrong way
  // round. The other six keep their own static heading.
  if(pageLang==='en'){titleEn.textContent=title.en;titleAr.textContent=title.ar;return;}
  if(pageLang==='ar'){titleEn.textContent='';titleAr.textContent=title.ar||title.en;return;}}
// The result box holds a pre for a model reading and two pre blocks, one per direction, for the
// fixed-screen answer: Arabic punctuation sits at the wrong end of a line when it is run through a
// left-to-right paragraph.
function showBlocks(blocks){result.replaceChildren(...blocks.map(b=>{const pre=document.createElement('pre');pre.textContent=b.text;if(b.lang){pre.lang=b.lang;pre.dir=b.lang==='ar'?'rtl':'ltr';}return pre;}));}
let fixtures=[];
function show(){const f=fixtures.find(x=>x.id===select.value);input.textContent=JSON.stringify(f??{},null,2);result.replaceChildren();setTitle(TITLE_MODEL);}
select.addEventListener('change',show);
async function boot(){try{const response=await fetch('/api/homz/demo-assess',{cache:'no-store'});const data=await response.json();if(!response.ok||data.mode!=='fictional_only'||!Array.isArray(data.fixtures))throw Error();fixtures=data.fixtures;for(const f of fixtures){const o=document.createElement('option');o.value=f.id;o.textContent=f.id;select.append(o);}show();button.disabled=!fixtures.length;status.textContent='Ready: fixed server-owned examples only.';}catch{status.textContent='The research endpoint is unavailable.';}}
button.addEventListener('click',async()=>{button.disabled=true;result.replaceChildren();status.textContent='Requesting a fresh model reading…';try{const r=await fetch('/api/homz/demo-assess',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({fixtureId:select.value,lang:document.documentElement.lang==='ar'?'ar':'en'})});const d=await r.json();if(!r.ok||!d.assessment||d.clinical_release!==false)throw Error(d.error||'unavailable');const a=d.assessment;setTitle(TITLE_MODEL);showBlocks([{text:JSON.stringify({provider:a.provider,model:a.model,summary:a.summary,differential:a.differential,tests:a.tests,clinical_release:false,image_inference:false,prescription:null},null,2)}]);status.textContent='Live response for a fictional case; independent verification required.';}catch(e){
  // The model route is unavailable — the daily cap, a timeout, a provider error. The page still
  // answers: the fixed warning-pattern screen runs on the same fictional fixture, and the answer
  // says in both languages that the clinical check did not run. A reader is never left with an
  // error string where an answer goes, and a labelled weaker answer never reads as the model's.
  const reason=String((e&&e.message)||'unavailable');
  const fixed=fixedScreenText(fixtures.find(x=>x.id===select.value),reason);
  setTitle(TITLE_FIXED);
  // The code stays out of the page: it is our word for what happened, not the reader's.
  result.dataset.reason=fixed.code;
  showBlocks([{text:fixed.en,lang:'en'},{text:fixed.ar,lang:'ar'}]);
  status.textContent='The clinical check did not run this time. The fixed screen answered instead, and the answer says so.';
}finally{button.disabled=false;}});
boot();
