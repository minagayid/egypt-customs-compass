(function(){'use strict';
var N=DentaNumbering,I=DentaI18n,S=I.S,LANGS=I.LANGS;
var root=typeof self!=='undefined'?self:this;
var st={lang:'en',sys:'fdi',q:'',perm:true,sel:[],dropped:0,role:'clinic',ind:'crown',file:null,ref:0,gen:0,pending:false,copied:false,filter:'all',search:'',labs:[]};
var copySeq=0;
// Removing a scan must not require losing the entire chart or order.
var REMOVE_SCAN={en:'Remove selected STL',ar:'شيل ملف STL المختار',es:'Quitar el STL seleccionado',fr:'Retirer le STL sélectionné',de:'Ausgewählte STL-Datei entfernen',ru:'Убрать выбранный STL',hi:'चुनी गई STL फ़ाइल हटाएँ','zh-hans':'移除所选 STL'};

// Persist only chart controls, not the lab order or its free text.
var OLD_CASE_KEY='atlas.dentaloop.case',CASE_KEY='atlas.dentaloop.chart.v2';
var PRIVACY_TEXT={"en": ["Only the tooth chart is saved. Lab order details clear on reload. Do not enter patient data.", "An older draft is still on this device. This version does not reopen it.", "Delete older draft", "Permanently delete the older draft from this device?"], "ar": ["خريطة الأسنان بس هي اللي بتتحفظ. تفاصيل الطلب بتختفي بعد إعادة التحميل. ما تدخلش بيانات مرضى.", "فيه مسودة قديمة على الجهاز. النسخة دي مش بتفتحها.", "احذف المسودة القديمة", "تحذف المسودة القديمة من الجهاز نهائيًا؟"], "fr": ["Seul le schéma dentaire est conservé. Les détails du bon disparaissent au rechargement. Ne saisissez aucune donnée de patient.", "Un ancien brouillon reste sur cet appareil. Cette version ne le rouvre pas.", "Supprimer l’ancien brouillon", "Supprimer définitivement l’ancien brouillon ?"], "es": ["Solo se guarda el odontograma. Los datos del pedido se borran al recargar. No introduzca datos de pacientes.", "Hay un borrador anterior en el dispositivo. Esta versión no lo abre.", "Borrar el borrador anterior", "¿Borrar definitivamente el borrador anterior?"], "de": ["Nur das Zahnschema wird gespeichert. Auftragsdetails werden beim Neuladen verworfen. Keine Patientendaten eingeben.", "Ein älterer Entwurf liegt noch auf dem Gerät. Diese Version öffnet ihn nicht.", "Älteren Entwurf löschen", "Älteren Entwurf endgültig löschen?"], "ru": ["Сохраняется только зубная карта. Детали заказа удаляются при перезагрузке. Не вводите данные пациентов.", "На устройстве остался старый черновик. Эта версия не открывает его.", "Удалить старый черновик", "Окончательно удалить старый черновик?"], "hi": ["सिर्फ़ दाँतों का चार्ट सहेजा जाता है। पेज दोबारा लोड होने पर लैब ऑर्डर का विवरण मिट जाता है। मरीज़ की जानकारी न डालें।", "पुराना ड्राफ़्ट इस डिवाइस पर है। यह वर्शन उसे नहीं खोलता।", "पुराना ड्राफ़्ट हटाएँ", "क्या पुराना ड्राफ़्ट हमेशा के लिए हटाएँ?"], "zh-hans": ["只保存牙位图。重新加载会清除技工单详情。请勿输入患者信息。", "此设备仍有旧草稿。当前版本不会打开它。", "删除旧草稿", "永久删除旧草稿？"]};
var LEGACY_ERROR={"en": "The older draft was not removed. Your chart or device data could not be saved safely.", "ar": "المسودة القديمة ما اتحذفتش. ما قدرناش نحفظ خريطة الأسنان أو بيانات الجهاز بأمان.", "fr": "L’ancien brouillon n’a pas été supprimé. L’enregistrement sur cet appareil a échoué.", "es": "No se borró el borrador anterior. No se pudo guardar el odontograma en este dispositivo.", "de": "Der ältere Entwurf wurde nicht gelöscht. Das Zahnschema konnte nicht sicher gespeichert werden.", "ru": "Старый черновик не удалён. Не удалось безопасно сохранить зубную карту на устройстве.", "hi": "पुराना ड्राफ़्ट नहीं हटाया गया। इस डिवाइस पर दाँतों का चार्ट सुरक्षित रूप से सहेजा नहीं जा सका।", "zh-hans": "旧草稿未删除。无法安全保存此设备上的牙位图。"};
function privacyText(){return PRIVACY_TEXT[st.lang]||PRIVACY_TEXT.en}
function hasOldDraft(){try{return localStorage.getItem(OLD_CASE_KEY)!==null}catch(e){return false}}
function chartSnapshot(d){
 if(!d||typeof d!=='object')return null;
 var perm=typeof d.perm==='boolean'?d.perm:true;
 var visible=perm?N.ORDER.upper.concat(N.ORDER.lower):N.ORDER.upperP.concat(N.ORDER.lowerP);
 var listed=Array.isArray(d.sel)?d.sel:[];
 return {v:2,sys:['fdi','universal','palmer'].indexOf(d.sys)>=0?d.sys:'fdi',perm:perm,
 sel:visible.filter(function(f){return listed.indexOf(f)>=0}),
 role:['clinic','lab'].indexOf(d.role)>=0?d.role:'clinic',
 ind:['crown','bridge','inlay','veneer','other'].indexOf(d.ind)>=0?d.ind:'crown'};
}
function saveCase(){
 if(st.practiceImported)return true;
 try{var raw=JSON.stringify(chartSnapshot(st)); localStorage.setItem(CASE_KEY,raw); return localStorage.getItem(CASE_KEY)===raw}catch(e){return false}
}
function restoreCase(){
 var d=null;
 try{var raw=localStorage.getItem(CASE_KEY);d=JSON.parse(raw===null?localStorage.getItem(OLD_CASE_KEY)||'null':raw)}catch(e){}
 if(!d||(d.v!==1&&d.v!==2))return false;
 var chart=chartSnapshot(d);
 st.sys=chart.sys;st.perm=chart.perm;st.sel=chart.sel;st.role=chart.role;st.ind=chart.ind;
 return Boolean(st.sel.length);
}
function pickLang(){var u=new URLSearchParams(location.search).get('lang'),m=/^\/(ar|fr|es|de|ru|hi|zh-hans)(\/|$)/.exec(location.pathname),h=document.documentElement.getAttribute('lang');
 var c=[u,m&&m[1],h].concat(navigator.languages||[]).filter(Boolean).map(function(x){x=String(x).toLowerCase();return x==='zh'||x.indexOf('zh-')===0?'zh-hans':x.split('-')[0]});
 for(var i=0;i<c.length;i++)if(LANGS.indexOf(c[i])>=0)return c[i];return 'en'}
function T(k,v){var s=(S[st.lang]||S.en)[k];if(s==null)s=S.en[k];if(v)for(var x in v)s=s.replace('{'+x+'}',v[x]);return s}
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function kindL(t){return T(t.kind)}
// Zero-area triangles are reported in the plural form the language uses: one
// triangle, two in Arabic, a few in Russian, and the plain count everywhere else.
function degenText(n){
 var cat='other';
 try{cat=new Intl.PluralRules(st.lang).select(n)}catch(e){}
 var d=S[st.lang]||S.en,s=d['stl_degen_'+cat]||d.stl_degen_other||S.en.stl_degen_other;
 return String(s).replace('{n}',n);
}
function teethText(){return st.sel.map(function(f){var t=N.fromFdi(f);return f+' / '+(t.universal!=null?t.universal:t.letter)+' / '+t.palmer}).join('\n')}
function warns(){var w=[],ts=st.sel.map(N.fromFdi);
 // A file with zero-area triangles is a warning on the case, not a silent pass.
 if(st.file&&st.file.ok&&st.file.degenerate>0)w.push(degenText(st.file.degenerate));
 if(!ts.length)return w;
 if(ts.some(function(t){return t.primary})&&ts.some(function(t){return !t.primary}))w.push(T('w_mix'));
 // The bridge errors are shown once, as errors, by blockReason(): repeating them
 // here would put the same sentence on the page twice.
 return w}
// Copy is blocked when the case could not be acted on: nothing selected, or a bridge
// that is not a bridge. A bridge needs at least three teeth in one arch, so those two
// are errors and not advisories. The mixed primary/permanent message stays an advisory
// because a dentition change is legitimate in some cases.
function errors(){var e=[],ts=st.sel.map(N.fromFdi);
 if(!st.sel.length){e.push(T('w_empty'));return e}
 if(st.ind==='bridge'){if(ts.length<3)e.push(T('w_bridge_n'));
  if(ts.some(function(t){return t.arch!==ts[0].arch}))e.push(T('w_bridge_a'))}
 return e}
function canCopy(){return !st.pending&&errors().length===0}
// The line under the button says what is actually blocking, not a generic sentence
// about selecting a tooth while two are selected.
function blockReason(){var e=errors();if(!e.length)return '';return st.sel.length?e[0]:T('copy_blocked')}
function nextRef(){st.ref=(st.ref||0)+1;return 'STL-'+st.ref}
// The chart is wider than a phone. It scrolls, and a faded edge says so: without
// it the row looks finished at the last tooth that happens to fit, and the teeth
// off screen are exactly the ones a case often needs. The fade is switched off at
// the end of the row, so it never dims the last tooth once you have scrolled to it.
// The chart is wider than a phone. At wide widths it is one row with a fade at the
// end; at narrow widths it becomes the quadrant layout a paper chart uses: each
// quadrant on its own lines, patient right above patient left, with the midline
// drawn between them and each half labelled. The captions and the midline are in
// the markup at every width and only shown in the grid, so the reading order and
// the tab order are the same in both layouts.
function chart(ids,cls){var h='<div class="d-arch-wrap"><div class="d-arch '+cls+'">';ids.forEach(function(f,i){
 if(i===0)h+='<span class="d-quad q1">'+esc(T('right'))+'</span>';
 if(i===ids.length/2)h+='<span class="d-mid"></span><span class="d-quad q2">'+esc(T('left'))+'</span>';
 var on=st.sel.indexOf(f)>=0;h+='<button type="button" class="d-t" data-f="'+f+'" aria-pressed="'+on+'" aria-label="'+f+'">'+f+'</button>'});
 return h+'</div><span class="d-arch-fade" aria-hidden="true"></span></div>'}
function archMore(){
 var ws=document.querySelectorAll('.d-arch-wrap');
 for(var i=0;i<ws.length;i++){(function(w){
  var s=w.querySelector('.d-arch');if(!s)return;
  var hidden=s.scrollWidth-s.clientWidth;
  var atEnd=Math.abs(s.scrollLeft)>=hidden-2;
  if(hidden>2&&!atEnd)w.classList.add('more');else w.classList.remove('more');
 })(ws[i])}
}
function conv(){var t=st.q?N.parse(st.sys,st.q):null,h='';
 if(st.q&&!t)h='<p class="d-w">'+T('invalid')+'</p>';
 else if(t)h='<div class="d-res"><div><b>'+T('fdi')+'</b><span>'+t.fdi+'</span></div><div><b>'+T('universal')+'</b><span>'+(t.universal!=null?t.universal:t.letter)+'</span></div><div><b>'+T('palmer')+'</b><span dir="ltr">'+t.palmer+'</span></div><div><b>'+T('type')+'</b><span>'+kindL(t)+'</span></div><div><b>'+T('arch')+'</b><span>'+T(t.arch)+(st.lang==='ar'?'، ':', ')+T(t.primary?'primary':'permanent')+'</span></div>'+libRow(t)+'</div>';
 return h}
/* The anatomy library record for the tooth in the converter: its library id, the
   published crown and root lengths and the canal count, read from
   /assets/anatomy/library/teeth.json. The library is the same one the anatomy page
   browses, so a number typed here and a structure opened there are the same record.
   Nothing is computed: a tooth the library does not cover (every primary tooth)
   says so rather than borrowing a permanent tooth's figures. */
var LIB=null,LIBQ=null;
function libLoad(){
 if(LIBQ)return LIBQ;
 if(typeof fetch!=='function')return null;
 LIBQ=fetch('/assets/anatomy/library/teeth.json',{credentials:'same-origin'})
  .then(function(r){return r.ok?r.json():null})
  .then(function(d){LIB={};(d&&d.teeth||[]).forEach(function(x){LIB[String(x.fdi)]=x});return LIB})
  .catch(function(){return null});
 return LIBQ;
}
function libRow(t){
 if(!t)return '';
 var r=LIB&&LIB[String(t.fdi)];
 if(!r)return '<div><b>'+T('lib')+'</b><span>'+T('lib_none')+'</span></div>';
 var d=r.dimensions_mm||{},bits=[];
 if(d.crown_length!=null)bits.push(T('lib_crown')+' '+d.crown_length+' '+T('lib_mm'));
 if(d.root_length!=null)bits.push(T('lib_root')+' '+d.root_length+' '+T('lib_mm'));
 var c=r.canals&&r.canals.typical;
 if(c!=null)bits.push(T('lib_canals')+' '+c);
 return '<div><b>'+T('lib')+'</b><span dir="ltr" title="'+esc(T('lib_means'))+'">'+esc(r.id)+' · '+esc(bits.join(' · '))+'</span></div>';
}
function labsView(){if(st.labsDown)return '';var q=st.search.trim().toLowerCase(),L=st.labs.filter(function(l){return(st.filter==='all'||l.stl)&&(!q||l.name.toLowerCase().indexOf(q)>=0)});
 var h='<p class="d-meta">'+T('count',{n:L.length,t:st.labs.length})+'</p>';
 L.forEach(function(l){h+='<article class="d-lab"><h3 dir="auto">'+esc(l.name)+'</h3><p><span class="d-chip">'+T('optin')+'</span><span class="d-chip">'+T('routing')+'</span>'+(l.stl?'<span class="d-chip g">STL</span>':'')+'</p><p class="d-meta">'+T('city')+': '+esc(l.city||T('unk'))+' · '+T('formats')+': '+esc(l.formats||T('unk'))+' · '+T('checked')+': '+esc(l.checked)+'</p><p class="d-meta" dir="auto">'+T('claim')+': '+esc(l.claim)+'</p><p class="d-meta"><a href="'+esc(l.url)+'" rel="noopener noreferrer nofollow" target="_blank">'+T('src')+'</a></p></article>'});return h}
function sumHtml(){var rows=summary().split('\n'),nt=st.sel.length,o=[];rows.forEach(function(r,i){var teeth=nt&&i>=3&&i<3+nt;o.push(teeth?'<bdi dir="ltr">'+esc(r)+'</bdi>':esc(r))});return o.join('\n')}
function summary(){var t=[T('s_role')+': '+T(st.role),T('s_ind')+': '+T(st.ind),T('s_teeth')+':',st.sel.length?teethText():T('none')],f=st.file,w=warns();
 if(f)t.push(T('s_ref')+': '+f.ref+(f.ok?' · '+f.info:' · '+fileWhyText(f)));
 if(w.length){t.push('');t.push(T('checks')+':');w.forEach(function(x){t.push('- '+x)})}
 return t.join('\n')}

/* ---- Lab order ------------------------------------------------------------
 * The order lives beside the case: the teeth come from the chart above, the
 * reference is generated here, and nothing about the patient is stored. The
 * model and its rules are in lab-order.js; the strings are in lab-order-i18n.js.
 * Two things are deliberately not written here: a legal-status sentence and a
 * retention period. The first has no text behind its key, the second is the
 * 120-day deletion that already exists.
 */
function LO(){return root.DentaLabOrder}
function LI(){return root.DentaLabOrderI18n}
function lt(k,v){var i=LI();return i?i.text(st.lang,k,v):(k)}
function LP(){return root.DentaLabOrderParse}
function loOn(){return typeof root.DentaLabOrder!=='undefined'&&typeof root.DentaLabOrderI18n!=='undefined'}
function lpOn(){return loOn()&&typeof root.DentaLabOrderParse!=='undefined'}
function loEnsure(){if(!st.order){st.order=LO().makeOrder();st.orderBase=JSON.parse(JSON.stringify(st.order));st.orderLog=[]}}
// The case teeth are the order's teeth: adding or removing a tooth in the chart
// adds or removes a unit here, and keeps the role a unit already had.
function syncOrder(){
 if(!loOn())return;loEnsure();var o=st.order;
 o.case_teeth=st.sel.slice();
 o.case_indication=(st.ind==='crown'||st.ind==='bridge'||st.ind==='inlay'||st.ind==='veneer')?st.ind:'';
 var allowed=LO().ROLES[o.indication]||['unit'],kept=[];
 st.sel.forEach(function(f){
  var had=null;for(var i=0;i<o.units.length;i++)if(o.units[i].fdi===f)had=o.units[i];
  if(had){if(allowed.indexOf(had.role)<0)had.role=allowed[0];kept.push(had)}
  else kept.push({fdi:f,role:allowed[0]});
 });
 o.units=kept;
 // The page's indication drives the order's when it maps onto one; onlay,
 // implant and removable are chosen here because the chart above has no such case.
 var map={crown:'crown',bridge:'bridge',inlay:'inlay',veneer:'veneer'};
 if(map[st.ind]&&o.indication!==map[st.ind]&&(o.indication==='crown'||o.indication===map[st.ind]||st.ind==='bridge'||o.indication==='')){
  if(st.ind==='bridge'||o.indication===map[st.ind]||o.indication==='crown'){o.indication=map[st.ind]}
 }
}
// Each select's option labels carry their own key prefix (mat_, sub_, del_ ...),
// so the prefix is passed in rather than assumed: passing the bare value looked
// right in the markup and produced a select with blank options.
function loSel(id,keys,val,label,prefix){return '<label>'+esc(lt(label))+'<select id="'+id+'">'+keys.map(function(k){return'<option value="'+k+'"'+(k===val?' selected':'')+'>'+esc(lt((prefix||'')+k))+'</option>'}).join('')+'</select></label>'}
// dir="auto" so a Latin address or a system name typed on the Arabic page reads
// left to right inside the right-to-left form instead of being reordered.
function loDateReadback(value){return LO().isDate(value)?value:'—'}
function loBindArabicDate(el){
 if(st.lang!=='ar'||!el||el.type!=='date')return;
 var readback=document.getElementById(el.id+'_iso');
 if(!readback)return;
 function sync(){readback.textContent=loDateReadback(el.value)}
 el.addEventListener('input',sync);el.addEventListener('change',sync);sync();
}
function loInput(id,val,label,type){
 if(type==='date'&&st.lang==='ar'){
  return '<label><span id="'+id+'_label">'+esc(lt(label))+'</span><input id="'+id+'" type="date" dir="ltr" aria-labelledby="'+id+'_label" aria-describedby="'+id+'_date_hint" value="'+esc(val||'')+'"><small class="d-date-hint" id="'+id+'_date_hint">اختر التاريخ من التقويم. التاريخ المحدد (سنة، شهر، يوم): <bdi dir="ltr" id="'+id+'_iso">'+esc(loDateReadback(val))+'</bdi></small></label>';
 }
 return '<label>'+esc(lt(label))+'<input id="'+id+'" type="'+(type||'text')+'" dir="auto" value="'+esc(val||'')+'"'+(type==='date'?'':' autocomplete="off"')+'></label>'
}
function loText(id,val,label){return '<label>'+esc(lt(label))+'<textarea id="'+id+'" rows="2" dir="auto">'+esc(val||'')+'</textarea></label>'}
function loFindings(){
 var f=LO().validate(st.order);
 // A scan that has been read and parsed is enclosed, whether or not the enclosed box
 // was ticked. The page must never tell a clinic its scan is missing while the record
 // underneath says the scan was sent with the case.
 if(st.file&&st.file.ok)f=f.filter(function(x){return x.code!=='no_scan_enclosed'});
 return f}
// A lab order that names nobody is not an order. These four are what makes the
// document answerable to a person, so record and print stay shut until they are
// filled, and the line under the buttons says which ones are missing by name.
function loMissing(o){
 var need=[],f=[['dentist','lo_dentist'],['practice','lo_practice'],['contact','lo_contact'],['lab','lo_lab']];
 for(var i=0;i<f.length;i++){
  var v=o[f[i][0]];
  // A lab is chosen if the chooser holds one, even when its name is not also sitting in the
  // text field: the two are the same fact, and asking for the field as well is how a case
  // that names a lab gets told it has none.
  var chosen=f[i][0]==='lab'&&o.lab_slug&&o.lab_slug!=='__other';
  if(!chosen&&(!v||!String(v).trim()))need.push(lt(f[i][1]));
 }
 return need;
}
function loJoin(list){return list.join(st.lang==='ar'?'، ':st.lang==='zh-hans'?'、':', ')}
// Everything validation refuses blocks Record and Print, not only the four names.
// A gate that lets an invalid bridge, a shade from the wrong system, a past date or
// a missing attestation through is a suggestion, and this is the last moment before
// a lab reads the order.
function loBlockers(){
 if(st.practiceImported)return {names:[],fix:[pt(12)]};
 var miss=loMissing(st.order);
 if(miss.length)return {names:miss,fix:[]};
 var errs=LO().errors(loFindings()),fix=[];
 for(var i=0;i<errs.length;i++)fix.push(lt('m_'+errs[i].code,loVars(errs[i].params))||errs[i].code);
 return {names:[],fix:fix};
}
function loVars(params){var v={};Object.keys(params||{}).forEach(function(k){
 var x=params[k];
 // values that name something on the page are shown in the reader's language
 if(k==='field'&&params.group)v[k]=lt('cond_'+x);
 else if((k==='a'||k==='b'||k==='indication')&&LO().INDICATIONS.indexOf(x)>=0)v[k]=lt('ind_'+x);
 else if(k==='material'&&LO().MATERIALS.indexOf(x)>=0)v[k]=lt('mat_'+x);
 else v[k]=x});return v}
function loIsClean(){return LO().errors(loFindings()).length===0 && st.order.attested}
function loFindHtml(){
 var f=loFindings();if(!f.length)return '<p class="d-ok">'+esc(lt('lo_ok'))+'</p>';
 // Checks block Record and Print; advisories do not, and a reader has to be able to
 // tell which is which without guessing from the colour. A case can go without a
 // scan because the impression may travel by courier, so that line is an advisory.
 function line(x){
  // one place builds the values, so a message cannot show "crown" in Arabic here
  // and the translated word in the line under the buttons
  var msg=lt('m_'+x.code,loVars(x.params))||x.code;
  return '<p class="'+(x.level==='error'?'d-w':'d-warn')+'">'+esc(msg)+'</p>';
 }
 var errs=f.filter(function(x){return x.level==='error'}),warns=f.filter(function(x){return x.level!=='error'}),h='';
 if(errs.length)h+='<p class="d-grp">'+esc(lt('lo_checks'))+'</p>'+errs.map(line).join('');
 if(warns.length)h+='<p class="d-grp">'+esc(lt('lo_advisories'))+'</p>'+warns.map(line).join('');
 return h;
}
function loUnitsHtml(){
 var o=st.order,allowed=LO().ROLES[o.indication]||['unit'];
 if(!o.units.length)return '<p class="d-meta">'+esc(lt('lo_none'))+'</p>';
 return o.units.map(function(u,i){
  return '<div class="d-row"><span class="d-chip">'+u.fdi+'</span><label>'+esc(lt('lo_unit_role'))+
   '<select class="lo-role" data-i="'+i+'">'+allowed.map(function(r){return'<option value="'+r+'"'+(r===u.role?' selected':'')+'>'+esc(lt('role_'+r))+'</option>'}).join('')+'</select></label></div>';
 }).join('');
}
function loCondHtml(){
 var o=st.order,groups=LO().conditionalGroups(o),seen={},h='';
 groups.forEach(function(g){(LO().GROUP_FIELDS[g]||[]).forEach(function(k){
  if(seen[k])return;seen[k]=1;
  h+=loInput('lo_c_'+k,o.conditional[k],'cond_'+k);
 })});
 return h||'<p class="d-meta">'+esc(lt('lo_none'))+'</p>';
}
function loEnclHtml(){
 return LO().ENCLOSURES.map(function(k){
  var on=st.order.enclosures.indexOf(k)>=0;
  return '<label class="d-check"><input type="checkbox" class="lo-encl" value="'+k+'"'+(on?' checked':'')+'> '+esc(lt('encl_'+k))+'</label>';
 }).join('');
}
function loVersHtml(){
 var v=st.order.versions||[];if(!v.length)return '<p class="d-meta">'+esc(lt('lo_no_versions'))+'</p>';
 return v.map(function(x){
  var fields=x.changes.map(function(c){return c.field}).join(', ');
  return '<p class="d-meta">'+x.n+' · '+esc(x.at)+' · '+esc(lt('lo_by'))+' '+esc(x.by||'')+' · '+esc(fields||lt('lo_none'))+'</p>';
 }).join('');
}
// The paper that leaves the building. It is built from the order rather than printed
// from the form: a form prints its boxes, its chevrons, its placeholders and the
// page's own refusals, and a lab reading that sees a broken web page instead of an
// order. Only values print, the status line always prints because a browser's own
// print can bypass the button, and an empty field is left out rather than shown as
// mm/dd/yyyy.
function pDate(iso){
 if(!iso)return '';
 var d=new Date(iso+'T12:00:00');
 if(isNaN(d))return '';
 try{return new Intl.DateTimeFormat(st.lang,{day:'numeric',month:'short',year:'numeric'}).format(d)}catch(e){return iso}
}
function printDocHtml(){
 var o=st.order,t=LI(),rows=[];
 function row(label,val){if(val!==''&&val!=null&&String(val).trim()!=='')rows.push([label,String(val)])}
 row(t.text(st.lang,'lo_dentist'),o.dentist);
 row(t.text(st.lang,'lo_practice'),o.practice);
 row(t.text(st.lang,'lo_contact'),o.contact);
 row(t.text(st.lang,'lo_lab'),o.lab);
 row(t.text(st.lang,'lo_sent'),pDate(o.sent));
 row(t.text(st.lang,'lo_due'),pDate(o.due));
 row(t.text(st.lang,'lo_appointment'),o.appointment);
 row(t.text(st.lang,'lo_urgency'),t.text(st.lang,'urgency_'+o.urgency));
 row(t.text(st.lang,'lo_indication'),t.text(st.lang,'ind_'+o.indication));
 row(t.text(st.lang,'lo_stage'),t.text(st.lang,'stage_'+o.stage));
 row(t.text(st.lang,'lo_material'),t.text(st.lang,'mat_'+o.material));
 row(t.text(st.lang,'lo_substitution'),t.text(st.lang,'sub_'+o.substitution));
 row(t.text(st.lang,'lo_shade_system'),t.text(st.lang,'shade_'+o.shade_system)+(o.shade?' · '+o.shade:''));
 (LO().conditionalGroups(o)).forEach(function(g){(LO().GROUP_FIELDS[g]||[]).forEach(function(k){
  row(t.text(st.lang,'cond_'+k),o.conditional[k]);
 })});
 if(o.enclosures.length)row(t.text(st.lang,'lo_enclosures'),o.enclosures.map(function(k){return t.text(st.lang,'encl_'+k)}).join(', '));
 row(t.text(st.lang,'lo_delivery'),t.text(st.lang,'del_'+o.delivery)+(o.delivery!=='pickup'&&o.delivery_address?' · '+o.delivery_address:''));
 row(t.text(st.lang,'lo_allergies'),o.allergies);
 row(t.text(st.lang,'lo_notes'),o.notes);
 // a Latin comma between Arabic words is the kind of detail a reader notices
 var units=o.units.map(function(u){return u.fdi+' · '+t.text(st.lang,'role_'+u.role)}).join(st.lang==='ar'?'، ':st.lang==='zh-hans'?'、':', ');
 var printed='';
 try{printed=new Intl.DateTimeFormat(st.lang,{day:'numeric',month:'short',year:'numeric'}).format(new Date())}catch(e){printed=''}
 var h='<div class="p-head"><b>DentaLoop</b><span class="p-sep"> · </span><span>'+esc(t.text(st.lang,'lab_order'))+'</span></div>';
 h+='<p class="p-meta"><span class="p-ref">'+esc(o.id)+'</span>'+(printed?'<span class="p-date">'+esc(printed)+'</span>':'')+'</p>';
 h+='<p class="p-status'+(loIsClean()?'':' p-draft')+'">'+esc(loIsClean()?t.text(st.lang,'lo_confirmed'):t.text(st.lang,'lo_draft'))+'</p>';
 h+='<table class="p-tab">';
 rows.forEach(function(r){h+='<tr><th>'+esc(r[0])+'</th><td>'+esc(r[1])+'</td></tr>'});
 if(units)h+='<tr><th>'+esc(t.text(st.lang,'lo_units'))+'</th><td>'+esc(units)+'</td></tr>';
 h+='</table>';
 return h;
}
function printDocFill(){var d=document.getElementById('printdoc');if(d)d.innerHTML=printDocHtml()}
function loSummaryText(){
 var o=st.order,t=LI(),L=[],w=LO().warnings(loFindings());
 // A summary that looks the same whether or not the order is confirmed is how an
 // unconfirmed order gets printed and sent. The first line says which it is.
 L.push(loIsClean()?t.text(st.lang,'lo_confirmed'):t.text(st.lang,'lo_draft'));
 function l(k,v){L.push(t.text(st.lang,k)+': '+v)}
 // Once the case is filed, the reference the lab can look up is the server's. The local
 // id is a draft id: it is generated in this tab and the store has never seen it, so a card
 // that keeps printing it sends people to a reference nobody can find.
 l('lo_case',o.reference||o.id);
 l('lo_dentist',o.dentist);l('lo_practice',o.practice);l('lo_contact',o.contact);
 l('lo_lab',o.lab);
 l('lo_sent',o.sent);l('lo_due',o.due);
 if(o.appointment)l('lo_appointment',o.appointment);
 l('lo_urgency',t.text(st.lang,'urgency_'+o.urgency));
 l('lo_indication',t.text(st.lang,'ind_'+o.indication));
 l('lo_stage',t.text(st.lang,'stage_'+o.stage));
 L.push(t.text(st.lang,'lo_units')+':');
 o.units.forEach(function(u){L.push('  '+u.fdi+' · '+t.text(st.lang,'role_'+u.role))});
 l('lo_material',t.text(st.lang,'mat_'+o.material));
 l('lo_substitution',t.text(st.lang,'sub_'+o.substitution));
 l('lo_shade_system',t.text(st.lang,'shade_'+o.shade_system)+(o.shade?' · '+o.shade:''));
 (LO().conditionalGroups(o)).forEach(function(g){(LO().GROUP_FIELDS[g]||[]).forEach(function(k){
  if(o.conditional[k])l('cond_'+k,o.conditional[k]);
 })});
 if(o.enclosures.length)l('lo_enclosures',o.enclosures.map(function(k){return t.text(st.lang,'encl_'+k)}).join(', '));
 // For pickup there is no address to print: carrying one over from a courier order
 // leaks where the clinic is into a document that does not need it.
 l('lo_delivery',t.text(st.lang,'del_'+o.delivery)+(o.delivery!=='pickup'&&o.delivery_address?' · '+o.delivery_address:''));
 if(o.allergies)l('lo_allergies',o.allergies);
 if(o.notes)l('lo_notes',o.notes);
 if(w.length){L.push('');L.push(t.text(st.lang,'lo_findings')+':');w.forEach(function(x){L.push('- '+(t.text(st.lang,'m_'+x.code,x.params)||x.code))})}
 return L.join('\n');
}
// One sentence, then the fields it can fill. The reader is deterministic and runs in
// this browser: no model call, nothing uploaded, so the ordinary sentence works on a
// page that has spent its model allowance and on a phone that is offline.
// It fills only what the sentence says and never touches a field the person set.
function loHand(k){st.orderHand=st.orderHand||{};st.orderHand[k]=1}
function loSentenceHtml(){
 if(!lpOn())return '';
 var out='';
 if(st.sentenceFilled&&st.sentenceFilled.length)out+='<p class="d-ok" id="lo-sentence-read">'+esc(lt('lo_sentence_read',{what:st.sentenceFilled.join(' · ')}))+'</p>';
 if(st.sentenceMissing&&st.sentenceMissing.length)out+='<p class="d-meta" id="lo-sentence-missing">'+esc(lt('lo_sentence_missing',{fields:st.sentenceMissing.join(', ')}))+'</p>';
 if(st.sentenceLeft&&st.sentenceLeft.length)out+='<p class="d-meta" id="lo-sentence-left">'+esc(lt('lo_sentence_left',{fields:st.sentenceLeft.join(', ')}))+'</p>';
 if(st.sentenceWarn&&st.sentenceWarn.length)out+='<p class="d-warn" id="lo-sentence-warn">'+esc(st.sentenceWarn.join(' '))+'</p>';
 if(st.sentenceChart)out+='<p class="d-warn" id="lo-sentence-chart">'+esc(lt('lo_sentence_chart',{chart:st.sentenceChart.split(' / ')[0],sentence:st.sentenceChart.split(' / ')[1]}))+'</p>';
 if(st.sentenceNothing)out+='<p class="d-warn" id="lo-sentence-none">'+esc(lt('lo_sentence_none'))+'</p>';
 return '<div id="lo-sentence-box"><label for="lo-sentence">'+esc(lt('lo_sentence_label'))+
  '<textarea id="lo-sentence" rows="2" dir="auto" placeholder="'+esc(lt('lo_sentence_ph'))+'">'+esc(st.sentenceText||'')+'</textarea></label>'+
  '<button type="button" class="d-btn sec" id="lo-sentence-btn">'+esc(lt('lo_sentence_btn'))+'</button>'+
  '<p class="d-meta" id="lo-sentence-help">'+esc(lt('lo_sentence_help'))+'</p>'+out+'</div>';
}
// Reads the sentence into the order. Anything it cannot read stays missing and the
// form keeps asking; anything the person already set by hand is left alone.
function loReadSentence(){
 if(!lpOn())return;
 var box=document.getElementById('lo-sentence');if(!box)return;
 var text=String(box.value||'').trim();
 st.sentenceText=text;
 st.sentenceFilled=[];st.sentenceMissing=[];st.sentenceLeft=[];st.sentenceWarn=[];st.sentenceNothing=false;st.sentenceChart='';
 if(!text){render();return}
 var read=LP().readOrder(text,{numbering:st.sys,today:LO().today()});
 var hand=st.orderHand||{};
 function take(k,v,label){
  if(v==null||v==='')return;
  if(hand[k]){st.sentenceLeft.push(label);return}
  st.order[k]=v;st.sentenceFilled.push(label);
 }
 var f=read.fields;
 // The chart is the case's teeth, so a sentence that names teeth ticks them there
 // rather than leaving the order and the chart describing different work. Teeth
 // already ticked by hand are left alone.
 if(f.units&&f.units.length){
  var teeth=f.units.map(function(u){return u.fdi}).join(', ');
  var want=f.units.map(function(u){return u.fdi});
  var same=st.sel.length===want.length&&want.every(function(t){return st.sel.indexOf(t)>=0});
  if(hand.units)st.sentenceLeft.push(teeth);
  // The chart is the case. When it already carries the teeth the sentence names,
  // they are read, not left: nothing was kept from the person that disagrees.
  else if(same)st.sentenceFilled.push(teeth);
  // When it carries different teeth, say so and name both sets. Ticking over a
  // chart the person already has is the one thing this reader must not do quietly.
  else if(st.sel.length)st.sentenceChart=st.sel.slice().sort(function(a,b){return a-b}).join(', ')+' / '+teeth;
  else{
   st.sel=want.slice();
   if(['crown','bridge','inlay','veneer'].indexOf(f.indication)>=0)st.ind=f.indication;
   st.order.units=f.units;st.sentenceFilled.push(teeth);
  }
 }
 take('indication',f.indication,f.indication?lt('ind_'+f.indication):'');
 take('material',f.material,f.material?lt('mat_'+f.material):'');
 take('shade',f.shade,f.shade?f.shade+(f.shade_system?' ('+lt('shade_'+f.shade_system)+')':''):'');
 if(f.shade&&!hand.shade_system)st.order.shade_system=f.shade_system;
 take('urgency',f.urgency,f.urgency?lt('urgency_'+f.urgency):'');
 take('due',f.due,f.due||'');
 if(f.allergies&&!hand.allergies&&!st.order.allergies)st.order.allergies=f.allergies;
 if(!hand.notes&&!st.order.notes)st.order.notes=read.sentence;
 read.missing.forEach(function(m){st.sentenceMissing.push(lt('miss_'+m))});
 read.warnings.forEach(function(w){st.sentenceWarn.push(lt('warn_'+w.code))});
 st.sentenceNothing=!st.sentenceFilled.length&&!st.sentenceLeft.length;
 render();
}

function loSection(){
 if(!loOn())return '';
 syncOrder();var o=st.order;
 // The document that leaves the building names the product as well as itself, so a
 // printed order is identifiable as a DentaLoop order.
 var h='<section id="lo-print"><h2>'+esc('DentaLoop · '+lt('lab_order'))+'</h2><div id="printdoc" aria-hidden="true"></div>';
 h+='<p class="d-meta"><b>'+esc(o.reference||o.id)+'</b> · '+esc(lt('lo_case_note'))+'</p>';
 var privacy=privacyText();
 h+='<p class="d-meta" id="lo-storage-note">'+esc(privacy[0])+'</p>';
 if(hasOldDraft())h+='<p class="d-meta">'+esc(privacy[1])+'</p><button type="button" class="d-btn sec" id="lo-clear-old">'+esc(privacy[2])+'</button><p class="d-w" id="lo-clear-old-error" role="status"></p>';
 h+=loSentenceHtml();
 h+='<div class="d-row">'+loInput('lo_dentist',o.dentist,'lo_dentist')+loInput('lo_practice',o.practice,'lo_practice')+'</div>';
 // Contact and the lab name each get a full row: a clinic's address is longer than
// half a phone screen, and a field that cuts "nadia@example.test" in half hides
// what was typed even though the value is right.
h+='<div class="d-row">'+loInput('lo_contact',o.contact,'lo_contact')+'</div>';
 var slug=o.lab_slug||'';
 if(slug==='reference-lab')o.lab=lt('lo_ref_lab');
 h+='<div class="d-row"><label>'+esc(lt('lo_pick'))+'<select id="lo_lab_pick">'+
  '<option value="">'+esc(lt('lo_none'))+'</option>'+
  '<option value="reference-lab"'+(slug==='reference-lab'?' selected':'')+'>'+esc(lt('lo_ref_lab'))+'</option>'+
  '<option value="__other"'+(slug==='__other'?' selected':'')+'>'+esc(lt('lo_other'))+'</option>'+
  '</select></label></div>';
 if(slug==='reference-lab')h+='<p class="d-meta" id="lo-ref-note">'+esc(lt('lo_ref_note'))+'</p>';
 if(slug==='__other'){
  h+='<div class="d-row">'+loInput('lo_lab',o.lab,'lo_lab')+'</div>';
  h+='<div class="d-row">'+loInput('lo_lab_email',o.lab_email||'','lo_lab_email')+loInput('lo_lab_city',o.lab_city||'','lo_lab_city')+'</div>';
  h+='<p class="d-meta" id="lo-nominate-note">'+esc(lt('lo_nominate_note'))+'</p>';
 }
 h+='<label class="d-check"><input type="checkbox" id="lo_attest"'+(o.attested?' checked':'')+'> '+esc(lt('lo_attest'))+'</label>';
 h+='<div class="d-row">'+loInput('lo_sent',o.sent,'lo_sent','date')+loInput('lo_due',o.due,'lo_due','date')+loInput('lo_appointment',o.appointment,'lo_appointment','date')+'</div>';
 h+='<div class="d-row">'+loSel('lo_urgency',LO().URGENCY,o.urgency,'lo_urgency','urgency_')+loSel('lo_indication',LO().INDICATIONS,o.indication,'lo_indication','ind_')+loSel('lo_stage',LO().STAGES,o.stage,'lo_stage','stage_')+'</div>';
 h+='<h3>'+esc(lt('lo_units'))+'</h3><p class="d-meta">'+esc(lt('lo_units_hint'))+'</p><div id="lo-units">'+loUnitsHtml()+'</div>';
 h+='<div class="d-row">'+loSel('lo_material',LO().MATERIALS,o.material,'lo_material','mat_')+loSel('lo_substitution',LO().SUBSTITUTION,o.substitution,'lo_substitution','sub_')+'</div>';
 h+='<div class="d-row">'+loSel('lo_shade_system',['vita_classical','vita_3d_master','custom','na'],o.shade_system,'lo_shade_system','shade_')+loInput('lo_shade',o.shade,'lo_shade')+'</div>';
 if(!LO().materialFits(o.material,o.indication))h+=loText('lo_override_reason',o.override_reason,'lo_override');
 h+='<h3>'+esc(lt('lo_conditional'))+'</h3><div class="d-row" id="lo-cond">'+loCondHtml()+'</div>';
 h+='<h3>'+esc(lt('lo_enclosures'))+'</h3><div class="d-row" id="lo-encl">'+loEnclHtml()+'</div>';
 h+='<div class="d-row">'+loSel('lo_delivery',LO().DELIVERY,o.delivery,'lo_delivery','del_')+loInput('lo_delivery_address',o.delivery_address,'lo_delivery_address')+'</div>';
 h+=loText('lo_allergies',o.allergies,'lo_allergies')+loText('lo_notes',o.notes,'lo_notes');
 h+='<h3>'+esc(lt('lo_findings'))+'</h3><div id="lo-find">'+loFindHtml()+'</div>';
 var blk=loBlockers(),shut=blk.names.length>0||blk.fix.length>0;
 h+='<div class="d-row"><button type="button" class="d-btn sec" id="lo-issue"'+(shut?' disabled aria-disabled="true"':'')+'>'+esc(lt('lo_issue'))+'</button><button type="button" class="d-btn sec" id="lo-printbtn"'+(shut?' disabled aria-disabled="true"':'')+'>'+esc(lt('lo_print'))+'</button></div>';
 h+='<p class="d-note">'+esc(lt('lo_scan_link'))+'</p>';
 h+='<p class="d-w" id="lo-need"'+(shut?'':' hidden')+'>'+esc(shut?(st.practiceImported?pt(12):(blk.names.length?lt('lo_missing',{fields:loJoin(blk.names)}):lt('lo_fix'))):'')+'</p>';
 h+='<p class="d-meta" id="lo-sent" role="status"></p><div id="lo-invite" class="d-note" hidden></div>';
 h+='<h3>'+esc(lt('lo_versions'))+'</h3><div id="lo-vers">'+loVersHtml()+'</div>';
 h+='<p class="d-meta">'+esc(lt('lo_legal'))+'</p>';
 h+='<p class="d-meta">'+esc(lt('lo_retention'))+'</p>';
 h+='<pre class="d-sum" id="lo-sum" dir="auto">'+esc(loSummaryText())+'</pre></section>';
 return h;
}
function loRefresh(){
 if(!loOn())return;
 // The order is edited field by field and redrawn here, not through render(), so this
 // is where its changes reach the browser.
 saveCase();
 var blk=loBlockers(),shut=blk.names.length>0||blk.fix.length>0;
 var nb=document.getElementById('lo-need');
 if(nb){nb.hidden=!shut;nb.textContent=shut?(st.practiceImported?pt(12):(blk.names.length?lt('lo_missing',{fields:loJoin(blk.names)}):lt('lo_fix'))):''}
 var ib=document.getElementById('lo-issue'),pb=document.getElementById('lo-printbtn');
 if(ib){ib.disabled=shut;ib.setAttribute('aria-disabled',String(shut))}
 if(pb){pb.disabled=shut;pb.setAttribute('aria-disabled',String(shut))}
 var f=document.getElementById('lo-find');if(f)f.innerHTML=loFindHtml();
 var s=document.getElementById('lo-sum');if(s)s.textContent=loSummaryText();
 var v=document.getElementById('lo-vers');if(v)v.innerHTML=loVersHtml();
}
function loBind(){
 if(!window.__printdocBound){window.__printdocBound=1;window.addEventListener('beforeprint',printDocFill)}
 if(!loOn())return;
 var $=function(i){return document.getElementById(i)};
 var oldButton=$('lo-clear-old');
 if(oldButton)oldButton.onclick=function(){
  if(!window.confirm(privacyText()[3]))return;
  var message=$('lo-clear-old-error');
  function blocked(){if(message)message.textContent=LEGACY_ERROR[st.lang]||LEGACY_ERROR.en}
  if(!saveCase()){blocked();return}
  try{
   localStorage.removeItem(OLD_CASE_KEY);
   if(localStorage.getItem(OLD_CASE_KEY)!==null){blocked();return}
  }catch(e){blocked();return}
  render();
 };
 function set(k){return function(){st.order[k]=this.value;loHand(k);loRefresh()}}
 ['dentist','practice','contact','lab','sent','due','appointment','shade','override_reason','delivery_address','allergies','notes'].forEach(function(k){
  var el=$('lo_'+k);if(el){el.onchange=set(k);loBindArabicDate(el)}
 });
 // These change which fields exist, so they redraw the section rather than only
 // the checks under it.
 ['urgency','stage','delivery','substitution'].forEach(function(k){var el=$('lo_'+k);if(el)el.onchange=function(){st.order[k]=this.value;if(k==='urgency')loHand('urgency');loRefresh()}});
 ['indication','material'].forEach(function(k){var el=$('lo_'+k);if(el)el.onchange=function(){st.order[k]=this.value;loHand(k);render()}});
 var sh=$('lo_shade_system');if(sh)sh.onchange=function(){st.order.shade_system=this.value;loHand('shade_system');loHand('shade');render()};
 var at=$('lo_attest');if(at)at.onchange=function(){st.order.attested=this.checked;loRefresh()};
 var roles=document.querySelectorAll('.lo-role');for(var i=0;i<roles.length;i++)roles[i].onchange=function(){st.order.units[Number(this.getAttribute('data-i'))].role=this.value;loHand('units');loRefresh()};
 var cs=document.querySelectorAll('[id^="lo_c_"]');for(var j=0;j<cs.length;j++)cs[j].onchange=function(){st.order.conditional[this.id.slice(5)]=this.value;loRefresh()};
 var es=document.querySelectorAll('.lo-encl');for(var k2=0;k2<es.length;k2++)es[k2].onchange=function(){
  var v=this.value,list=st.order.enclosures.slice(),at2=list.indexOf(v);
  if(this.checked&&at2<0)list.push(v);if(!this.checked&&at2>=0)list.splice(at2,1);
  st.order.enclosures=list;loRefresh();
 };
 var pick=$('lo_lab_pick');
 if(pick)pick.onchange=function(){
  st.order.lab_slug=this.value;
  st.order.lab=this.value==='reference-lab'?lt('lo_ref_lab'):'';
  render();
 };
 ['lo_lab_email','lo_lab_city'].forEach(function(k){var el=$(k);if(el)el.onchange=function(){st.order[k.slice(3)]=this.value;loRefresh()}});
 var issue=$('lo-issue');if(issue)issue.onclick=function(){
  if(loBlockers().names.length||loBlockers().fix.length){loRefresh();return}
  var res=LO().amend(st.order,{},st.order.dentist||'',new Date().toISOString());
  st.order=res.order;st.orderBase=JSON.parse(JSON.stringify(st.order));render();
  sendCase();
 };
 var pr=$('lo-printbtn');if(pr)pr.onclick=function(){if(loBlockers().names.length||loBlockers().fix.length){loRefresh();return}printDocFill();window.print()};
 // The sentence box is a button, not a keystroke: a redraw on every letter would
 // rebuild the form under the cursor. The text stays in the box across the redraw.
 var sb=$('lo-sentence-btn');
 if(sb)sb.onclick=function(){loReadSentence()};
 if(sb&&$('lo-sentence'))$('lo-sentence').onkeydown=function(e){if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();loReadSentence()}};
}

// Recording a version used to end at the edge of the tab: the case was written to this
// browser and nowhere else, and the lab it named never saw it. It now goes to the store
// the lab's queue reads, and the version is recorded there, by the server, at the moment
// the clinic records it.
// The scan the clinic already loaded is what the case is measured against, so it goes with
// the case: posted to the case's own upload token, stored against its reference, and
// downloaded by the lab from its queue.
function uploadScan(ref,token,file,sent){
 var el=sent||document.getElementById('lo-sent');
 function say(msg,cls){if(el){el.textContent=msg;el.className=cls}}
 function sz(b){return b<1024?b+' B':b>=1048576?(b/1048576).toFixed(1)+' MB':Math.round(b/1024)+' KB'}
 file.arrayBuffer().then(function(buf){
  return fetch('/api/dentaloop/scan?ref='+encodeURIComponent(ref),{
   method:'POST',
   headers:{'x-upload-token':token,'content-type':'application/octet-stream'},
   body:buf
  }).then(function(r){return r.json();}).then(function(b){return b||{};});
 }).then(function(b){
  if(b&&b.ok)say((el?el.textContent:'')+' '+lt('lo_scan_ok',{name:b.scan.name,size:sz(b.scan.bytes)}),'d-meta');
  else say((el?el.textContent:'')+' '+lt('lo_scan_bad',{why:(b&&b.message)||''}),'d-w');
 }).catch(function(){
  say((el?el.textContent:'')+' '+lt('lo_scan_bad',{why:'network'}),'d-w');
 });
}

function sendCase(){
 if(st.practiceImported)return;
 // One press, one case. The button is shut while the case is in flight, because a second
 // press used to record a second version of the same case.
 var issueBtn=document.getElementById('lo-issue');
 if(issueBtn&&issueBtn.disabled)return;
 if(issueBtn){issueBtn.disabled=true;issueBtn.setAttribute('aria-disabled','true')}
 var sent=document.getElementById('lo-sent'),inv=document.getElementById('lo-invite');
 if(sent){sent.textContent=lt('lo_sending');sent.className='d-meta'}
 var o=st.order, file=st.file&&st.file.ok?st.fileBlob:null;
 var lab={slug:(o.lab_slug&&o.lab_slug!=='__other')?o.lab_slug:'',name:o.lab||'',email:o.lab_email||'',city:o.lab_city||''};
 var scan=st.file&&st.file.ok?{bytes:st.file.size}:null;
 fetch('/api/dentaloop/case',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({lab:lab,order:o,scan:scan,demo:/[?&]demo=1/.test(location.search)})})
  .then(function(r){return r.json().then(function(b){return {ok:r.ok,body:b||{}}})})
  .then(function(got){
   if(st.order!==o)return;
   var b=got.body||{};
   if(!got.ok||!b.ok){
    if(sent){sent.textContent=lt('lo_sent_fail',{why:b.code==='sign_in_required'?lt('lo_signin_needed'):(b.message||b.code||'')});sent.className='d-w'}
    var again=document.getElementById('lo-issue');
    if(again){again.disabled=false;again.setAttribute('aria-disabled','false')}
    return;
   }
   st.order.reference=b.reference;saveCase();
   render();
   // The section was just redrawn, so the two places the result goes are looked up again:
   // writing into the old nodes would put the confirmation on a detached element.
   sent=document.getElementById('lo-sent');inv=document.getElementById('lo-invite');
   if(b.upload&&file)uploadScan(b.reference,b.upload.token,file,sent);
   if(sent){
    sent.textContent=lt('lo_sent_ok',{ref:b.reference,lab:b.lab.name,n:b.versions||1,at:String(b.recorded_at||'').slice(0,16).replace('T',' ')});
    sent.className='d-meta';
   }
   if(b.invite&&inv){
    var url=location.origin+'/dentaloop/lab/queue/?lab='+encodeURIComponent(b.lab.slug)+'#t='+encodeURIComponent(b.invite.token);
    inv.hidden=false;
    inv.innerHTML=esc(lt('lo_invite',{lab:b.lab.name}))+'<br><a href="'+esc(url)+'" target="_blank" rel="noopener">'+esc(lt('lo_queue'))+'</a><br><code style="word-break:break-all;font-size:12px">'+esc(url)+'</code>';
   }
  })
  .catch(function(){
   if(st.order!==o)return;
   if(sent){sent.textContent=lt('lo_sent_fail',{why:'network'});sent.className='d-w'}
   var again=document.getElementById('lo-issue');
   if(again){again.disabled=false;again.setAttribute('aria-disabled','false')}
  });
}

