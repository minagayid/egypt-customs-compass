import { createQueueEntry, transition, mockPay, DEMO_ROWS, aggregate, scenario } from './core.mjs';

const $ = (s) => document.querySelector(s);
const panels = [...document.querySelectorAll('.panel')];
function activate(name) {
  document.querySelectorAll('.tab').forEach(b => {const active=b.dataset.tab===name; b.classList.toggle('active',active); b.setAttribute('aria-pressed',String(active));});
  panels.forEach(p => p.classList.toggle('active', p.id === name));
  if (location.hash !== `#${name}`) history.replaceState(null, '', `#${name}`);
}
document.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => activate(b.dataset.tab)));
activate(['citizen', 'officer', 'policy'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'citizen');

const entry0 = createQueueEntry({ id:'D-1001', item:'حالة افتراضية: جهاز إلكتروني', fixture:'demo_widget', goods:9500, freight:450, insurance:50 });
const entry1 = createQueueEntry({ id:'D-1002', item:'وصف غير كافٍ للتصنيف', fixture:'unsupported', goods:2200, freight:180, insurance:20 });
const queue = [entry0, entry1];
let lastEntryId; let nextId=1003; let imageUrl;
let selectedId = null;
const fmt = n => new Intl.NumberFormat('ar-EG',{minimumFractionDigits:2,maximumFractionDigits:2}).format(n);

function renderEstimate(res) {
  const box = $('#estimate-result'); box.hidden = false;
  if (res.status !== 'illustrative_only') {
    box.innerHTML = `<span class="result-icon">!</span><h3>تحتاج مراجعة يدوية</h3><p class="warning">لا يمكن حساب تقدير لهذه الحالة. لم نُخمن بندًا جمركيًا ولم نتصل بمصدر خارجي.</p><button class="mock-pay" disabled>لا يوجد دفع في العرض التجريبي</button>`;
    return;
  }
  const a = res.amountsEGP;
  const rows = [['قيمة البضاعة',a.goods],['الشحن + التأمين',a.freight+a.insurance],['قيمة افتراضية للحساب',a.customsValue],['رسم افتراضي (10%)',a.duty],['وعاء VAT في العينة',a.vatBase],['VAT افتراضي (14%)',a.vat],['إجمالي رسوم المثال',a.charges]];
  box.innerHTML = `<div class="result-content"><span class="eyebrow">افتراضي — غير صالح للدفع</span><h3>ملخص حساب الحالة</h3><p class="warning">نسب ورسوم اصطناعية ثابتة للعرض؛ ليست تعريفة قانونية أو تقديرًا لمنتج حقيقي.</p><div class="amount-list">${rows.map(([l,v])=>`<div class="amount-row"><span>${l}</span><b>${fmt(v)} ج.م</b></div>`).join('')}<div class="amount-row total"><span>قيمة محمّلة افتراضية</span><b>${fmt(a.landed)} ج.م</b></div></div><p class="reference-note">${res.source} · <a href="${res.tariffSourceUrl}" target="_blank" rel="noreferrer">بحث مصلحة الجمارك ↗</a></p><button class="mock-pay" disabled aria-disabled="true">محاكاة دفع غير مفعّلة — لا بطاقة ولا تحصيل</button></div>`;
}

$('#estimate-form').addEventListener('submit', e => {
  e.preventDefault();
  const entry = createQueueEntry({ id:`D-${nextId++}`, item:$('#item').value.trim(), fixture:$('#fixture').value, goods:$('#goods').value, freight:$('#freight').value, insurance:$('#insurance').value, reference:$('#reference').value });
  lastEntryId=entry.id;
  queue.unshift(entry); renderQueue(); renderCitizen();

});

function renderCitizen() {
  const q=queue.find(x=>x.id===lastEntryId); if(!q)return;
  $('.result-empty').hidden=true;
  renderEstimate(q.result);
  if(q.result.status!=='illustrative_only')return;
  const payment=$('#estimate-result .mock-pay');
  if(q.mockReceipt) { payment.textContent=`إيصال محاكاة ${q.mockReceipt.id} · لم يتحرك أي مبلغ`; return; }
  if(q.state!=='reviewed_demo') { payment.textContent='الدفع المحاكى يتاح بعد مراجعة الحالة'; return; }
  payment.textContent='إنشاء إيصال محاكاة · بدون دفع';
  payment.disabled=false; payment.removeAttribute('aria-disabled');
  payment.addEventListener('click',()=>{ const i=queue.findIndex(x=>x.id===lastEntryId); const r=mockPay(queue[i]); if(r.ok){queue[i]=r.entry; renderCitizen(); renderQueue();} });
}

$('#image').addEventListener('change', e => {
  const f=e.target.files?.[0], preview=$('#image-preview');
  if(imageUrl) { URL.revokeObjectURL(imageUrl); imageUrl=undefined; }
  preview.replaceChildren(); preview.hidden=!f;
  if (!f) return;
  const note=document.createElement('small');
  if (!['image/png','image/jpeg','image/webp'].includes(f.type)||f.size>5*1024*1024) { e.target.value=''; note.textContent='اختر JPG أو PNG أو WebP بحد أقصى 5 MB.'; preview.append(note); return; }
  const img=document.createElement('img'); img.alt='معاينة محلية فقط'; imageUrl=URL.createObjectURL(f); img.src=imageUrl; preview.append(img);
  note.textContent=`${f.name} — معاينة محلية، لا تُرفع ولا تُحلّل.`; preview.append(note);
});

function renderQueue() {
  $('#queue-count').textContent=`${queue.length} حالة`;
  $('#queue-list').innerHTML=queue.map(q=>`<div class="queue-item ${q.id===selectedId?'selected':''}" data-id="${q.id}" tabindex="0" role="button"><b>${escapeHtml(q.item)}</b><small>${q.id} · ${q.state==='pending'?'بانتظار المراجعة':q.state==='reviewed_demo'?'راجعها العرض': 'معلّمة للمراجعة'}</small></div>`).join('');
  document.querySelectorAll('.queue-item').forEach(el=>{el.addEventListener('click',()=>selectEntry(el.dataset.id));el.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();selectEntry(el.dataset.id)}})});
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function selectEntry(id) {
  selectedId=id; renderQueue(); const q=queue.find(x=>x.id===id), box=$('#review-detail');
  if(!q)return;
  const result=q.result.status==='illustrative_only'?`إجمالي الرسوم الافتراضي: ${fmt(q.result.amountsEGP.charges)} ج.م`:'لا يوجد تقدير؛ التصنيف ناقص ويحتاج مراجعة.';
  box.innerHTML=`<span class="result-icon">☷</span><span class="eyebrow">${q.id} · بيانات اصطناعية</span><h3>${escapeHtml(q.item)}</h3><p>${result}</p>${q.result.reference?`<small>رابط مدخل دون تحقق: ${escapeHtml(q.result.reference)}</small>`: ''}<p>الحالة الحالية: ${q.state}. لا توجد صلة بموظف أو ملف حقيقي.</p><label>ملاحظة عند الإحالة <input id="flag-note" placeholder="سبب الإحالة، عند الاختيار"></label><div class="detail-actions"><button class="primary" id="review-approve" ${q.state!=='pending'?'disabled':''}>تسجيل مراجعة للعرض</button><button class="secondary flag" id="review-flag" ${q.state!=='pending'?'disabled':''}>إحالة للمراجعة</button></div><small>الإجراء محلي داخل الصفحة، ويُمحى بإعادة تحميلها.</small><ol class="audit-log">${q.history.map(h=>`<li>${escapeHtml(h.state)}: ${escapeHtml(h.note||'—')}</li>`).join('')}</ol>`;
  $('#review-approve').addEventListener('click',()=>applyAction('approve'));
  $('#review-flag').addEventListener('click',()=>applyAction('flag'));
}
function applyAction(action){const i=queue.findIndex(x=>x.id===selectedId);if(i<0)return;const n=$('#flag-note')?.value||'';const r=transition(queue[i],action,n);if(!r.ok){alert('اكتب سبب الإحالة أولًا.');return}queue[i]=r.entry;selectEntry(selectedId);renderCitizen()}
renderQueue(); selectEntry('D-1001');

