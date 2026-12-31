export function referenceLookup(records,key) {
 if (!Array.isArray(records)||typeof key!=='string'||!/^\d{2,10}$/.test(key)) return [];
 return records.filter(r=>Array.isArray(r)&&typeof r[0]==='string'&&r[0].startsWith(key));
}
if (typeof document!=='undefined') {
 const q=document.getElementById('cc-uk-q'),b=document.getElementById('cc-uk-search'),s=document.getElementById('cc-uk-status'),list=document.getElementById('cc-uk-results');
 if(q&&b&&s&&list){
  const ar=document.documentElement.lang==='ar';
  const msg={invalid:ar?'أدخل من رقمين إلى ١٠ أرقام.':'Enter 2–10 digits.',loading:ar?'جارٍ تحميل المرجع…':'Loading reference…',failed:ar?'المرجع غير متاح. أعد المحاولة أو افتح المصدر.':'Reference unavailable. Retry or open the source.'};
  let data=null,seq=0;
  q.addEventListener('input',()=>{seq++;list.replaceChildren();s.textContent='';b.disabled=false;});
  const run=async()=>{
   const key=q.value.trim(),ticket=++seq;list.replaceChildren();
   if(!/^\d{2,10}$/.test(key)){s.textContent=msg.invalid;return;}
   b.disabled=true;s.textContent=msg.loading;
   try{
    if(!data){const response=await fetch('/data/customs/uk-classification-reference.json');if(!response.ok)throw Error('reference');const d=await response.json();if(d.source_version!=='v4.0.1563'||d.snapshot!=='2026-07-21'||!Array.isArray(d.records)||d.records.length!==25827)throw Error('schema');data=d.records;}
    if(ticket!==seq)return;const hits=referenceLookup(data,key);
    for(const [code,suffix,sid,desc] of hits.slice(0,50)){const li=document.createElement('li');li.dir='auto';li.textContent=code+' / '+suffix+' (SID '+sid+') — '+desc;list.append(li);}
    s.textContent=ar?hits.length+' سجل؛ المعروض '+Math.min(50,hits.length):hits.length+' records; showing '+Math.min(50,hits.length)+'.';
   }catch{if(ticket===seq){data=null;s.textContent=msg.failed;}}finally{if(ticket===seq)b.disabled=false;}
  };
  b.addEventListener('click',run);q.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();if(!b.disabled)run();}});
 }
}
