export function readId(rows,id){
 if(!Array.isArray(rows)||typeof id!=='string'||!/^[AN]:\d{6}:\d{3}$/.test(id))return null;
 return rows.find(row=>row[0]===id)||null;
}
if(typeof document!=='undefined'){
 const input=document.getElementById('mr-id'),b=document.getElementById('mr-search'),out=document.getElementById('mr-result');
 if(input&&b&&out){
  let data=null,seq=0;
  input.addEventListener('input',()=>{seq++;out.textContent='';b.disabled=false;});
  const run=async()=>{
   const id=input.value.trim(),ticket=++seq;out.textContent='';
   if(!/^[AN]:\d{6}:\d{3}$/.test(id)){out.textContent='Enter only the exact product ID, e.g. N:123456:001. أدخل المعرّف فقط.';return;}
   b.disabled=true;out.textContent='Loading public reference…';
   try{
    if(!data){const r=await fetch('/data/homzdoctor/us-orangebook-identity-reference.json');if(!r.ok)throw Error('reference');const d=await r.json();if(d.snapshot!=='2026-12-29'||!Array.isArray(d.records)||d.records.length!==49166)throw Error('schema');data=d.records;}
    if(ticket!==seq)return;const row=readId(data,id);
    out.textContent=row?row[0]+' — '+row[1]:'No exact identity in this snapshot. لا يوجد معرّف مطابق.';
   }catch{if(ticket===seq){data=null;out.textContent='Reference unavailable. المرجع غير متاح.';}}finally{if(ticket===seq)b.disabled=false;}
  };
  b.addEventListener('click',run);input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();if(!b.disabled)run();}});
 }
}
