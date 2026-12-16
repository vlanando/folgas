const C="life-control-v4";
const F=["./","index.html","css/app.css","js/app.js","js/store.js","js/ui.js","js/modules.js","js/insights.js","js/config.js","js/supa.js","js/sync.js","js/auth-ui.js","js/attach.js","js/notify.js","js/ai.js","js/backup.js","js/folgas.js","js/reminders-core.js","dados.json","manifest.webmanifest","icon.svg","icon-180.png","icon-192.png","icon-512.png"];
// Instalação tolerante: um arquivo ausente não impede o resto de ser guardado para uso offline.
self.addEventListener("install",e=>{e.waitUntil(caches.open(C).then(c=>Promise.all(F.map(u=>c.add(u).catch(()=>{})))).then(()=>self.skipWaiting()))});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
// Rede primeiro (sempre a versão mais nova); sem rede ou rede lenta, usa o que está guardado.
// Só arquivos do próprio site: chamadas ao Supabase (outra origem) nunca passam pelo cache.
self.addEventListener("fetch",e=>{
  const r=e.request,u=new URL(r.url),nav=r.mode==="navigate";
  if(r.method!=="GET"||u.origin!==location.origin||(u.search&&!nav))return;
  const net=Promise.race([fetch(r),new Promise((_,no)=>setTimeout(no,4000))]);
  e.respondWith(net.then(n=>{if(n.ok){const c=n.clone();caches.open(C).then(ch=>ch.put(r,c))}return n})
    .catch(()=>caches.match(r,{ignoreSearch:nav}).then(x=>x||(nav?caches.match("index.html"):new Response("",{status:504})))));
});
// Notificações push (enviadas pelo servidor): mostram o aviso mesmo com o app fechado.
self.addEventListener("push",e=>{let d={};try{d=e.data?e.data.json():{}}catch(x){}
  e.waitUntil(self.registration.showNotification(d.title||"LIFE CONTROL",{body:d.body||"",tag:d.key,icon:"icon-192.png",badge:"icon-192.png",data:{tab:d.tab||"home"}}))});
self.addEventListener("notificationclick",e=>{e.notification.close();const tab=(e.notification.data&&e.notification.data.tab)||"home";
  e.waitUntil(clients.matchAll({type:"window",includeUncontrolled:true}).then(l=>{for(const c of l){if("focus"in c){c.postMessage({tab});return c.focus()}}return clients.openWindow("./#"+tab)}))});
