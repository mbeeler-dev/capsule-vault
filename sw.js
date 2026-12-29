// Capsule Vault service worker: lets the installed app open offline.
// Pages and scripts load from the network first (so updates arrive right away) and fall back to the cache offline.
// It never caches Supabase requests, so account data and private actions always go to the server.
const SHELL='cvm-shell-v3',LIBS='cvm-libs-v1';
const FILES=['/','/index.html','/css/styles.css','/js/app.js','/js/catalog.js','/js/thirdparty.js','/js/lines.js','/js/catalog-images.js','/js/vendor/qrcode.js','/js/config.js','/js/vendor/supabase.js','/css/fonts.css','/manifest.webmanifest','/icons/icon-192.png','/icons/icon-512.png','/icons/favicon-32.png','/icons/apple-touch-icon.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(SHELL).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('cvm-')&&k!==SHELL&&k!==LIBS).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;
  const u=new URL(r.url);
  // /app has its own service worker; leave it alone.
  if(u.origin===location.origin&&u.pathname.startsWith('/app/'))return;
  if(['fonts.googleapis.com','fonts.gstatic.com','cdn.jsdelivr.net'].includes(u.hostname)){
    e.respondWith(caches.open(LIBS).then(async c=>{const hit=await c.match(r);const net=fetch(r).then(res=>{if(res.ok||res.type==='opaque')c.put(r,res.clone());return res}).catch(()=>hit);return hit||net}));return;
  }
  if(u.origin!==location.origin)return;
  e.respondWith(fetch(r).then(res=>{if(res.ok){const cp=res.clone();caches.open(SHELL).then(c=>c.put(r,cp))}return res}).catch(()=>caches.match(r,{ignoreSearch:true}).then(m=>m||(r.mode==='navigate'?caches.match('/index.html'):undefined))));
});
