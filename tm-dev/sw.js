// BrewScale 200 PWA: scope-isolated, verified atomic release; no forced activation.
const VERSION='1.656-TM-DEV';
const PREFIX='brewmap-tm-pwa:'+self.registration.scope+':';
const CACHE=PREFIX+VERSION+':5e698702db14';
const ASSETS={"assets/apple-touch-icon.png": "d5b1f2c619ad697491d75bc3eba22c4022b6bf64bbc4977fe7ffca0b9370f14d", "assets/dripper_bluebottle_128.png": "7587b2b015531b0210d8a57073093732c314c8577b7997e4d05d8921e9f63f37", "assets/dripper_hario_v60_128.png": "00cbeae6acf5e33e59f2b6219d7c73905cc6bce00e8aca142dd7afd3e2ac28d5", "assets/dripper_kalita_glass_128.png": "c45dab9a6972a28aa7975d719a1ad25cf6c418e400d50f58ef90ef5e338d49ab", "assets/favicon-32.png": "af967de8ce0992f9b1d562d55c0802d4a3e3370466a6a64dc359f28565694f11", "assets/icon-192.png": "0b357be66d1fa224063ea5a0e221945eb1ae1a5b9f30dd25ed0e49fb1a8488e7", "assets/icon-512.png": "ced1ed38770f025923fddbd744e48d45170850eceb5f64bbc5d9d81eae43b5cc", "assets/icon_app_128.png": "623baeeef1e74047ec5280a36301ea2ff157faf1825ad968e0a447f2aa154cec", "assets/kakao_share_1200x630.png": "368742ab908f041e4e4ce215194603bdfcd6ff469dc20643c8dbd04748bde45d", "assets/site.webmanifest": "bb3b60c8933c2dd2ac1f2b3e53235ad2b3fd099bc6c036aab798649ec04b2ad7", "brew_engine.js": "3f3ea791d76d180771258ff873c0500b389155a633008b7fbb23a615e72545a5", "coffee_recipes.js": "a7bae42cedec499e0c799517af919963a81db1eb3d3c5deeb0c39fbf5f0b2269", "help.html": "beaee4bc0f75dfa39e46a713d6fcb6aa7c964f55f1a8b88b09f2f9df8095cce2", "index.html": "c01b052d081d3d85fb6fa426874bdb7b0ac086760f2d9efcdb9e9f07dad6a3bf", "timemore/icon-192.png": "0b357be66d1fa224063ea5a0e221945eb1ae1a5b9f30dd25ed0e49fb1a8488e7", "timemore/icon-512.png": "ced1ed38770f025923fddbd744e48d45170850eceb5f64bbc5d9d81eae43b5cc", "timemore/index.html": "e01f59a9b5a86172aa6b25f4caa79e4d6876593fa880eec4351104df3051ed03", "timemore/tm-child.js": "d58e7ddc378bcd7a2f738e6383c66fe91ae4e3121875e782e8eaa82dc385134c", "tm-contract.js": "d6f96eecf9812a76b8f9e2ae884842cc76f43441d20def541942ebd19d0d1076", "tm-offline.js": "b81e2eb3557702178daeb11d456431b317ad5cee25129392328d99dff7b4e743", "tm-parent.js": "b44a701a1c32770027cbef14d7fdb206c17d98245e05a2b4824e4d452586487a", "tm-store.js": "c073346717e0421f5226ab788be40f312b6d0f67bad84f979048be719a476785", "tm-zip.js": "ee0b6ef22db5dc58d0ebfa05f3f383c69bb209f5dba5d8aeedcdba204e02216e"};
const url=f=>new URL(f,self.registration.scope).href;
const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const items=await Promise.all(Object.entries(ASSETS).map(async ([f,expected])=>{
 const res=await fetch(url(f),{cache:'no-store',credentials:'same-origin'});
 if(!res.ok||res.redirected||hex(await crypto.subtle.digest('SHA-256',await res.clone().arrayBuffer()))!==expected)throw Error('Release mismatch: '+f);
 return [url(f),res];}));
 const c=await caches.open(CACHE);try{await Promise.all(items.map(([u,r])=>c.put(u,r)));}catch(e){await caches.delete(CACHE);throw e;}
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith(PREFIX)&&k!==CACHE)await caches.delete(k);
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const r=event.request;if(r.method!=='GET')return;
 const u=new URL(r.url),scope=new URL(self.registration.scope);if(u.origin!==scope.origin||!u.pathname.startsWith(scope.pathname))return;
 const path=u.pathname.slice(scope.pathname.length);const f=r.mode==='navigate'&&(path===''||path==='index.html')?'index.html':r.mode==='navigate'&&path==='timemore/'?'timemore/index.html':Object.hasOwn(ASSETS,path)?path:null;
 if(!f)return;
 event.respondWith((async()=>{const c=await caches.open(CACHE),hit=await c.match(url(f));if(hit)return hit;
 // Do not mix versions if the cache was evicted. Recover only this release's verified bytes.
 try{const res=await fetch(url(f),{cache:'no-store',credentials:'same-origin'});if(!res.ok||res.redirected||hex(await crypto.subtle.digest('SHA-256',await res.clone().arrayBuffer()))!==ASSETS[f])throw Error('release mismatch');await c.put(url(f),res.clone());return res;}catch{return new Response('BrewMap TIMEMORE 오프라인 파일이 없습니다. 인터넷 연결 후 모든 앱 창을 닫고 다시 열어 주세요.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});}})());
});
self.addEventListener('message',event=>{if(event.data?.type!=='BREWMAP_TM_OFFLINE_STATUS'||!event.ports[0])return;event.waitUntil((async()=>{const c=await caches.open(CACHE);const complete=(await Promise.all(Object.keys(ASSETS).map(f=>c.match(url(f))))).every(Boolean);event.ports[0].postMessage({version:VERSION,complete});})());});
