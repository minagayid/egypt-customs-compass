const offlineCopy=new Map([
  ['en','Connect to the internet and reopen the app.'],
  ['ar','اتصل بالإنترنت وافتح التطبيق تاني.'],
  ['fr','Connectez-vous à Internet et rouvrez l’application.'],
  ['es','Conéctate a Internet y vuelve a abrir la aplicación.'],
  ['ru','Подключитесь к интернету и снова откройте приложение.'],
  ['hi','इंटरनेट से जुड़ें और ऐप फिर से खोलें।'],
  ['zh-hans','请连接互联网，然后重新打开应用。'],
  ['de','Stelle eine Internetverbindung her und öffne die App erneut.'],
]);

function offlineResponse(url){
  // The worker cannot read the page’s locale preference. Use only a known explicit URL locale.
  const requested=url.searchParams.get('lang')?.toLowerCase();
  const locale=offlineCopy.has(requested)?requested:'en';
  const lang=locale==='zh-hans'?'zh-Hans':locale;
  const dir=locale==='ar'?'rtl':'ltr';
  return new Response(
    `<!doctype html><html lang="${lang}" dir="${dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Atlas Workbench</title></head><body><main><h1 lang="en" dir="ltr">Atlas Workbench</h1><p>${offlineCopy.get(locale)}</p></main></body></html>`,
    {status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
}

self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.mode!=='navigate'||u.origin!==self.location.origin||!u.pathname.startsWith('/install/'))return;
  e.respondWith(fetch(e.request,{cache:'no-store'}).catch(()=>offlineResponse(u)));
});