// Practice case exchange carries only a validated technical snapshot. The
// actual STL never leaves the device through this section.
var practiceOp=0, practiceStatus='';
var PRACTICE_COPY={
 en:['Practice case file','Export practice case','Import practice case','Technical fields only. No patient details, lab contact or STL are exported. Use practice data only.','Select at least one tooth, and finish checking any attached STL.','Practice case exported. This file is not a signature or an order.','Replace this draft and remove its current scan and order details?','The practice case replaced this draft.','Select the matching STL separately to complete the handoff.','This STL does not match the practice case or could not be checked.','The selected STL matches the file bytes in this practice case.','Could not read this practice case. Use a version 2 export. Nothing changed.','Imported practice cases cannot be sent or printed as lab orders. Clear the draft to start over.','Checking file…',"Download practice files (ZIP)"],
 ar:['ملف حالة للتجربة','صدّر حالة للتجربة','استورد حالة للتجربة','بيانات فنية بس. الملف ما بيصدّرش بيانات مرضى أو بيانات تواصل المعمل أو ملف STL. استخدم بيانات تجريبية فقط.','اختار سن واحد على الأقل وكمّل فحص أي ملف STL مرفق.','اتصدّر ملف الحالة التجريبية. ده مش توقيع ولا طلب معمل.','تستبدل المسودة وتشيل ملف المسح وتفاصيل الطلب الحالي؟','الحالة التجريبية استبدلت المسودة الحالية.','اختار ملف STL المطابق بشكل منفصل عشان تكمّل النقل.','ملف STL مش مطابق للحالة التجريبية أو تعذّر فحصه.','ملف STL مطابق للملف المحدد في الحالة التجريبية.','ملف الحالة ما اتقراش. استخدم ملف مصدّر بالإصدار 2. مفيش حاجة اتغيّرت.','الحالة التجريبية المستوردة ما تتبعتش أو تتطبع كطلب معمل. امسح المسودة للبدء من جديد.','جاري فحص الملف…',"نزّل ملفات التجربة (ZIP)"],
 de:['Übungsfall','Übungsfall exportieren','Übungsfall importieren',"Nur technische Felder. Patientendaten, Laborkontaktdaten und STL-Dateien werden nicht exportiert. Verwenden Sie nur Übungsdaten.","Wählen Sie mindestens einen Zahn aus und warten Sie, bis die Prüfung einer angehängten STL-Datei abgeschlossen ist.","Der Übungsfall wurde exportiert. Diese Datei ist weder eine Signatur noch ein Auftrag.","Diesen Entwurf ersetzen und den aktuellen Scan sowie die Auftragsdaten entfernen?","Der Übungsfall hat diesen Entwurf ersetzt.","Wählen Sie die passende STL-Datei separat aus, um die Übergabe abzuschließen.","Diese STL-Datei passt nicht zum Übungsfall oder konnte nicht geprüft werden.","Die ausgewählte STL-Datei ist bytegenau mit der Datei im Übungsfall identisch.","Der Übungsfall konnte nicht gelesen werden. Verwenden Sie einen Export der Version 2. Es wurde nichts geändert.","Importierte Übungsfälle können nicht als Laboraufträge gesendet oder gedruckt werden. Löschen Sie den Entwurf, um neu zu beginnen.","Datei wird geprüft…","Übungsdateien herunterladen (ZIP)"],
 fr:['Cas d’exercice','Exporter le cas d’exercice','Importer un cas d’exercice',"Champs techniques uniquement. Aucune donnée patient, coordonnée du laboratoire ni fichier STL ne sont exportés. Utilisez uniquement des données d’exercice.","Sélectionnez au moins une dent et attendez la fin de la vérification de tout fichier STL joint.","Cas d’exercice exporté. Ce fichier ne constitue ni une signature ni une commande.","Remplacer ce brouillon et supprimer son scan actuel ainsi que les détails de la commande ?","Le cas d’exercice a remplacé ce brouillon.","Sélectionnez séparément le fichier STL correspondant pour terminer le transfert.","Ce fichier STL ne correspond pas au cas d’exercice ou n’a pas pu être vérifié.","Le fichier STL sélectionné est identique, octet par octet, à celui associé à ce cas d’exercice.","Impossible de lire ce cas d’exercice. Utilisez un export de version 2. Rien n’a été modifié.","Un cas d’exercice importé ne peut pas être envoyé ni imprimé comme bon de laboratoire. Effacez le brouillon pour recommencer.","Vérification du fichier…","Télécharger les fichiers d’exercice (ZIP)"],
 es:['Caso de práctica','Exportar caso de práctica','Importar caso de práctica',"Solo campos técnicos. No se exportan datos de pacientes, información de contacto del laboratorio ni archivos STL. Usa solo datos de práctica.","Selecciona al menos un diente y espera a que termine la comprobación de cualquier archivo STL adjunto.","Caso de práctica exportado. Este archivo no es una firma ni un pedido.","¿Reemplazar este borrador y quitar el escaneo actual y los datos del pedido?","El caso de práctica ha reemplazado este borrador.","Selecciona por separado el archivo STL correspondiente para completar la entrega.","El archivo STL no corresponde al caso de práctica o no se pudo comprobar.","El archivo STL seleccionado coincide byte por byte con el asociado a este caso de práctica.","No se pudo leer el caso de práctica. Usa un archivo exportado con la versión 2. No se ha cambiado nada.","Los casos de práctica importados no se pueden enviar ni imprimir como pedidos de laboratorio. Borra el borrador para empezar de nuevo.","Comprobando el archivo…","Descargar archivos de práctica (ZIP)"],
 ru:['Учебный случай','Экспорт учебного случая','Импорт учебного случая',"Только технические поля. Данные пациентов, контакты лаборатории и файлы STL не экспортируются. Используйте только учебные данные.","Выберите хотя бы один зуб и дождитесь окончания проверки прикреплённого файла STL, если он есть.","Учебный случай экспортирован. Этот файл не является подписью или заказом.","Заменить этот черновик и удалить текущий скан и данные заказа?","Учебный случай заменил этот черновик.","Чтобы завершить передачу, выберите соответствующий STL-файл отдельно.","Этот STL-файл не соответствует учебному случаю или его не удалось проверить.","Выбранный STL-файл побайтно совпадает с файлом, связанным с этим учебным случаем.","Не удалось прочитать учебный случай. Используйте файл экспорта версии 2. Ничего не изменилось.","Импортированные учебные случаи нельзя отправлять или печатать как заказы для лаборатории. Очистите черновик, чтобы начать заново.","Проверка файла…","Скачать учебные файлы (ZIP)"],
 hi:['अभ्यास केस','अभ्यास केस निर्यात करें','अभ्यास केस आयात करें',"सिर्फ़ तकनीकी जानकारी निर्यात होती है। मरीज़ की जानकारी, लैब का संपर्क या STL फ़ाइल निर्यात नहीं होती। केवल अभ्यास का डेटा इस्तेमाल करें।","कम से कम एक दाँत चुनें और, अगर कोई STL फ़ाइल जोड़ी है, तो उसकी जाँच पूरी होने दें।","अभ्यास केस निर्यात हो गया। यह फ़ाइल न तो हस्ताक्षर है, न ही कोई ऑर्डर।","क्या इस ड्राफ़्ट को बदलकर इसका मौजूदा स्कैन और ऑर्डर का विवरण हटाएँ?","अभ्यास केस ने इस ड्राफ़्ट की जगह ले ली।","हस्तांतरण पूरा करने के लिए अलग से मेल खाने वाली STL फ़ाइल चुनें।","यह STL फ़ाइल अभ्यास केस से मेल नहीं खाती या इसकी जाँच नहीं हो सकी।","चुनी गई STL फ़ाइल इस अभ्यास केस से जुड़ी फ़ाइल से बाइट-दर-बाइट मेल खाती है।","यह अभ्यास केस पढ़ा नहीं जा सका। संस्करण 2 से निर्यात की गई फ़ाइल इस्तेमाल करें। कोई बदलाव नहीं हुआ।","आयात किए गए अभ्यास केस को लैब ऑर्डर के रूप में भेजा या प्रिंट नहीं किया जा सकता। फिर से शुरू करने के लिए ड्राफ़्ट साफ़ करें।","फ़ाइल की जाँच हो रही है…","अभ्यास की फ़ाइलें डाउनलोड करें (ZIP)"],
 'zh-hans':['练习病例','导出练习病例','导入练习病例',"仅导出技术字段，不包含患者信息、技工所联系方式或 STL 文件。请仅使用练习数据。","请至少选择一颗牙齿，并等待已附加的 STL 文件检查完成。","练习病例已导出。此文件不是签名，也不是订单。","替换此草稿，并移除当前扫描文件和订单详情？","已用练习病例替换此草稿。","请另外选择匹配的 STL 文件，以完成交接。","此 STL 文件与练习病例不匹配，或无法检查。","所选 STL 文件与此练习病例关联的文件逐字节一致。","无法读取此练习病例。请使用第 2 版导出文件。未更改任何内容。","导入的练习病例不能作为技工单发送或打印。请清除草稿后重新开始。","正在检查文件…","下载练习文件（ZIP）"]
};
function pt(i){return (PRACTICE_COPY[st.lang]||PRACTICE_COPY.en)[i]||PRACTICE_COPY.en[i]}
function practiceSay(code){
 practiceStatus=code;
 var out=document.getElementById('dl-practice-status');if(out)out.textContent=code===''?'':pt(code);
}
function practiceSection(){
 if(!root.DentaPracticeTransfer||!loOn())return '';
 return '<section class="d-preflight" aria-labelledby="dl-practice-title"><h2 id="dl-practice-title">'+esc(pt(0))+'</h2><p class="d-meta" id="dl-practice-scope">'+esc(pt(3))+'</p>'+
 '<div class="d-row"><a class="d-btn sec" id="dl-practice-kit" href="/dentaloop/lab/practice-kit.zip" download="DentaLoop-practice-kit.zip">'+esc(pt(14))+'</a><button type="button" class="d-btn sec" id="dl-practice-export">'+esc(pt(1))+'</button>'+
 '<label class="filepick"><input type="file" id="dl-practice-input" accept=".json,application/json" aria-describedby="dl-practice-scope"><span class="filepick-btn">'+esc(pt(2))+'</span></label></div>'+
 '<p id="dl-practice-status" role="status" class="d-meta">'+(practiceStatus===''?'':esc(pt(practiceStatus)))+'</p></section>';
}
function practiceSnapshot(){
 syncOrder();
 var o=st.order;
 return [{system:st.sys,permanent:st.perm,indication:st.ind,teeth:st.sel.slice()},
 {indication:o.indication,material:o.material,units:o.units.map(function(u){return {fdi:u.fdi,role:u.role}})}];
}
async function exportPractice(){
 if(!st.sel.length||st.pending||(st.file&&!st.file.ok)||(st.practiceExpected&&!st.file))return practiceSay(4);
 var op=++practiceOp,gen=st.gen,snapshot=practiceSnapshot(),src=st.file?.sourceFile,scan=null;
 try{
  if(src)scan={bytes:src.size,sha256:await root.DentaPracticeTransfer.sha(await src.arrayBuffer())};
  var doc=await root.DentaPracticeTransfer.pack(snapshot[0],snapshot[1],scan,LO(),DentaStl.LIMIT);
  if(op!==practiceOp||gen!==st.gen||JSON.stringify(snapshot)!==JSON.stringify(practiceSnapshot()))return;
  saveFileReport(doc,'dentaloop-practice-case-v2.json');practiceSay(5);
 }catch(e){if(op===practiceOp)practiceSay(11)}
}
async function importPractice(file){
 var op=++practiceOp;
 try{
  if(!file||file.size>root.DentaPracticeTransfer.maxCaseBytes)throw new Error('case_size');
  var data=await root.DentaPracticeTransfer.unpack(await file.text(),LO(),DentaStl.LIMIT);
  if(op!==practiceOp||!window.confirm(pt(6)))return;
  // Replace the in-memory draft atomically. No field or scan may carry over.
  st.gen++;copySeq++;st.pending=false;st.file=null;st.fileBlob=null;
  st.q='';st.ask=null;st.dropped=0;st.copied=false;st.ref=0;
  st.sys=data.chart.system;st.perm=data.chart.permanent;st.sel=data.chart.teeth;st.ind=data.chart.indication;st.role='lab';
  st.order=LO().makeOrder();st.order.indication=data.design.indication;st.order.material=data.design.material;st.order.units=data.design.units;
  st.orderBase=JSON.parse(JSON.stringify(st.order));st.orderLog=[];
  st.practiceImported=true;st.practiceExpected=data.scan;
  // On reload the practice draft is not restored as an ordinary, sendable order.
  try{localStorage.setItem(CASE_KEY,JSON.stringify(chartSnapshot({})))}catch(e){}
  practiceSay(data.scan?8:7);render();
  document.getElementById('dl-practice-input')?.focus();
 }catch(e){if(op===practiceOp)practiceSay(11)}
}
async function pickPracticeStl(file){
 if(!st.practiceExpected){readStl(file);return}
 var expected=st.practiceExpected;
 removeStl();var gen=st.gen;st.pending=true;refreshFile();practiceSay(13);
 var matched=false;
 try{matched=await root.DentaPracticeTransfer.match(file,expected,DentaStl.LIMIT)}catch(e){}
 if(gen!==st.gen||expected!==st.practiceExpected)return;
 if(!matched){removeStl(true);practiceSay(9);return}
 readStl(file);
}

