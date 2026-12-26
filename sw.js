const VERSION='shiye-1.1.4';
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
self.addEventListener('message',event=>{
  if(event.data?.type==='SHIYE_VERSION'&&event.ports?.[0])event.ports[0].postMessage({version:VERSION});
});
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return;
  const target=new URL(event.request.url);
  target.search='';
  if(!urls.includes(target.href))return;
  event.respondWith((async()=>{
    const cache=await caches.open(VERSION);
    // Prefer online resources rather than keeping a published version indefinitely.
    try{
      const response=await fetch(new Request(event.request,{cache:'no-cache'}));
      if(response.ok){await cache.put(target.href,response.clone());return response;}
      const saved=await cache.match(target.href);
      return saved||response;
    }catch(error){
      const saved=await cache.match(target.href);
      if(saved)return saved;
      throw error;
    }
  })());
});
