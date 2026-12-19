// The workspace owns the session. A closed or signed-out HQ tab can no longer serve artwork.
const scope=new URL(self.registration.scope);
const hqPath=new URL('../',scope).pathname;
const backend=scope.pathname.startsWith('/staging/')?'https://blq-hq-posters-staging.blq-ireland-2b5.workers.dev':'https://blq-hq-posters.blq-ireland-2b5.workers.dev';
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
function sessionFrom(client,channel){
 return new Promise(resolve=>{
  const pipe=new MessageChannel();
  const finish=value=>{clearTimeout(timer);pipe.port1.close();resolve(value);};
  const timer=setTimeout(()=>finish(null),8000);
  pipe.port1.onmessage=e=>finish(e.data?.token||null);
  client.postMessage({type:'hq-poster-session',channel},[pipe.port2]);
 });
}
const pending=new Map();
function session(channel){
 if(!pending.has(channel))pending.set(channel,(async()=>{
  const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const parents=clients.filter(client=>new URL(client.url).pathname===hqPath);
  const responses=await Promise.all(parents.map(parent=>sessionFrom(parent,channel)));
  return responses.find(Boolean);
 })().finally(()=>pending.delete(channel)));
 return pending.get(channel);
}
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 if(url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname))return;
 const match=url.pathname.slice(scope.pathname.length).match(/^([a-f0-9-]{36})\/(poster-lab|assets)\/(.+)$/);
 if(!match)return;
 event.respondWith((async()=>{
  const token=await session(match[1]);
  if(!token)return new Response('Open Poster Lab from your signed-in HQ admin view.',{status:403});
  const upstream=await fetch(backend+'/'+match[2]+'/'+match[3]+url.search,{
   headers:{Authorization:'Bearer '+token},cache:'no-store',credentials:'omit',redirect:'error',
  });
  return new Response(upstream.body,{status:upstream.status,headers:{
   'Content-Type':upstream.headers.get('Content-Type')||'application/octet-stream',
   'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',
  }});
 })().catch(()=>new Response('Poster Lab is unavailable.',{status:503})));
});