/* ------------------------------------------------------------ radiograph */
// A radiograph carries no scale of its own. The dentist marks something of known
// length on the film and types that length, then marks the tooth: millimetres
// come from those two marks, and the library's published crown figure for the
// selected tooth sits beside the reading. The image is read in the page and is
// never uploaded or saved, so a patient's film stays on the device.
var rx=null; // {img, points, knownMm, scale, cal, reading, bad, k}
var rxGen=0; // bumped on every pick, so a slow read from an earlier pick cannot land on a later one
var RX_MAX_W=520;
var RX=null;
try{import('/lib/dental/radiograph.mjs').then(function(m){RX=m;rxSay()}).catch(function(){})}catch(e){}

function rxText(){
 if(rx&&rx.bad)return T('rx_bad');
 if(!rx||!rx.img)return T('rx_none');
 var parts=[];
 if(rx.cal)parts.push(T('rx_cal',{px:Math.round(rx.cal.px),mm:rx.cal.mm}));
 if(rx.reading){
  parts.push(T('rx_reading',{px:Math.round(rx.reading.px),mm:rx.reading.mm.toFixed(1)}));
  var c=rxCompare();
  if(c)parts.push(c);
 }
 return parts.length?parts.join(' · '):T('rx_none');
}
// The comparison is against the library's published average for the tooth the
// chart has selected, and it is signed: the film is longer or shorter than the
// average, which is a fact about this patient, not an error in either number.
function rxCompare(){
 if(!rx||!rx.reading||!RX)return '';
 if(st.sel.length!==1)return T('rx_one_tooth');
 var rec=LIB&&LIB[String(st.sel[0])];
 var dims=rec&&rec.dimensions_mm?rec.dimensions_mm:null;
 var cmp=RX.compareToLibrary(rx.reading.mm,dims,{field:'crown_length'});
 if(!cmp||cmp.state==='no-library-figure')return T('rx_no_lib');
 if(cmp.state==='inside')return T('rx_inside',{lib:cmp.published,tol:cmp.toleranceMm});
 return T('rx_cmp',{lib:cmp.published,diff:Math.abs(cmp.diff).toFixed(1),dir:T(cmp.state==='longer'?'rx_longer':'rx_shorter')});
}
function rxSection(){
 var known=rx&&rx.knownMm!=null?String(rx.knownMm):'';
 var keepBox=!!(rx&&rx.bad&&rx.keepBox);
 return '<section class="d-preflight" aria-labelledby="rx-heading"><h2 id="rx-heading">'+esc(T('rx'))+'</h2>'
  +'<div class="d-row"><label class="filepick"><input type="file" id="rx-file" accept="image/jpeg,image/png"><span class="filepick-btn">'+esc(T('rx_pick'))+'</span></label>'
  +'<label>'+esc(T('rx_known'))+'<input type="text" id="rx-mm" inputmode="decimal" dir="ltr" value="'+esc(known)+'"></label></div>'
  +'<p class="d-meta">'+esc(T('rx_local'))+'</p><p class="d-meta">'+esc(T('rx_how'))+'</p>'
  +'<div class="rx-box" id="rx-box"'+(keepBox?'':' hidden')+'><canvas id="rx-canvas" hidden></canvas></div>'
  +'<p class="d-meta" id="rx-line" aria-live="polite">'+esc(rxText())+'</p></section>';
}
function rxSay(){var n=document.getElementById('rx-line');if(n)n.textContent=rxText()}
function rxImageSize(){
 if(!rx||!rx.img)return null;
 var w=rx.img.naturalWidth||rx.img.width,h=rx.img.naturalHeight||rx.img.height;
 if(!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0)return null;
 return {w:w,h:h};
}
function rxDraw(){
 var c=document.getElementById('rx-canvas'),size=rxImageSize();
 if(!c||!size)return;
 var iw=size.w,ih=size.h,k=Math.min(RX_MAX_W,iw)/iw;
 var cw=Math.round(iw*k),ch=Math.round(ih*k);
 if(!Number.isFinite(cw)||!Number.isFinite(ch)||cw<=0||ch<=0)return;
 rx.k=k;
 c.width=cw;c.height=ch;
 var g=c.getContext('2d');
 if(!g)return;
 g.clearRect(0,0,c.width,c.height);
 g.drawImage(rx.img,0,0,c.width,c.height);
 g.fillStyle='#d00';g.strokeStyle='#d00';g.lineWidth=2;
 // The rounded backing canvas can have slightly different x/y scales.
 var sx=c.width/iw,sy=c.height/ih,p=rx.points||[];
 for(var i=0;i<p.length;i++){g.beginPath();g.arc(p[i].x*sx,p[i].y*sy,4,0,Math.PI*2);g.fill()}
 if(p.length===2){g.beginPath();g.moveTo(p[0].x*sx,p[0].y*sy);g.lineTo(p[1].x*sx,p[1].y*sy);g.stroke()}
 c.hidden=false;
 var bx=document.getElementById('rx-box');if(bx)bx.hidden=false;
}
function rxCalibrate(){
 if(!RX||!rx||!rx.points||rx.points.length!==2)return false;
 var mm=parseFloat(String(rx.knownMm==null?'':rx.knownMm).replace(',','.'));
 var s=RX.scaleFrom(rx.points[0],rx.points[1],mm);
 if(!s)return false;
 rx.cal=s;rx.scale=s;rx.points=[];
 return true;
}
function rxMeasure(){
 if(!RX||!rx||!rx.points||rx.points.length!==2)return;
 var m=RX.measureMm(rx.points[0],rx.points[1],rx.scale);
 if(m)rx.reading=m;
}
function rxPoint(e){
 var size=rxImageSize(),c=e&&e.currentTarget;
 if(!size||!c||c.hidden||typeof c.getBoundingClientRect!=='function')return null;
 // The shipped canvas has no padding/border. CSS max-width can shrink its
 // displayed box independently of the backing canvas, including between marks.
 var rect=c.getBoundingClientRect();
 if(!rect||![rect.left,rect.top,rect.width,rect.height,e.clientX,e.clientY,c.width,c.height].every(Number.isFinite)
    ||rect.width<=0||rect.height<=0||c.width<=0||c.height<=0)return null;
 var dx=e.clientX-rect.left,dy=e.clientY-rect.top;
 if(dx<0||dy<0||dx>rect.width||dy>rect.height)return null;
 return {x:dx/rect.width*size.w,y:dy/rect.height*size.h};
}
function rxFail(known){
 var box=document.getElementById('rx-box');
 // Keep a previously revealed blank box through a later rerender.
 var keepBox=!!((rx&&rx.keepBox)||(box&&!box.hidden));
 rx={img:null,points:[],knownMm:known,bad:true,keepBox:keepBox};
 var c=document.getElementById('rx-canvas');
 if(c&&!c.hidden){var g=c.getContext('2d');if(g)g.clearRect(0,0,c.width,c.height)}
 rxSay();
}
function rxClick(e){
 var p=rxPoint(e);
 if(!p)return;
 rx.points=rx.points||[];
 if(rx.points.length>=2)rx.points=[];
 rx.points.push(p);
 if(rx.points.length===2){
  if(!rx.scale)rxCalibrate();
  else rxMeasure();
 }
 rxDraw();rxSay();
}
function rxPick(file){
 if(!file)return;
 var known=rx&&rx.knownMm!=null?rx.knownMm:null;
 var gen=++rxGen;
 var img=new Image();
 img.onload=function(){
  if(gen!==rxGen)return;
  rx={img:img,points:[],knownMm:known,scale:null,cal:null,reading:null,bad:false,k:1};
  rxDraw();rxSay();
 };
 img.onerror=function(){if(gen!==rxGen)return;rxFail(known)};
 // The page's policy allows data: images and not blob:, so the file is read as a data URL.
 // Reading it here keeps the film on the device exactly as a blob URL did: nothing is uploaded.
 var fr=new FileReader();
 fr.onload=function(){if(gen!==rxGen)return;img.src=String(fr.result)};
 fr.onerror=function(){if(gen!==rxGen)return;rxFail(known)};
 fr.readAsDataURL(file);
}
function rxBind($){
 var f=$('rx-file');if(f)f.onchange=function(){var file=this.files&&this.files[0];this.value='';rxPick(file)};
 var mm=$('rx-mm');if(mm)mm.oninput=function(){
  rx=rx||{points:[],knownMm:null};
  rx.knownMm=this.value;
  if(rx.points&&rx.points.length===2&&!rx.scale&&rxCalibrate()){rxDraw();rxSay()}
 };
 var c=$('rx-canvas');if(c)c.onclick=rxClick;
 if(rx&&rx.img)rxDraw();
}

