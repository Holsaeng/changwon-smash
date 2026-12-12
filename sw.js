const CACHE='changwon-smash-ee99d960';
const PRECACHE=["./", "./index.html", "./manifest.json", "./icon.svg", "./assets/style.eac1806d.css", "./assets/three.bc138621.min.js", "./assets/app.ee99d960.js", "./assets/title.91517944.woff2", "./assets/Pretendard.f3819283.woff2"];
self.addEventListener('install',e=>{
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(PRECACHE)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
  e.waitUntil(
    caches.keys()
      .then(keys=>Promise.all(keys.filter(k=>k.startsWith('changwon-smash-')&&k!==CACHE).map(k=>caches.delete(k))))
      .then(()=>self.clients.claim())
  );
});
self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET')return;
  const url=new URL(req.url);
  if(url.origin!==self.location.origin)return;
  if(url.pathname.includes('/assets/')){
    e.respondWith(
      caches.match(req).then(hit=>hit||fetch(req).then(res=>{
        if(res&&res.ok){
          const copy=res.clone();
          caches.open(CACHE).then(c=>c.put(req,copy));
        }
        return res;
      }))
    );
    return;
  }
  if(req.mode==='navigate'||url.pathname==='/'||url.pathname.endsWith('/index.html')||url.pathname.endsWith('/og.jpg')||url.pathname.endsWith('/manifest.json')||url.pathname.endsWith('/icon.svg')){
    e.respondWith(
      fetch(req).then(res=>{
        if(res&&res.ok){
          const copy=res.clone();
          caches.open(CACHE).then(c=>c.put(req,copy));
        }
        return res;
      }).catch(()=>caches.match(req).then(hit=>hit||(req.mode==='navigate'?caches.match('./index.html').then(r=>r||caches.match('./')):undefined)))
    );
  }
});
