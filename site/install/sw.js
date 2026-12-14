self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.mode!=='navigate'||u.origin!==self.location.origin||!u.pathname.startsWith('/install/'))return;
  e.respondWith(fetch(e.request,{cache:'no-store'}).catch(()=>new Response(
    '<!doctype html><meta name="viewport" content="width=device-width"><title>Atlas Workbench</title><main><h1>Atlas Workbench</h1><p>Connect to the internet and reopen the app. اتصل بالإنترنت وافتح التطبيق تاني.</p></main>',
    {status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}})));
});