var STUDIO_FOOTER_COPY={"en":["Research preview below","Research design preview","If the preview is unavailable, the file check and case summary above still work."],"ar":["معاينة البحث بالأسفل","معاينة التصميم البحثية","لو المعاينة غير متاحة، ففحص الملف وملخص الحالة فوق يفضلوا شغالين."],"es":["Vista previa de investigación abajo","Vista previa del diseño de investigación","Si la vista previa no está disponible, la comprobación del archivo y el resumen del caso de arriba siguen funcionando."],"de":["Forschungsvorschau unten","Vorschau des Forschungsentwurfs","Ist die Vorschau nicht verfügbar, funktionieren die Dateiprüfung und die Fallzusammenfassung oben weiterhin."],"fr":["Aperçu de recherche ci-dessous","Aperçu de conception pour la recherche","Si l’aperçu est indisponible, la vérification du fichier et le résumé du cas ci-dessus restent utilisables."],"ru":["Исследовательский предпросмотр ниже","Предпросмотр исследовательской модели","Если предпросмотр недоступен, проверка файла и сводка случая выше по-прежнему работают."],"hi":["नीचे शोध पूर्वावलोकन","शोध डिज़ाइन पूर्वावलोकन","पूर्वावलोकन उपलब्ध न हो तो ऊपर की फ़ाइल जाँच और केस सारांश फिर भी काम करते हैं।"],"zh-hans":["下方研究预览","研究设计预览","如果预览不可用，上方的文件检查和案例摘要仍可使用。"]};
var STUDIO_STATE_COPY={"en":["Loading the research preview…","The research preview could not be loaded. The file check and case summary above still work.","Try loading the preview again"],"ar":["جارٍ تحميل معاينة البحث…","تعذّر تحميل معاينة البحث. فحص الملف وملخص الحالة فوق يفضلوا شغالين.","جرّب تحميل المعاينة تاني"],"es":["Cargando la vista previa de investigación…","No se pudo cargar la vista previa de investigación. La comprobación del archivo y el resumen del caso de arriba siguen funcionando.","Volver a cargar la vista previa"],"de":["Die Forschungsvorschau wird geladen…","Die Forschungsvorschau konnte nicht geladen werden. Die Dateiprüfung und die Fallzusammenfassung oben funktionieren weiterhin.","Vorschau erneut laden"],"fr":["Chargement de l’aperçu de recherche…","L’aperçu de recherche n’a pas pu être chargé. La vérification du fichier et le résumé du cas ci-dessus restent utilisables.","Réessayer de charger l’aperçu"],"ru":["Загрузка исследовательского предпросмотра…","Не удалось загрузить исследовательский предпросмотр. Проверка файла и сводка случая выше по-прежнему работают.","Загрузить предпросмотр ещё раз"],"hi":["शोध पूर्वावलोकन लोड हो रहा है…","शोध पूर्वावलोकन लोड नहीं हो सका। ऊपर की फ़ाइल जाँच और केस सारांश फिर भी काम करते हैं।","पूर्वावलोकन फिर से लोड करें"],"zh-hans":["正在加载研究预览…","研究预览未能加载。上方的文件检查和案例摘要仍可使用。","重新加载预览"]};
// The preview section says which state it is in, in the page's own words. loaded is set when the
// studio actually paints a canvas into the section, failed when the studio module cannot load or
// its data rejects, and nothing marks failure on a timer alone: a slow load that succeeds simply
// reaches loaded. A reader is never told "loading" about something that will never load.
var studioState='loading';
function studioStateCopy(){return STUDIO_STATE_COPY[st.lang]||STUDIO_STATE_COPY.en}
function applyStudioState(){
 var host=document.getElementById('denta-anatomy');if(!host)return;
 host.setAttribute('data-denta-state',studioState);
 host.setAttribute('aria-busy',studioState==='loading'?'true':'false');
 var line=host.querySelector('#denta-studio-state');
 // loaded says nothing: the preview is on screen, so the line would only repeat it.
 if(line)line.textContent=studioState==='failed'?studioStateCopy()[1]:studioState==='loading'?studioStateCopy()[0]:'';
 var old=host.querySelector('[data-denta-retry]');if(old)old.remove();
 if(studioState==='failed'&&line){
  var b=document.createElement('button');b.type='button';b.className='d-btn sec';b.setAttribute('data-denta-retry','');
  b.textContent=studioStateCopy()[2];
  b.onclick=function(){
   // retry the module, not the page: a fresh script element, and the state goes back to loading
   studioState='loading';applyStudioState();
   var s2=document.createElement('script');s2.src='/dentaloop/assets/crown-studio.js?retry='+Date.now();
   s2.onerror=function(){setStudioState('failed')};document.body.appendChild(s2);
  };
  line.parentNode.insertBefore(b,line.nextSibling);
 }
}
function setStudioState(state){
 // loaded is final for the section that holds it: a later render must not put it back to loading.
 if(state!=='loaded'&&studioState==='loaded')return;
 studioState=state;applyStudioState();
}
function studioWatch(){
 // The section is created once and survives a render, so the observer watches the document rather
 // than the section: whatever replaces or fills it, the state follows.
 function check(){var h=document.getElementById('denta-anatomy');if(h&&h.querySelector('canvas'))setStudioState('loaded')}
 new MutationObserver(check).observe(document.body,{childList:true,subtree:true});
 check();
 // A script element that never loads fires no event on itself unless the listener is on it before
 // the request starts, so a module that is blocked or aborted is caught in the capture phase.
 window.addEventListener('error',function(e){
  var t=e&&e.target;
  if(t&&t.tagName==='SCRIPT'&&/crown-studio\.js/.test(t.src||''))setStudioState('failed');
 },true);
 window.addEventListener('unhandledrejection',function(e){
  var r=e&&e.reason&&String(e.reason&&(e.reason.url||e.reason.message)||e.reason);
  if(r&&(r.indexOf('prepared-tooth-library')!==-1||r.indexOf('teeth.json')!==-1||r.indexOf('LICENSED_SCAN')!==-1))setStudioState('failed');
 });
}
// This small sibling exists even if the preview script never loads. It is
// outside #app, so neither a case redraw nor a late preview changes form layout.
var STUDIO_CHECKED_COPY={"en":["Preview checked STL","Use this button if the file was chosen before the preview was ready. Only a file that passed the local file check can be selected here."],"ar":["معاينة ملف STL المفحوص","استخدم الزر لو اخترت الملف قبل جاهزية المعاينة. الزر بيقبل بس الملف اللي عدى فحص الملف المحلي."],"es":["Previsualizar STL comprobado","Usa este botón si elegiste el archivo antes de que la vista previa estuviera lista. Aquí solo se puede seleccionar un archivo que haya superado la comprobación local."],"de":["Geprüfte STL ansehen","Nutze diese Schaltfläche, wenn die Datei vor der fertigen Vorschau gewählt wurde. Hier kann nur eine Datei ausgewählt werden, die die lokale Dateiprüfung bestanden hat."],"fr":["Prévisualiser le STL vérifié","Utilisez ce bouton si le fichier a été choisi avant que l’aperçu ne soit prêt. Seul un fichier ayant passé la vérification locale peut être sélectionné ici."],"ru":["Просмотр проверенного STL","Используйте эту кнопку, если файл выбран до готовности просмотра. Здесь можно выбрать только файл, прошедший локальную проверку."],"hi":["जाँची गई STL का पूर्वावलोकन","यदि पूर्वावलोकन तैयार होने से पहले फ़ाइल चुनी गई थी, तो इस बटन का उपयोग करें। यहाँ केवल स्थानीय फ़ाइल जाँच पास करने वाली फ़ाइल चुनी जा सकती है।"],"zh-hans":["预览已检查的 STL","如果在预览就绪之前选择了文件，请使用此按钮。此处只能选择通过本地文件检查的文件。"]};
// A late mount must never replay an old file. A deliberate click may preview
// only the currently selected file whose own local structural check succeeded.
function checkedStudioFile(host){
 if(!host||typeof host.querySelector!=='function'||!host.querySelector('.cs-wrap')||typeof host._csLoadFile!=='function')return null;
 if(st.pending||!st.file||st.file.ok!==true||!st.fileBlob||st.file.sourceFile!==st.fileBlob)return null;
 return st.fileBlob;
}
function updateCheckedStudioButton(){
 var host=document.getElementById('denta-anatomy');
 if(!host||typeof host.querySelector!=='function')return;
 var btn=host.querySelector('#denta-studio-checked');
 if(btn)btn.disabled=!checkedStudioFile(host);
}
function previewCheckedStudioFile(){
 var host=document.getElementById('denta-anatomy'),file=checkedStudioFile(host);
 if(!file){updateCheckedStudioButton();return}
 host._csLoadFile(file);
}
function ensureStudioFooter(){
 var app=document.getElementById('app');if(!app||!app.parentNode)return;
 var tx=STUDIO_FOOTER_COPY[st.lang]||STUDIO_FOOTER_COPY.en;
 var host=document.getElementById('denta-anatomy');
 if(!host){host=document.createElement('section');host.id='denta-anatomy';host.className='d-main denta-studio-host';host.tabIndex=-1;host.setAttribute('data-denta-state',studioState);host.setAttribute('aria-busy','true');app.parentNode.insertBefore(host,app.nextSibling);studioWatch()}
 var heading=host.querySelector('#denta-studio-heading');
 if(!heading){heading=document.createElement('h2');heading.id='denta-studio-heading';host.insertBefore(heading,host.firstChild)}
 var note=host.querySelector('#denta-studio-fallback');
 if(!note){note=document.createElement('p');note.id='denta-studio-fallback';note.className='d-meta';host.insertBefore(note,heading.nextSibling)}
 // One line, always present, that carries the section's state in words a reader can act on.
 var line=host.querySelector('#denta-studio-state');
 if(!line){line=document.createElement('p');line.id='denta-studio-state';line.className='d-meta';line.setAttribute('role','status');host.insertBefore(line,note.nextSibling)}
 heading.textContent=tx[1];note.textContent=tx[2];host.setAttribute('aria-labelledby',heading.id);
 var checked=STUDIO_CHECKED_COPY[st.lang]||STUDIO_CHECKED_COPY.en;
 var btn=host.querySelector('#denta-studio-checked');
 if(!btn){btn=document.createElement('button');btn.id='denta-studio-checked';btn.type='button';btn.className='d-btn sec';btn.onclick=previewCheckedStudioFile;btn.setAttribute('aria-describedby','denta-studio-checked-note');host.insertBefore(btn,note.nextSibling);host.addEventListener('atlas-denta-preview-state',updateCheckedStudioButton)}
 var hint=host.querySelector('#denta-studio-checked-note');
 if(!hint){hint=document.createElement('p');hint.id='denta-studio-checked-note';hint.className='d-meta';host.insertBefore(hint,btn.nextSibling)}
 btn.textContent=checked[0];hint.textContent=checked[1];updateCheckedStudioButton();
 // The state is re-applied on every render rather than only when the section is created: a rewrite
 // that keeps the section still has to keep what it says.
 applyStudioState();
}
function render(){saveCase();var d=document.documentElement;d.lang=st.lang==='zh-hans'?'zh-Hans':st.lang;d.dir=st.lang==='ar'?'rtl':'ltr';document.title=T('title')+' · Atlas Workbench';
 // The site header owns the language menu now, so the in-page select is optional.
 var sel=document.getElementById('lang');if(sel){sel.innerHTML=LANGS.map(function(l){return'<option value="'+l+'"'+(l===st.lang?' selected':'')+'>'+S[l].name+'</option>'}).join('');var ll=document.getElementById('lang-l');if(ll)ll.textContent=T('lang')}
 var h='<h1>'+T('title')+'</h1><p class="d-sub">'+T('sub')+'</p><p class="d-note">'+T('det')+'</p>';
 h+='<section class="d-preflight" aria-labelledby="stl-heading"><h2 id="stl-heading">'+T('stl')+'</h2><div class="d-row"><label class="filepick"><input type="file" id="stl" accept=".stl" aria-labelledby="stl-heading"><span class="filepick-btn">'+esc(T('stl_pick'))+'</span></label><button id="stl-remove" type="button" class="d-btn sec"'+(!st.file&&!st.pending?' disabled':'')+'>'+esc(REMOVE_SCAN[st.lang]||REMOVE_SCAN.en)+'</button></div><p class="d-meta">'+T('stl_local')+'</p><p class="d-meta">'+T('stl_limit')+'</p><div id="fileinfo" aria-live="polite">'+fileInfo()+'</div><p class="d-meta"><a id="denta-studio-link" href="#denta-anatomy">'+esc((STUDIO_FOOTER_COPY[st.lang]||STUDIO_FOOTER_COPY.en)[0])+'</a></p></section>';
 h+=rxSection();
 h+='<h2>'+T('conv')+'</h2><div class="d-row"><label>'+T('system')+'<select id="sys">'+['fdi','universal','palmer'].map(function(s){return'<option value="'+s+'"'+(s===st.sys?' selected':'')+'>'+T(s)+'</option>'}).join('')+'</select></label><label>'+T('input')+'<input type="text" id="q" value="'+esc(st.q)+'" placeholder="'+esc(T('ph'))+'" autocomplete="off" inputmode="text" dir="ltr" maxlength="5"></label></div><div id="conv">'+conv()+'</div>';
 h+='<h2>'+T('chart')+'</h2><p class="d-meta">'+T('chart_hint')+'</p><div class="d-row" role="group" aria-label="'+esc(T('dentition'))+'"><button type="button" class="d-btn sec d-dent" id="tp0" data-d="0" aria-pressed="'+(!st.perm)+'">'+T('primary')+'</button><button type="button" class="d-btn sec d-dent" id="tp1" data-d="1" aria-pressed="'+st.perm+'">'+T('permanent')+'</button></div>';
 if(st.ask)h+='<div class="d-w" id="dent-ask" role="alertdialog" aria-label="'+esc(T('dentition'))+'"><p>'+esc(pluralText('dent_ask_',st.ask.count))+'</p>'+
  '<div class="d-row"><button type="button" class="d-btn sec" id="dent-yes">'+esc(T('dent_ask_yes',{n:st.ask.count}))+'</button>'+
  '<button type="button" class="d-btn" id="dent-no">'+esc(T('dent_ask_no'))+'</button></div></div>';
 if(st.dropped)h+='<p class="d-w" id="dent-note">'+esc(dentText(st.dropped))+'</p>';
 h+='<div class="d-sides"><span>'+T('right')+'</span><span>'+T('left')+'</span></div>'+(st.perm?chart(N.ORDER.upper,'')+chart(N.ORDER.lower,''):chart(N.ORDER.upperP,'p')+chart(N.ORDER.lowerP,'p'));
 h+='<h2>'+T('cased')+'</h2><div class="d-row"><label>'+T('role')+'<select id="role">'+['clinic','lab'].map(function(r){return'<option value="'+r+'"'+(r===st.role?' selected':'')+'>'+T(r)+'</option>'}).join('')+'</select></label><label>'+T('ind')+'<select id="ind">'+['crown','bridge','inlay','veneer','other'].map(function(r){return'<option value="'+r+'"'+(r===st.ind?' selected':'')+'>'+T(r)+'</option>'}).join('')+'</select></label></div>';
 h+='<div id="warn">'+warns().map(function(w){return'<p class="d-w">'+w+'</p>'}).join('')+'</div><h3>'+T('summary')+'</h3><pre class="d-sum" id="sum" dir="auto" aria-live="polite">'+sumHtml()+'</pre><div class="d-row"><button type="button" class="d-btn" id="cp"'+(!canCopy()?' disabled aria-disabled="true"':'')+'>'+T('copy')+'</button><button type="button" class="d-btn sec" id="cl">'+T('clear')+'</button></div><p class="d-meta">'+T('case_kept')+'</p><p class="d-meta" id="cph">'+(!canCopy()?blockReason():'')+'</p>';
 h+=practiceSection();
 h+=loSection();
 h+='<h2>'+T('labs')+'</h2>'+(st.labsDown?'<div class="d-note">'+T('labs_private')+'</div>':('<div class="d-warn">'+T('labs_warn')+'</div><div class="d-row"><label>'+T('search')+'<input type="search" id="ls" value="'+esc(st.search)+'"></label><label>&nbsp;<select id="lf"><option value="all"'+(st.filter==='all'?' selected':'')+'>'+T('f_all')+'</option><option value="stl"'+(st.filter==='stl'?' selected':'')+'>'+T('f_stl')+'</option></select></label></div><div id="labs">'+labsView()+'</div>'))+'<p class="d-foot">'+T(st.labsDown?'foot_private':'foot')+'</p>';
 document.getElementById('app').innerHTML=h;ensureStudioFooter();bind();archMore()}
