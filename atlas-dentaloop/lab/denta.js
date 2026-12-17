(function(){'use strict';
var N=DentaNumbering,I=DentaI18n,S=I.S,LANGS=I.LANGS;
var st={lang:'en',sys:'fdi',q:'',perm:true,sel:[],role:'clinic',ind:'crown',file:null,ref:0,gen:0,pending:false,filter:'all',search:'',labs:[]};
function pickLang(){var u=new URLSearchParams(location.search).get('lang'),m=/^\/(ar|fr|es|de|ru|hi|zh-hans)(\/|$)/.exec(location.pathname),h=document.documentElement.getAttribute('lang');
 var c=[u,m&&m[1],h].concat(navigator.languages||[]).filter(Boolean).map(function(x){x=String(x).toLowerCase();return x==='zh'||x.indexOf('zh-')===0?'zh-hans':x.split('-')[0]});
 for(var i=0;i<c.length;i++)if(LANGS.indexOf(c[i])>=0)return c[i];return 'en'}
function T(k,v){var s=(S[st.lang]||S.en)[k];if(s==null)s=S.en[k];if(v)for(var x in v)s=s.replace('{'+x+'}',v[x]);return s}
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function kindL(t){return T(t.kind)}
function teethText(){return st.sel.map(function(f){var t=N.fromFdi(f);return f+' / '+(t.universal!=null?t.universal:t.letter)+' / '+t.palmer}).join('\n')}
function warns(){var w=[],ts=st.sel.map(N.fromFdi);if(!ts.length)return w;
 if(ts.some(function(t){return t.primary})&&ts.some(function(t){return !t.primary}))w.push(T('w_mix'));
 if(st.ind==='bridge'){if(ts.length<3)w.push(T('w_bridge_n'));if(ts.some(function(t){return t.arch!==ts[0].arch}))w.push(T('w_bridge_a'))}return w}
// Copy is blocked only when there is nothing to copy. The bridge and mixed-dentition
// messages above stay advisories: they are carried into the copied text, not treated
// as a clinical rule. Which of them should block is a dentist's call, not ours.
function errors(){var e=[];if(!st.sel.length)e.push(T('w_empty'));return e}
function canCopy(){return !st.pending&&errors().length===0}
function nextRef(){st.ref=(st.ref||0)+1;return 'STL-'+st.ref}
function chart(ids,cls){var h='<div class="d-arch '+cls+'">';ids.forEach(function(f,i){if(i===ids.length/2)h+='<span class="d-mid"></span>';var on=st.sel.indexOf(f)>=0;h+='<button type="button" class="d-t" data-f="'+f+'" aria-pressed="'+on+'" aria-label="'+f+'">'+f+'</button>'});return h+'</div>'}
function conv(){var t=st.q?N.parse(st.sys,st.q):null,h='';
 if(st.q&&!t)h='<p class="d-w">'+T('invalid')+'</p>';
 else if(t)h='<div class="d-res"><div><b>'+T('fdi')+'</b><span>'+t.fdi+'</span></div><div><b>'+T('universal')+'</b><span>'+(t.universal!=null?t.universal:t.letter)+'</span></div><div><b>'+T('palmer')+'</b><span dir="ltr">'+t.palmer+'</span></div><div><b>'+T('type')+'</b><span>'+kindL(t)+'</span></div><div><b>'+T('arch')+'</b><span>'+T(t.arch)+(st.lang==='ar'?'، ':', ')+T(t.primary?'primary':'permanent')+'</span></div></div>';
 return h}
function labsView(){if(st.labsDown)return '';var q=st.search.trim().toLowerCase(),L=st.labs.filter(function(l){return(st.filter==='all'||l.stl)&&(!q||l.name.toLowerCase().indexOf(q)>=0)});
 var h='<p class="d-meta">'+T('count',{n:L.length,t:st.labs.length})+'</p>';
 L.forEach(function(l){h+='<article class="d-lab"><h3 dir="auto">'+esc(l.name)+'</h3><p><span class="d-chip">'+T('optin')+'</span><span class="d-chip">'+T('routing')+'</span>'+(l.stl?'<span class="d-chip g">STL</span>':'')+'</p><p class="d-meta">'+T('city')+': '+esc(l.city||T('unk'))+' · '+T('formats')+': '+esc(l.formats||T('unk'))+' · '+T('checked')+': '+esc(l.checked)+'</p><p class="d-meta" dir="auto">'+T('claim')+': '+esc(l.claim)+'</p><p class="d-meta"><a href="'+esc(l.url)+'" rel="noopener noreferrer nofollow" target="_blank">'+T('src')+'</a></p></article>'});return h}
function sumHtml(){var rows=summary().split('\n'),nt=st.sel.length,o=[];rows.forEach(function(r,i){var teeth=nt&&i>=3&&i<3+nt;o.push(teeth?'<bdi dir="ltr">'+esc(r)+'</bdi>':esc(r))});return o.join('\n')}
function summary(){var t=[T('s_role')+': '+T(st.role),T('s_ind')+': '+T(st.ind),T('s_teeth')+':',st.sel.length?teethText():T('none')],f=st.file,w=warns();
 if(f)t.push(T('s_ref')+': '+f.ref+(f.ok?' · '+f.info:' · '+(f.why==='read'?T('why_read'):T('stl_bad')+' '+T('why_'+f.why))));
 if(w.length){t.push('');t.push(T('checks')+':');w.forEach(function(x){t.push('- '+x)})}
 return t.join('\n')}
function render(){var d=document.documentElement;d.lang=st.lang==='zh-hans'?'zh-Hans':st.lang;d.dir=st.lang==='ar'?'rtl':'ltr';document.title=T('title')+' · Atlas Workbench';
 // The site header owns the language menu now, so the in-page select is optional.
 var sel=document.getElementById('lang');if(sel){sel.innerHTML=LANGS.map(function(l){return'<option value="'+l+'"'+(l===st.lang?' selected':'')+'>'+S[l].name+'</option>'}).join('');var ll=document.getElementById('lang-l');if(ll)ll.textContent=T('lang')}
 var h='<h1>'+T('title')+'</h1><p class="d-sub">'+T('sub')+'</p><p class="d-note">'+T('det')+'</p>';
 h+='<h2>'+T('conv')+'</h2><div class="d-row"><label>'+T('system')+'<select id="sys">'+['fdi','universal','palmer'].map(function(s){return'<option value="'+s+'"'+(s===st.sys?' selected':'')+'>'+T(s)+'</option>'}).join('')+'</select></label><label>'+T('input')+'<input type="text" id="q" value="'+esc(st.q)+'" placeholder="'+esc(T('ph'))+'" autocomplete="off" inputmode="text" dir="ltr" maxlength="5"></label></div><div id="conv">'+conv()+'</div>';
 h+='<h2>'+T('chart')+'</h2><p class="d-meta">'+T('chart_hint')+'</p><div class="d-row"><button type="button" class="d-btn sec" id="tp">'+T(st.perm?'permanent':'primary')+' / '+T(st.perm?'primary':'permanent')+'</button></div><div class="d-sides"><span>'+T('right')+'</span><span>'+T('left')+'</span></div>'+(st.perm?chart(N.ORDER.upper,'')+chart(N.ORDER.lower,''):chart(N.ORDER.upperP,'p')+chart(N.ORDER.lowerP,'p'));
 h+='<h2>'+T('cased')+'</h2><div class="d-row"><label>'+T('role')+'<select id="role">'+['clinic','lab'].map(function(r){return'<option value="'+r+'"'+(r===st.role?' selected':'')+'>'+T(r)+'</option>'}).join('')+'</select></label><label>'+T('ind')+'<select id="ind">'+['crown','bridge','inlay','veneer','other'].map(function(r){return'<option value="'+r+'"'+(r===st.ind?' selected':'')+'>'+T(r)+'</option>'}).join('')+'</select></label><label>'+T('stl')+'<input type="file" id="stl" accept=".stl"></label></div><p class="d-meta">'+T('stl_local')+'</p><p class="d-meta">'+T('stl_limit')+'</p><div id="fileinfo">'+fileInfo()+'</div>';
 h+='<div id="warn">'+warns().map(function(w){return'<p class="d-w">'+w+'</p>'}).join('')+'</div><h3>'+T('summary')+'</h3><pre class="d-sum" id="sum" dir="auto">'+sumHtml()+'</pre><div class="d-row"><button type="button" class="d-btn" id="cp"'+(!canCopy()?' disabled aria-disabled="true"':'')+'>'+T('copy')+'</button><button type="button" class="d-btn sec" id="cl">'+T('clear')+'</button></div><p class="d-meta" id="cph">'+(!canCopy()?T('copy_blocked'):'')+'</p>';
 h+='<h2>'+T('labs')+'</h2>'+(st.labsDown?'<div class="d-note">'+T('labs_private')+'</div>':('<div class="d-warn">'+T('labs_warn')+'</div><div class="d-row"><label>'+T('search')+'<input type="search" id="ls" value="'+esc(st.search)+'"></label><label>&nbsp;<select id="lf"><option value="all"'+(st.filter==='all'?' selected':'')+'>'+T('f_all')+'</option><option value="stl"'+(st.filter==='stl'?' selected':'')+'>'+T('f_stl')+'</option></select></label></div><div id="labs">'+labsView()+'</div>'))+'<p class="d-foot">'+T(st.labsDown?'foot_private':'foot')+'</p>';
 document.getElementById('app').innerHTML=h;bind()}
function fileInfo(){var f=st.file;if(st.pending)return '<p class="d-meta">'+T('stl_reading')+'</p>';if(!f)return'';return f.ok?'<p class="d-ok">'+esc(f.ref)+' · '+esc(f.info)+'</p>':'<p class="d-w">'+esc(f.ref)+' · '+(f.why==='read'?T('why_read'):T('stl_bad')+' '+T('why_'+f.why))+'</p>'}
function partial(){document.getElementById('sum').innerHTML=sumHtml();document.getElementById('warn').innerHTML=warns().map(function(w){return'<p class="d-w">'+w+'</p>'}).join('');
 var bs=document.querySelectorAll('.d-t');for(var i=0;i<bs.length;i++)bs[i].setAttribute('aria-pressed',String(st.sel.indexOf(Number(bs[i].dataset.f))>=0));
 var cp=document.getElementById('cp'),hint=document.getElementById('cph');if(cp){cp.disabled=!canCopy();cp.setAttribute('aria-disabled',String(!canCopy()))}if(hint)hint.textContent=st.pending?T('stl_reading'):(canCopy()?'':T('copy_blocked'))}
// The file name is never kept, never shown and never copied: a scan file can be
// named after the patient. The case carries a trial reference and the status only.
// The size limit is checked before the bytes are read, so a huge file is refused
// without being loaded into memory.
function refreshFile(){var el=document.getElementById('fileinfo');if(el)el.innerHTML=fileInfo();partial()}
function readStl(f){
 // Every read takes a generation number. A result that comes back after Clear, or
 // after a newer file was chosen, is from an older generation and is thrown away.
 // The old reference leaves the summary immediately: a case must never offer to
 // copy a scan that is no longer the one the user chose.
 var gen=++st.gen;
 st.file=null;st.pending=true;refreshFile();
 // If the checker did not load, refuse rather than claim a file is fine.
 if(typeof DentaStl==='undefined'){st.pending=false;st.file={ok:false,ref:nextRef(),info:'',why:'struct'};refreshFile();return}
 if(f.size>DentaStl.LIMIT){st.pending=false;st.file={ok:false,ref:nextRef(),info:'',why:'size'};refreshFile();return}
 var r=new FileReader();
 r.onload=function(){if(gen!==st.gen)return;st.pending=false;var v=DentaStl.validate(r.result,f.size),kb=Math.max(1,Math.round(f.size/1024)),info='';
  if(v.ok){info=T(v.code==='ascii'?'stl_ascii':'stl_ok',{n:v.triangles,kb:kb})+' '+T('stl_box',{x:v.box.x.toFixed(1),y:v.box.y.toFixed(1),z:v.box.z.toFixed(1)})}
  st.file={ok:v.ok,ref:nextRef(),info:info,why:v.code};refreshFile()};
 // A read that dies must say so and leave nothing behind, rather than freeze the
 // page on "reading" with the last good file still in memory.
 function failed(){if(gen!==st.gen)return;st.pending=false;st.file={ok:false,ref:nextRef(),info:'',why:'read'};refreshFile()}
 r.onerror=failed;r.onabort=failed;
 r.readAsArrayBuffer(f)}
function bind(){var $=function(i){return document.getElementById(i)};
 $('sys').onchange=function(){st.sys=this.value;$('conv').innerHTML=conv()};
 $('q').oninput=function(){st.q=this.value;$('conv').innerHTML=conv()};
 $('tp').onclick=function(){st.perm=!st.perm;render()};
 $('role').onchange=function(){st.role=this.value;partial()};$('ind').onchange=function(){st.ind=this.value;partial()};
 $('stl').onchange=function(){if(this.files[0])readStl(this.files[0])};
 $('cl').onclick=function(){st.gen++;st.pending=false;st.sel=[];st.file=null;st.role='clinic';st.ind='crown';render()};
 $('cp').onclick=function(){var b=this;if(!canCopy())return;var t=summary();(navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(function(){b.textContent=T('copied')},function(){var r=document.createRange();r.selectNodeContents($('sum'));var s=getSelection();s.removeAllRanges();s.addRange(r)})};
 if($('ls'))$('ls').oninput=function(){st.search=this.value;$('labs').innerHTML=labsView()};if($('lf'))$('lf').onchange=function(){st.filter=this.value;$('labs').innerHTML=labsView()};
 var bs=document.querySelectorAll('.d-t');for(var i=0;i<bs.length;i++)bs[i].onclick=function(){var f=Number(this.dataset.f),k=st.sel.indexOf(f);if(k>=0)st.sel.splice(k,1);else st.sel.push(f);partial()}}
var lsel=document.getElementById('lang');if(lsel)lsel.onchange=function(){st.lang=this.value;render()};
st.lang=pickLang();
// The lab list is outreach data with no verified opt-in. It is not published with
// this page and is not fetched from here: the page says that in words, in each
// language, where the list would be. Nothing is requested, so nothing fails
// quietly and no empty panel is left behind.
st.labs=[];st.labsDown=true;render();
})();
