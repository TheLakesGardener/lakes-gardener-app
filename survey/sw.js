// Survey offline worker: keeps the page, sums and libraries on the phone.
const CACHE='survey-v12',CDN='https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/';
const CORE=['./index.html','./survey.js','./levels.js','./topo.js','./flown.json','../supabase/functions/lidar/core.js','../pricing/calc.js','../plants/search.js','../site-pack/lib/supabase.js','../site-pack/lib/dwgview.js','../icon-192.png',CDN+'leaflet.min.js',CDN+'leaflet.min.css'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('survey-')&&k!==CACHE&&k!=='survey-data').map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
// Newest version when there is signal, saved copy when there isn't (or it takes over 5 seconds).
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET'||!(r.url.startsWith(location.origin)||r.url.startsWith(CDN)))return;
 const key=r.mode==='navigate'?'./index.html':r;
 const net=fetch(r).then(x=>{if(x.ok){const c=x.clone();caches.open(CACHE).then(k=>k.put(key,c))}return x}),slow=new Promise(ok=>setTimeout(ok,5000)).then(()=>caches.match(key)).then(c=>c||net);slow.catch(()=>{});
 e.respondWith(Promise.race([net,slow]).catch(()=>caches.match(key)))});
