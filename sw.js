// Abre de inmediato con la copia guardada y busca cambios en segundo plano (para la siguiente vez)
const V='cartera-v6';
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(V).then(c=>c.add(new Request('./',{cache:'reload'}))))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('cartera-')&&x!==V).map(x=>caches.delete(x)))).then(()=>clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  const llave=e.request.mode==='navigate'?'./':e.request;
  const caja=caches.open(V);
  const red=fetch(e.request.url,{cache:'no-cache'}).then(async r=>{if(r.ok)await(await caja).put(llave,r.clone());return r});
  e.waitUntil(red.catch(()=>{}));
  e.respondWith(caja.then(c=>c.match(llave)).then(g=>g||red));
});
