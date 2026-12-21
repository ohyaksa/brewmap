(function(){
 const status=document.getElementById('offlineStatus');if(document.getElementById('pwaInstall'))document.getElementById('pwaInstall').hidden=true;
 if(!isSecureContext||!navigator.serviceWorker){if(status)status.textContent='HTTPS/localhost 필요 · 오프라인 준비 안 됨';return}
 const here=new URL(location.href);const base=new URL(/\/timemore\/(?:index\.html)?$/.test(here.pathname)?'../':'./',here);
 const check=()=>{if(!status)return;const c=navigator.serviceWorker.controller;if(!c){status.textContent='통합 앱 오프라인 준비 중';return}const ch=new MessageChannel();ch.port1.onmessage=e=>{status.textContent=e.data?.complete===true?'BrewMap 통합 오프라인 준비 완료':'오프라인 준비 중';ch.port1.close()};c.postMessage({type:'BREWMAP_TM_OFFLINE_STATUS'},[ch.port2])};
 navigator.serviceWorker.register(new URL('sw.js',base),{scope:base.pathname,updateViaCache:'none'}).then(()=>check()).catch(e=>{if(status)status.textContent='오프라인 준비 실패: '+e.message});navigator.serviceWorker.addEventListener('controllerchange',check);
})();
