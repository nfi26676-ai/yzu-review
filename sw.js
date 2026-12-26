const VERSION='shiye-1.1.3';
const FILES=['./','index.html','style.css','content.js','storage.js','app.js','icons.js','campus.webp','app.webmanifest','icon-192.png','icon-512.png'];
const urls=FILES.map(name=>new URL(name,self.registration.scope).href);
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(VERSION).then(cache=>cache.addAll(urls.map(url=>new Request(url,{cache:'reload'}))))
    .then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('shiye-')&&k!==VERSION)
    .map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return;
  const target=new URL(event.request.url);
  target.search='';
  if(!urls.includes(target.href))return;
  event.respondWith(caches.open(VERSION).then(async cache=>(await cache.match(target.href))||fetch(event.request)));
});
