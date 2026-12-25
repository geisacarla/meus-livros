// Guarda o app e as capas para funcionar sem internet. Os dados ficam no IndexedDB, não aqui.
const APP='app-v2',CAPAS='capas-v1';
const ARQ=['./','sync.js','manifest.webmanifest','icone-180.png','icone-192.png','fontes/literata.woff2','fontes/atkinson-400.woff2','fontes/atkinson-700.woff2'];
self.addEventListener('install',e=>e.waitUntil(caches.open(APP).then(c=>c.addAll(ARQ)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n!==APP&&n!==CAPAS).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const r=e.request,u=new URL(r.url);if(r.method!=='GET')return;
  if(u.origin===location.origin)e.respondWith(caches.open(APP).then(async c=>{
    try{const x=await fetch(r);if(x.ok)c.put(r,x.clone());return x}
    catch(err){const g=await c.match(r)||(r.mode==='navigate'&&await c.match('./'));if(g)return g;throw err}}));
  else if(r.destination==='image')e.respondWith(caches.open(CAPAS).then(async c=>{
    const g=await c.match(r);if(g)return g;const x=await fetch(r);if(x.ok||x.type==='opaque')c.put(r,x.clone()).catch(()=>{});return x}));
});