// A refusal has to name the real reason. A file that is a perfectly good STL and
// simply too big used to be told "this does not look like an STL file", which
// misdiagnoses the one case a lab hits most often.
// The count of removed teeth in the plural form the language uses, the same way the
// zero-area sentence is written: "1 tooth", "3 teeth", and the Arabic and Russian
// forms in between.
function pluralText(prefix,n){
 var cat='other';
 try{cat=new Intl.PluralRules(st.lang).select(n)}catch(e){}
 var dd=S[st.lang]||S.en,s2=dd[prefix+cat]||dd[prefix+'other']||S.en[prefix+'other'];
 return String(s2).replace('{n}',n);
}
function dentText(n){
 var cat='other';
 try{cat=new Intl.PluralRules(st.lang).select(n)}catch(e){}
 var dd=S[st.lang]||S.en,s2=dd['dent_dropped_'+cat]||dd.dent_dropped_other||S.en.dent_dropped_other;
 return String(s2).replace('{n}',n);
}
function fileWhyText(f){
 if(f.why==='size')return T('why_size',{size:f.sizeMB||'?',limit:f.limitMB||'?'});
 if(f.why==='read')return T('why_read');
 if(f.why==='dimensions')return T('why_dimensions');
 return T('stl_bad')+' '+T('why_'+f.why);
}
var FILE_REPORT_LABEL={en:'Download file check (JSON)',ar:'نزّل تقرير فحص الملف (JSON)',es:'Descargar comprobación (JSON)',de:'Dateiprüfung herunterladen (JSON)',fr:'Télécharger le contrôle (JSON)',hi:'फ़ाइल जाँच डाउनलोड करें (JSON)',ru:'Скачать проверку файла (JSON)','zh-hans':'下载文件检查结果 (JSON)'};
var RECEIPT_COPY={
 en:['Download check with file fingerprint','Generated here, without uploading. It identifies the exact STL bytes, not fit or approval.','Computing file fingerprint…','Could not fingerprint this file. The plain check is still available.'],
 ar:['نزّل تقرير الفحص مع بصمة الملف','البصمة بتتحسب هنا من غير رفع. بتطابق نفس ملف STL، مش دليل على الملاءمة أو الاعتماد.','بنحسب بصمة الملف…','ما قدرناش نحسب البصمة. تقدر تنزّل التقرير العادي.'],
 de:['Prüfbericht mit Datei-Fingerabdruck','Wird lokal ohne Upload erstellt. Identifiziert die exakte STL-Datei, nicht Passform oder Zulassung.','Datei-Fingerabdruck wird berechnet…','Kein Fingerabdruck verfügbar. Der Standardbericht ist weiter verfügbar.'],
 es:['Descargar comprobación con huella','Se genera aquí sin subir el archivo. Identifica el STL exacto, no el ajuste ni la aprobación.','Calculando la huella…','No se pudo calcular la huella. La comprobación simple sigue disponible.'],
 fr:['Télécharger le contrôle avec empreinte','Calculée ici sans envoi. Identifie le STL exact, pas son ajustement ni son approbation.','Calcul de l’empreinte…','Empreinte indisponible. Le contrôle simple reste disponible.'],
 hi:['फ़ाइल फ़िंगरप्रिंट के साथ जाँच डाउनलोड करें','बिना अपलोड यहीं बनता है। यह सटीक STL फ़ाइल पहचानता है, फ़िट या मंज़ूरी नहीं।','फ़िंगरप्रिंट बन रहा है…','फ़िंगरप्रिंट उपलब्ध नहीं है। सामान्य जाँच अभी भी डाउनलोड कर सकते हैं।'],
 ru:['Скачать проверку с отпечатком файла','Создаётся здесь без отправки. Идентифицирует точный файл STL, но не подтверждает посадку или допуск.','Вычисляем отпечаток файла…','Не удалось получить отпечаток. Обычный отчёт доступен.'],
 'zh-hans':['下载带文件指纹的检查报告','在本机生成，无需上传。仅标识准确的 STL 文件，不代表适合度或获准使用。','正在计算文件指纹…','无法生成指纹。仍可下载普通报告。']
};
function receiptWords(){return RECEIPT_COPY[st.lang]||RECEIPT_COPY.en}
function receiptStatus(text){var node=document.getElementById('stl-receipt-status');if(node)node.textContent=text}
async function exportFingerprintedCheck(){
 var f=st.file, stamp=st.gen, words=receiptWords();
 if(st.pending||!f||!f.ok||!f.report||!f.sourceFile||f.hashing)return;
 var sub=globalThis.crypto?.subtle;
 if(!sub){receiptStatus(words[3]);return}
 f.hashing=true;receiptStatus(words[2]);
 try{
  var data=await f.sourceFile.arrayBuffer();
  if(st.gen!==stamp||st.file!==f)return;
  var digest=new Uint8Array(await sub.digest('SHA-256',data));
  if(st.gen!==stamp||st.file!==f)return;
  var hex=Array.from(digest,function(byte){return byte.toString(16).padStart(2,'0')}).join('');
  var report=Object.assign({},f.report,{schema:'atlas-dentaloop-stl-file-check/v2',file_identity:{algorithm:'SHA-256',hex:hex,scope:'exact STL bytes only; not a signature'}});
  receiptStatus('');saveFileReport(report,'dentaloop-stl-file-receipt.json');
 }catch(e){if(st.gen===stamp&&st.file===f)receiptStatus(words[3])}
 finally{f.hashing=false}
}
function receiptControls(){
 var t=receiptWords();
 return '<button type="button" class="d-btn sec" id="stl-file-receipt" aria-describedby="stl-receipt-note">'+esc(t[0])+'</button><p class="d-meta" id="stl-receipt-note">'+esc(t[1])+'</p><p class="d-meta" id="stl-receipt-status" role="status"></p>';
}
function exportFileCheck(){
 var f=st.file;
 if(st.pending||!f||!f.ok||!f.report)return;
 saveFileReport(f.report,'dentaloop-stl-file-check.json');
}
function saveFileReport(data,name){
 var report=JSON.stringify(data,null,2)+'\n';
 var url=URL.createObjectURL(new Blob([report],{type:'application/json'}));
 var a=document.createElement('a');a.href=url;a.download=name;
 document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(url)},1000);
}
var EDGE_COPY={
 en:['Mesh edges (exact coordinates)','Boundary edges','Non-manifold edges','Same-direction pairs','Not measured: over 100,000 triangles.'],
 ar:['حواف المجسّم (بمطابقة الإحداثيات)','حواف مفتوحة','حواف مشتركة بين أكتر من سطحين','أزواج بنفس الاتجاه','الفحص ده ما اتعملش: أكتر من 100 ألف مثلث.'],
 es:['Aristas (coordenadas exactas)','Aristas de borde','Aristas no manifold','Pares en el mismo sentido','No medido: más de 100.000 triángulos.'],
 de:['Netzkanten (exakte Koordinaten)','Randkanten','Nicht-manifold Kanten','Gleichgerichtete Paare','Nicht gemessen: mehr als 100.000 Dreiecke.'],
 fr:['Arêtes (coordonnées exactes)','Arêtes de bord','Arêtes non-manifold','Paires de même sens','Non mesuré : plus de 100 000 triangles.'],
 hi:['मेश किनारे (सटीक निर्देशांक)','सीमा वाले किनारे','नॉन-मैनिफ़ोल्ड किनारे','एक ही दिशा वाले जोड़े','माप नहीं हुआ: 1,00,000 से अधिक त्रिकोण।'],
 ru:['Рёбра (точные координаты)','Граничные рёбра','Немногообразные рёбра','Однонаправленные пары','Не измерено: более 100 000 треугольников.'],
 'zh-hans':['网格边（精确坐标）','边界边','非流形边','同向边对','未测量：三角面超过 100,000。']
};
function edgeInfo(t){
 if(!t)return'';
 var text=EDGE_COPY[st.lang]||EDGE_COPY.en;
 var fmt=new Intl.NumberFormat(st.lang);
 return '<details class="d-meta" id="stl-edge-info"><summary>'+esc(text[0])+'</summary>'+
  (t.status==='checked_exact_edges'?'<dl><dt>'+esc(text[1])+'</dt><dd>'+fmt.format(t.boundary_edges)+'</dd>'+
   '<dt>'+esc(text[2])+'</dt><dd>'+fmt.format(t.non_manifold_edges)+'</dd>'+
   '<dt>'+esc(text[3])+'</dt><dd>'+fmt.format(t.same_direction_pairs)+'</dd></dl>':'<p>'+esc(text[4])+'</p>')+'</details>';
}
var STL_SCOPE={"en": "Structural check only. STL units are assumed to be millimetres. Zero flagged edges does not rule out intersecting surfaces or confirm fit or milling readiness.", "ar": "ده فحص لبنية الملف بس، والمليمتر وحدة مفترضة. عدم وجود علامة على الحواف مش دليل إن الأسطح ما بتتقاطعش أو إن التركيبة ملائمة أو جاهزة للتفريز.", "de": "Nur Strukturprüfung. Die STL-Einheit wird als Millimeter angenommen. Keine gemeldeten Kantenfehler schließen Flächenüberschneidungen nicht aus und bestätigen weder Passform noch Fräsbarkeit.", "es": "Solo revisión estructural. Se supone que las unidades del STL son milímetros. La ausencia de alertas en las aristas no descarta intersecciones ni confirma el ajuste o la preparación para el fresado.", "fr": "Contrôle structurel uniquement. Les unités STL sont supposées être des millimètres. L’absence d’arêtes signalées n’exclut pas les intersections et ne valide ni l’ajustement ni l’usinage.", "hi": "केवल संरचना की जाँच। STL की इकाई मिलीमीटर मानी जाती है। किनारों पर कोई समस्या न दिखे, तो भी सतहें एक-दूसरे को काट सकती हैं; इससे फिट या मिलिंग की तैयारी साबित नहीं होती।", "ru": "Проверяется только структура. Единицы STL считаются миллиметрами. Отсутствие ошибок на рёбрах не исключает пересечение поверхностей и не подтверждает посадку или готовность к фрезеровке.", "zh-hans": "仅检查结构。STL 单位按毫米处理。未发现异常边不代表表面没有相交，也不表示适配或可铣削。"};
function fileInfo(){var f=st.file;if(st.pending)return '<p class="d-meta">'+T('stl_reading')+'</p>';if(!f)return'';return f.ok?'<p class="d-ok">'+esc(f.ref)+' · '+esc(f.info)+'</p><p class="d-meta" id="stl-scope-note">'+esc(STL_SCOPE[st.lang]||STL_SCOPE.en)+'</p>'+edgeInfo(f.report?.topology)+'<button type="button" class="d-btn sec" id="stl-file-report">'+esc(FILE_REPORT_LABEL[st.lang]||FILE_REPORT_LABEL.en)+'</button>'+receiptControls():'<p class="d-w">'+esc(f.ref)+' · '+esc(fileWhyText(f))+'</p>'}
function partial(){
 // Every partial redraw is a change to the case, and a change to the case is what the
 // browser keeps. Ticking a tooth goes through here, not through render(), so saving
 // only in render() left the chart unwritten and the reload empty.
 saveCase();
 // Any change to the case takes the Copied badge away: it belonged to the case as
 // it was when the copy was made, not to the case on screen now.
 if(st.copied){st.copied=false;var cpb=document.getElementById('cp');if(cpb)cpb.textContent=T('copy')}
 document.getElementById('sum').innerHTML=sumHtml();document.getElementById('warn').innerHTML=warns().map(function(w){return'<p class="d-w">'+w+'</p>'}).join('');
 var bs=document.querySelectorAll('.d-t');for(var i=0;i<bs.length;i++)bs[i].setAttribute('aria-pressed',String(st.sel.indexOf(Number(bs[i].dataset.f))>=0));
 var cp=document.getElementById('cp'),hint=document.getElementById('cph');if(cp){cp.disabled=!canCopy();cp.setAttribute('aria-disabled',String(!canCopy()))}if(hint)hint.textContent=st.pending?T('stl_reading'):(canCopy()?'':blockReason())
 // The radiograph line compares the reading with the published figure for the
 // selected tooth, so a change to the selection changes that line. Ticking a tooth
 // goes through here and not through render(), so without this the line kept the
 // selection it was drawn with.
 rxSay()}
