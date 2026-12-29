// Cache only the local UI. Pairing fragments, credentials and actions never enter CacheStorage.
const key='nt9-ui-__VERSION__';
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(key);
 for(const route of ['/','/r6']){
 const r=await fetch(route,{cache:'no-store',redirect:'error'});
 if(!r.ok || !r.headers.get('content-type')?.startsWith('text/html'))throw Error('UI unavailable');
 await cache.put(route,r);
 }
 await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith('nt9-ui-')&&k!==key)await caches.delete(k);
 await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 if(e.request.mode!=='navigate'||u.origin!==location.origin||!['/','/r6','/r6/'].includes(u.pathname)||u.search)return;
 e.respondWith(fetch(e.request,{cache:'no-store'}).catch(async()=> (await caches.open(key)).match(u.pathname==='/'?'/':'/r6')));
});
