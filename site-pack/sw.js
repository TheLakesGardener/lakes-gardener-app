// Site Pack offline worker: keeps the app, the DWG reader and PDF reader on the phone.
// Drawings, pins and edits live in IndexedDB on the device, so everything opens with no signal.
const CACHE='sitepack-v2';
const CORE=['./','./index.html','./manifest.webmanifest','./lib/dwgview.js','./lib/supabase.js','./lib/dist/libredwg-web.js','./lib/wasm/libredwg-web.js','./lib/wasm/libredwg-web.wasm',
 './lib/pdfjs/pdf.min.js','./lib/pdfjs/pdf.worker.min.js'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('sitepack-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const req=e.request;if(req.method!=='GET')return;
 const url=new URL(req.url);const ok=url.origin===location.origin||/cdnjs\.cloudflare\.com|fonts\.(googleapis|gstatic)\.com/.test(url.host);if(!ok)return;
 if(req.mode==='navigate'){ // newest page when online, cached page when offline
  e.respondWith(fetch(req).then(r=>{const c=r.clone();caches.open(CACHE).then(x=>x.put('./index.html',c));return r}).catch(()=>caches.match('./index.html')));return}
 e.respondWith(caches.match(req).then(hit=>hit||fetch(req).then(r=>{if(r.ok||r.type==='opaque'){const c=r.clone();caches.open(CACHE).then(x=>x.put(req,c))}return r})));
});