function refreshKpis(){const a=aggregate(DEMO_ROWS);$('#import-total').textContent=`${fmt(a.importValueEGP)} ج.م`;$('#export-total').textContent=`${fmt(a.exportValueEGP)} ج.م` ;$('#record-count').textContent=a.importCount+a.exportCount;}
refreshKpis();
$('#scenario-run').addEventListener('click',()=>{try{const r=scenario(DEMO_ROWS,$('#scenario-pct').value);$('#scenario-result').textContent=`القيمة بعد التغيير الحسابي: ${fmt(r.importValueAfterEGP)} ج.م (قبل: ${fmt(r.importValueEGP)}). ${r.note}`}catch{ $('#scenario-result').textContent='أدخل نسبة بين -100% و100%.';}});
function reportText(){const s=scenario(DEMO_ROWS,$('#scenario-pct').value||0);return `بوصلة الجمارك — تقرير سيناريو تجريبي\n\nالحالة: بيانات اصطناعية فقط، ليست بيانات مصر أو توقعًا.\nقيمة الاستيراد الافتراضية: ${s.importValueEGP} EGP\nقيمة التصدير الافتراضية: ${s.exportValueEGP} EGP\nالتغير المفترض: ${s.changePct}%\nقيمة الاستيراد بعد العملية الحسابية: ${s.importValueAfterEGP} EGP\n\nالافتراضات: تعديل حسابي على عينة اصطناعية؛ لا استدلال سببي أو قانوني.\nملاحظات المراجع: ${$('#report-notes').value||'لا توجد'}\n\nمصدر تعريفة للتحقق: https://www.customs.gov.eg/Services/Tarif\nنافذة: https://nafeza.gov.eg/ar/tariff\nلا تتضمن العينة بيانات منشورة من هذه المواقع.\n\nCUSTOMS COMPASS — ENGLISH SUMMARY\nSynthetic baseline imports: ${s.importValueEGP} EGP\nSynthetic baseline exports: ${s.exportValueEGP} EGP\nAssumed change: ${s.changePct}%\nSynthetic imports after change: ${s.importValueAfterEGP} EGP\nLimitations: arithmetic only; not national data, a forecast or payable estimate.\nData gap: no licensed authoritative bulk tariff or shipment feed is integrated.\n`}
function download(name, content, type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([content],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
$('#export-report').addEventListener('click',()=>{try{download('customs-demo-report.txt',reportText(),'text/plain;charset=utf-8');}catch{$('#scenario-result').textContent='أدخل نسبة صحيحة قبل تصدير التقرير.';}});
$('#export-csv').addEventListener('click',()=>download('synthetic-trade-demo.csv','flow,category,value_egp\n'+DEMO_ROWS.map(r=>`${r.flow},"${r.category}",${r.valueEGP}`).join('\n')+'\n','text/csv;charset=utf-8'));
$('#reset-demo').addEventListener('click',()=>location.reload());
