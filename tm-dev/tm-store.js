/* Isolated bridge store; old BrewMap/BrewScale storage keys are not used. */
(function(){
 const C=globalThis.BMTM, DB='brewmap.timemore.bridge.v1:'+location.pathname.replace(/(?:timemore\/)?(?:index\.html)?$/,'');
 const KEY='brewmap.tm.session.v1:'+DB, STORE='sessions';
 let dbp;
 function open(){if(!dbp)dbp=new Promise((resolve,reject)=>{const req=indexedDB.open(DB,1);req.onupgradeneeded=()=>req.result.createObjectStore(STORE,{keyPath:'id'});req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('다른 BrewMap 창을 닫으세요.'));req.onsuccess=()=>{const d=req.result;d.onversionchange=()=>{d.close();dbp=null;};resolve(d);};}).catch(e=>{dbp=null;throw e});return dbp}
 async function read(id){const d=await open();return new Promise((resolve,reject)=>{const t=d.transaction(STORE,'readonly'),q=t.objectStore(STORE).get(id);q.onsuccess=()=>resolve(q.result||null);q.onerror=()=>reject(q.error);});}
 async function list(){const d=await open();return new Promise((resolve,reject)=>{const q=d.transaction(STORE,'readonly').objectStore(STORE).getAll();q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});}
 async function transact(id,fn){const d=await open();return new Promise((resolve,reject)=>{const t=d.transaction(STORE,'readwrite'),s=t.objectStore(STORE),q=s.get(id);let result,error;t.oncomplete=()=>resolve(result);t.onabort=t.onerror=()=>reject(error||t.error||Error('저장 실패'));q.onsuccess=()=>{try{result=fn(q.result||null);s.put(result);}catch(e){error=e;t.abort();}};});}
 function pointer(){return sessionStorage.getItem(KEY)}
 function setPointer(id){id?sessionStorage.setItem(KEY,id):sessionStorage.removeItem(KEY);}
 async function create(r){C.req(r.id&&r.plan&&r.snapshot&&r.owner&&r.status==='pending','세션 형식 오류');await transact(r.id,old=>{C.req(!old,'세션 ID 중복');return C.clone(r);});setPointer(r.id);return r;}
 async function verifySeries(result){const ts=result.out.timeseries;if(!ts){C.req(!result.csv||result.csv.split(/\r?\n/).length<=2,'시계열 해시 없음');return}C.req(crypto.subtle,'보안 접속 필요');const h=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(result.csv))),x=>x.toString(16).padStart(2,'0')).join('');C.req(h===ts.sha256,'시계열 SHA-256 불일치');}
 async function saveResult(id,result){await verifySeries(result);return transact(id,r=>{C.req(r,'세션 없음');return C.mergeResult(r,result);});}
 async function evaluation(id,e,owner){return transact(id,r=>{C.req(r?.result&&C.equals(owner,r.owner),'저장 대상/사용자 불일치');return {...r,evaluation:C.clone(e),status:e.status==='completed'?'evaluated':'measured',updatedAt:new Date().toISOString()};});}
 async function abandon(id,owner){return transact(id,r=>{C.req(r&&!r.result&&C.equals(owner,r.owner),'결과가 있는 세션은 폐기할 수 없습니다');return {...r,status:'abandoned',updatedAt:new Date().toISOString()};});}
 async function recover(records,owner){
  C.req(Array.isArray(records)&&records.length<=500,'복원 자료 형식/수량 오류');const seen=new Set();
  for(const r of records){C.req(r&&r.id&&r.plan&&r.snapshot&&C.equals(r.owner,owner)&&r.result&&!seen.has(r.id),'복원 사용자/세션/결과 오류');seen.add(r.id);C.validateResult(r.plan,r.result);await verifySeries(r.result);}
  const d=await open();return new Promise((resolve,reject)=>{const t=d.transaction(STORE,'readwrite'),s=t.objectStore(STORE);let n=0,err;t.onabort=t.onerror=()=>reject(err||t.error||Error('복원 실패'));t.oncomplete=()=>resolve(n);
   for(const r of records){const q=s.get(r.id);q.onsuccess=()=>{try{if(q.result){C.req(C.equals(q.result,r),'기존 세션과 충돌: '+r.id);return;}s.add(C.clone(r));n++;}catch(e){err=e;t.abort();}};}
  });
 }
 globalThis.BMTMStore={open,read,list,create,pointer,setPointer,saveResult,evaluation,abandon,recover,verifySeries};
})();