// The file name is never kept, never shown and never copied: a scan file can be
// named after the patient. The case carries a trial reference and the status only.
// The size limit is checked before the bytes are read, so a huge file is refused
// without being loaded into memory.
function refreshFile(){
 var el=document.getElementById('fileinfo'),remove=document.getElementById('stl-remove');
 if(el)el.innerHTML=fileInfo();if(remove)remove.disabled=!st.file&&!st.pending;partial();updateCheckedStudioButton();
 // The checks panel is about the case, and the scan is part of the case: attaching,
 // removing or failing to read one has to recompute it, not leave the last verdict.
 if(loOn())loRefresh();
}
function clearCaseFilePreview(){
 var studio=window.crownStudio;
 if(studio&&typeof studio.clearSelectedFile==='function')studio.clearSelectedFile();
}
function removeStl(clearPreview){
 if(clearPreview)clearCaseFilePreview();
 ++st.gen;st.file=null;st.fileBlob=null;st.pending=false;
 var input=document.getElementById('stl');if(input)input.value='';
 refreshFile();
}
function readStl(f){
 // Every read takes a generation number. A result that comes back after Clear, or
 // after a newer file was chosen, is from an older generation and is thrown away.
 // The old reference leaves the summary immediately: a case must never offer to
 // copy a scan that is no longer the one the user chose.
 var gen=++st.gen;
 // The File itself is kept so the scan can travel with the case; its name is not
 // kept, because a scan file can be named after the patient.
 st.fileBlob=f;
 st.file=null;st.pending=true;refreshFile();
 // If the checker did not load, refuse rather than claim a file is fine.
 if(typeof DentaStl==='undefined'){st.pending=false;st.file={ok:false,ref:nextRef(),info:'',why:'struct'};refreshFile();return}
 if(f.size>DentaStl.LIMIT){st.pending=false;
  st.file={ok:false,ref:nextRef(),info:'',why:'size',
   sizeMB:(f.size/1048576).toFixed(1),limitMB:(DentaStl.LIMIT/1048576).toFixed(0)};
  refreshFile();return}
 var r=new FileReader();
 r.onload=function(){if(gen!==st.gen)return;st.pending=false;var v=DentaStl.validate(r.result,f.size),kb=Math.max(1,Math.round(f.size/1024)),info='';
  if(v.ok){info=T(v.code==='ascii'?'stl_ascii':'stl_ok',{n:v.triangles,kb:kb})+' '+T('stl_box',{x:v.box.x.toFixed(1),y:v.box.y.toFixed(1),z:v.box.z.toFixed(1)});
   if(v.degenerate>0)info+=' '+degenText(v.degenerate);
   // Over 20 MB the read is slow enough on a phone that saying so is fair.
   if(f.size>20971520)info+=' '+T('stl_large',{size:(f.size/1048576).toFixed(1)})}
  st.file={ok:v.ok,ref:nextRef(),info:info,why:v.code,degenerate:v.degenerate||0,
    sourceFile:v.ok?f:null,report:v.ok?{schema:'atlas-dentaloop-stl-file-check/v1',scope:'STL structure only; units assumed millimetres; exact-edge counts do not detect surface intersections or validate fit or milling readiness',
      encoding:v.code,bytes:f.size,triangles:v.triangles,degenerate_triangles:v.degenerate,
      extent_assuming_mm:{x:v.box.x,y:v.box.y,z:v.box.z},topology:v.topology}:null};refreshFile();if(st.practiceExpected)practiceSay(v.ok?10:9)};
 // A read that dies must say so and leave nothing behind, rather than freeze the
 // page on "reading" with the last good file still in memory.
 function failed(){if(gen!==st.gen)return;st.pending=false;st.file={ok:false,ref:nextRef(),info:'',why:'read'};refreshFile();if(st.practiceExpected)practiceSay(9)}
 r.onerror=failed;r.onabort=failed;
 r.readAsArrayBuffer(f)}
