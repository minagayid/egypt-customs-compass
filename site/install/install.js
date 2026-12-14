(() => {
  const d=window.ATLAS_INSTALL, base=location.pathname.split('?')[0], k='atlas.install.lang:'+base;
  const p=new URLSearchParams(location.search).get('lang');
  let pref=null;try { pref=localStorage.getItem(k); } catch {}
  const nav=(navigator.language||'en').toLowerCase().split('-')[0];
  let lang=(p||pref||(nav==='zh'?'zh-hans':nav)).toLowerCase();
  if(!Object.hasOwn(d.copy,lang)) lang='en';
  try { if(p) localStorage.setItem(k,lang); } catch {}
  document.documentElement.lang=lang;document.documentElement.dir=lang==='ar'?'rtl':'ltr';
  document.querySelector('#open').href=d.targets[lang];
  document.querySelectorAll('[data-copy]').forEach(x=>x.textContent=d.copy[lang][Number(x.dataset.copy)]);
  const activate=document.querySelector('#prompt');
  let pending=null;
  window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();pending=e;activate.hidden=false;});
  activate.addEventListener('click',async()=>{if(!pending)return;const current=pending;pending=null;activate.hidden=true;try{await current.prompt()}catch{}});
  window.addEventListener('appinstalled',()=>{activate.hidden=true;});
  if('serviceWorker' in navigator&&window.isSecureContext) navigator.serviceWorker.register('/install/sw.js',{scope:'/install/'}).catch(()=>{});
})();
