(() => {
  const d=window.ATLAS_INSTALL, base=location.pathname.split('?')[0], k='atlas.install.lang:'+base;
  const p=new URLSearchParams(location.search).get('lang');
  let pref=null;try { pref=localStorage.getItem(k); } catch {}
  const nav=(navigator.language||'en').toLowerCase().split('-')[0];
  const picker=document.querySelector('#atlas-install-language');
  function selectLanguage(requested,persist) {
    const code=(requested||'en').toLowerCase();
    const lang=Object.hasOwn(d.copy,code)?code:'en';
    if(persist) { try { localStorage.setItem(k,lang); } catch {} }
    document.documentElement.lang=lang;document.documentElement.dir=lang==='ar'?'rtl':'ltr';
    document.querySelector('#open').href=d.targets[lang];
    document.querySelectorAll('[data-copy]').forEach(x=>x.textContent=d.copy[lang][Number(x.dataset.copy)]);
    document.querySelectorAll('[data-pref]').forEach(x=>x.textContent=d.prefs[lang][Number(x.dataset.pref)]);
    const scope=document.querySelector('[data-scope]');
    if(scope&&d.scope)scope.textContent=d.scope[lang];
    picker.value=lang;
  }
  // The page's own language comes before the browser's: /ar/install/<project>/ is the
  // Arabic page, and a reader who follows an Arabic label must not land in English
  // because their browser happens to be English.
  const pageLang=(document.documentElement.lang||'en').toLowerCase();
  selectLanguage(p||pref||pageLang||(nav==='zh'?'zh-hans':nav),Boolean(p));
  picker.addEventListener('change',()=>{
    selectLanguage(picker.value,true);
    const url=new URL(location.href);url.searchParams.set('lang',picker.value);
    history.replaceState(null,'',url);
  });
  document.querySelector('#install-prefs').hidden=false;
  const activate=document.querySelector('#prompt');
  let pending=null;
  window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();pending=e;activate.hidden=false;});
  activate.addEventListener('click',async()=>{if(!pending)return;const current=pending;pending=null;activate.hidden=true;try{await current.prompt()}catch{}});
  window.addEventListener('appinstalled',()=>{activate.hidden=true;});
  if('serviceWorker' in navigator&&window.isSecureContext) navigator.serviceWorker.register('/install/sw.js',{scope:'/install/'}).catch(()=>{});
})();