function bind(){var $=function(i){return document.getElementById(i)};
 rxBind($);
 var pe=$('dl-practice-export'),pi=$('dl-practice-input');
 if(pe)pe.onclick=exportPractice;
 if(pi)pi.onchange=function(){var file=this.files&&this.files[0];this.value='';if(file)importPractice(file)};
 $('sys').onchange=function(){st.sys=this.value;$('conv').innerHTML=conv()};
 $('q').oninput=function(){st.q=this.value;$('conv').innerHTML=conv()};
 var ds=document.querySelectorAll('.d-dent');for(var i=0;i<ds.length;i++)ds[i].onclick=function(){
  var v=this.getAttribute('data-d')==='1';if(v===st.perm)return;
  // A selection made in one dentition is not a selection in the other, and a switch
  // that quietly removes teeth is a landmine in a clinic. Ask first, with the count.
  var live=(v?N.ORDER.upper.concat(N.ORDER.lower):N.ORDER.upperP.concat(N.ORDER.lowerP));
  var would=st.sel.filter(function(f){return live.indexOf(f)<0}).length;
  if(would){st.ask={perm:v,count:would};render();return}
  st.perm=v;st.dropped=0;render()};
 $('role').onchange=function(){st.role=this.value;partial()};$('ind').onchange=function(){st.ind=this.value;partial()};
 $('denta-studio-link').onclick=function(event){
  if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
  var studio=$('denta-anatomy');if(!studio)return;
  event.preventDefault();studio.focus();studio.scrollIntoView({block:'start'});
 };
 $('stl').onchange=function(){if(this.files[0])pickPracticeStl(this.files[0]);else removeStl(true)};
 $('stl-remove').onclick=function(){removeStl(true);if(st.practiceExpected)practiceSay(8);$('stl').focus()};
 $('cl').onclick=function(){clearCaseFilePreview();practiceOp++;practiceStatus='';st.practiceExpected=null;st.practiceImported=false;st.gen++;st.pending=false;st.sel=[];st.file=null;st.fileBlob=null;st.role='clinic';st.ind='crown';
  // Clear takes the converter and the dentition back to their starting state too.
  // Leaving them behind made the next case start with the previous case's tooth.
  st.q='';st.sys='fdi';st.perm=true;st.copied=false;st.dropped=0;
  // Clear starts a new case, so the order goes with it: a fresh reference, no
  // address, no attestation and no version history from the last patient.
  if(loOn()){st.order=LO().makeOrder();st.orderBase=JSON.parse(JSON.stringify(st.order))}
  render()};
 $('cp').onclick=function(){
  var b=this;if(!canCopy())return;
  var t=summary(),seq=++copySeq;
  function write(text,onOk){
   if(!navigator.clipboard){onOk(null);return}
   navigator.clipboard.writeText(text).then(function(){onOk(true)},function(){onOk(false)});
  }
  function fallback(){if(seq!==copySeq)return;var r=document.createRange();r.selectNodeContents($('sum'));var s=getSelection();s.removeAllRanges();s.addRange(r)}
  write(t,function(ok){
   if(seq!==copySeq)return;              // a newer copy owns the button now
   if(!ok){fallback();return}
   // The case may have moved on while the clipboard was being written. Copying
   // the old text and then saying "Copied" would send a lab the wrong order, so
   // the current case is written instead, and only then is success claimed.
   var now=summary();
   if(now!==t){
    if(!canCopy()){st.copied=false;b.textContent=T('copy');var hint=document.getElementById('cph');if(hint)hint.textContent=T('copy_stale');return}
    write(now,function(ok2){if(seq!==copySeq)return;if(!ok2){fallback();return}st.copied=true;b.textContent=T('copied')});return
   }
   st.copied=true;b.textContent=T('copied');
  });
 };
 if($('ls'))$('ls').oninput=function(){st.search=this.value;$('labs').innerHTML=labsView()};if($('lf'))$('lf').onchange=function(){st.filter=this.value;$('labs').innerHTML=labsView()};
 var ars=document.querySelectorAll('.d-arch');for(var a2=0;a2<ars.length;a2++)ars[a2].onscroll=archMore;
 window.addEventListener('resize',archMore);
 var dy=document.getElementById('dent-yes'),dn=document.getElementById('dent-no');
 if(dy)dy.onclick=function(){
  var live=(st.ask.perm?N.ORDER.upper.concat(N.ORDER.lower):N.ORDER.upperP.concat(N.ORDER.lowerP));
  var before=st.sel.length;st.perm=st.ask.perm;
  st.sel=st.sel.filter(function(f){return live.indexOf(f)>=0});
  st.dropped=before-st.sel.length;st.ask=null;render()};
 if(dn)dn.onclick=function(){st.ask=null;render()};
 var bs=document.querySelectorAll('.d-t');for(var i=0;i<bs.length;i++)bs[i].onclick=function(){
  var f=Number(this.dataset.f),k=st.sel.indexOf(f);if(k>=0)st.sel.splice(k,1);else st.sel.push(f);
  st.dropped=0;var dn=document.getElementById('dent-note');if(dn)dn.remove();
  partial();
  // The order's units follow the chart, so they have to follow it here too
  // rather than wait for the next full redraw.
  if(loOn()){syncOrder();var u=document.getElementById('lo-units');if(u)u.innerHTML=loUnitsHtml();loRefresh();loBind()}
 };loBind()}
var lsel=document.getElementById('lang');if(lsel)lsel.onchange=function(){st.lang=this.value;render()};
st.lang=pickLang();
// The lab list is outreach data with no verified opt-in. It is not published with
// this page and is not fetched from here: the page says that in words, in each
// language, where the list would be. Nothing is requested, so nothing fails
// quietly and no empty panel is left behind.
document.getElementById('app').addEventListener('click',function(event){
 if(event.target&&event.target.id==='stl-file-report')exportFileCheck();
 if(event.target&&event.target.id==='stl-file-receipt')exportFingerprintedCheck();
});
st.labs=[];st.labsDown=true;restoreCase();render();
// The library record is an addition to the converter, so it loads after the page is
// drawn and redraws only that block when it arrives. A failure leaves the converter
// exactly as it was.
if(libLoad())libLoad().then(function(){var c=document.getElementById('conv');if(c)c.innerHTML=conv();rxSay()});
})();
