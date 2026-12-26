const C='tahdeer-v22', FILES=['./','index.html','manifest.json','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(clients.claim()));
// الشبكة أولاً لتصل التحديثات، والنسخة المحفوظة عند انقطاع الإنترنت
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||e.request.url.endsWith('.user.js'))return;
  e.respondWith(fetch(e.request).then(r=>{if(r.ok){const k=r.clone();caches.open(C).then(c=>c.put(e.request,k))}return r}).catch(()=>caches.match(e.request)));
});
