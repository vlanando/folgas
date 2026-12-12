const C="tck-folgas-v2";
const F=["./","index.html","dados.json","manifest.webmanifest","icon.svg","icon-192.png","icon-512.png"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(F)).then(()=>self.skipWaiting()))});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener("fetch",e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=="GET"||u.origin!==location.origin||u.search)return;
  e.respondWith(fetch(e.request).then(n=>{const c=n.clone();caches.open(C).then(ch=>ch.put(e.request,c));return n}).catch(()=>caches.match(e.request).then(r=>r||caches.match("index.html"))));
});
