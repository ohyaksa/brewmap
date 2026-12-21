/* Bridge loaded after the complete preserved BrewScale runtime. */
(function(){
 'use strict';
 const C=BMTM,S=BMTMStore;let ticket=null,saving=false,saved=false,booting=true;
 const root=document.createElement('div');root.id='bmTmBridge';root.style.cssText='position:relative;z-index:1;background:#e8f3ed;color:#174d37;border:1px solid #8dbfa7;border-radius:12px;padding:10px;margin:8px auto;max-width:680px;box-sizing:border-box';
 const title=document.createElement('strong');title.textContent='BrewMap · TIMEMORE 저울 연동';const st=document.createElement('p');st.setAttribute('role','status');st.textContent='BrewMap 레시피 확인 중…';const back=document.createElement('button');back.textContent='BrewMap으로 돌아가기';back.type='button';const save=document.createElement('button');save.textContent='계량 결과 저장 · BrewMap 평가로';save.type='button';save.hidden=true;root.append(title,st,back,save);document.body.prepend(root);
 const style=document.createElement('style');style.textContent='body.focusdash #bmTmBridge{display:none!important} body.tm-bridge-blocked > *:not(#bmTmBridge):not(script):not(style){display:none!important} #bmTmBridge button{margin:4px;min-height:42px} #bmTmBridge .tm-notice{white-space:pre-line;} #tmResultBridge{padding:8px;background:#e8f3ed;color:#174d37;border-radius:10px;margin:8px 0;} #tmResultBridge button{width:100%;min-height:48px} body.tm-embedded #pTasteFold,body.tm-embedded #beginnerNew,body.tm-embedded #beginnerExport,body.tm-embedded #exBypass,body.tm-embedded #home828{display:none!important}';document.head.append(style);
 document.body.classList.add('tm-bridge-blocked','tm-embedded');
 const resultBox=document.createElement('div');resultBox.id='tmResultBridge';const rs=document.createElement('p');rs.textContent='계량과 확인 항목을 완료한 뒤 BrewMap으로 결과를 전달합니다. TDS와 맛 평가는 BrewMap에서 한 번만 입력합니다.';const resultBtn=document.createElement('button');resultBtn.textContent='계량 결과 저장하고 돌아가기';resultBtn.className='primary';resultBtn.type='button';const fallback=document.createElement('button');fallback.type='button';fallback.textContent='비상 원자료 JSON 저장';resultBox.append(rs,resultBtn,fallback);$('pCalc').after(resultBox);resultBox.hidden=true;
 const notice=t=>{st.textContent=t;rs.textContent=t;};const leave=()=>location.assign('../index.html?tm=return');
 back.onclick=async()=>{if(active||prep77||connecting||saving){notice('추출·연결·저장 중에는 화면을 닫을 수 없습니다. 안전하게 종료하세요.');return}
  if(session?.ended&&!saved){notice('추출 후 계량이 끝나면 결과 저장 버튼을 사용하세요.');return}
  if(!booting&&ticket&&!saved&&hasWork723()){if(!confirm('중단 상태로 돌아갑니다. 복구 원자료를 임시 저장합니다. 자동 재개는 하지 않습니다.'))return;checkpoint723('BrewMap 복귀 · 중단',true);await flush723();try{const expected=capture723('복구 확인'),rows=await checkpoints(ticket.plan);C.req(rows.some(x=>x.id===expected.id&&x.saved_at&&signature723(x)===signature723(expected)),'최신 복구 원자료가 아직 저장되지 않았습니다. 잠시 후 다시 시도 또는 복구 JSON을 저장하세요.');}catch(e){notice(e.message);return;}}
  leave();};
 // Original result must remain intact (including original CSV checksum).
 async function submit(){
  if(saving||saved)return;
  try{
   C.req(ticket&&!active&&session?.ended&&beginnerStep===4,'추출 후 계량 단계를 완료하세요.');
   if(!skip817('D5')&&['목표 시간 도달','사용자 종료'].includes(session.reason))C.req(exEndD5,'D5 예정 수집 완료를 기다리거나 원본 옵션에서 생략하세요.');
   saving=true;save.disabled=resultBtn.disabled=true;notice('계량 원자료 검증 및 기기 저장 중…');
   const r=await exOutput();const gd=grind77.g2;const dp=effective817();
   const payload=C.clone({out:r.out,txt:r.txt,csv:r.csv,csvName:r.csvName,raw:{session,samples,detector:detector?.snapshot()??null,grind:grind77,d5Pair:dPair77,measurementSources:pSources,zeroHistory:zeroHistory718,events:events723,diagnostics,actualConditions:r.out.actual_conditions,doseInfo:{selectedSource:dp.source,g2:gd?.value??null,g2Valid:!!gd&&dp.source==='G2'&&gd.source==='ble'},initialConfirmed:$('exInitial').checked,checkpoint:capture723('BrewMap 결과 전달')}});
   await S.saveResult(ticket.id,payload);saved=true;notice('✓ 해시 및 세션 검증 · 원자료 저장 완료');
   try{if(device&&!active)manualDisconnect();}catch{}
   leave();
  }catch(e){notice('저장하지 못했습니다: '+e.message+' · 원본 측정값은 보존됩니다.');}
  finally{saving=false;save.disabled=resultBtn.disabled=false;}
 }
 save.onclick=resultBtn.onclick=submit;fallback.onclick=async()=>{try{const r=await exOutput();const checkpoint=capture723('비상 보존');exDownload('BrewMap_TM_emergency_'+ticket.id+'.json',JSON.stringify({output:r.out,csv:r.csv,checkpoint},null,2),'application/json');notice('비상 JSON 파일 생성 · 기기 세션 저장은 별도 확인');}catch(e){notice(e.message)}};
 function paintBridge(){if(!ticket||booting)return;const ready=!active&&!!session?.ended&&beginnerStep===4;resultBox.hidden=!ready;save.hidden=!ready;back.disabled=active||!!prep77||connecting||saving;if(beginnerStep===1)$('beginnerPrev').hidden=true; if(ready){$('pTasteFold').hidden=true;$('pTasteFold').style.display='none';$('exBypass').closest('label').hidden=true;}}
 const oldPaint=pPaint;pPaint=function(...args){const r=oldPaint(...args);paintBridge();return r};
 const oldShow=beginnerShow;beginnerShow=function(...args){const r=oldShow(...args);paintBridge();return r};
 // Read existing recovery snapshots without turning them into official results.
 async function checkpoints(plan){
  const d=await open723();try{return await new Promise((resolve,reject)=>{const q=d.transaction('checkpoints','readonly').objectStore('checkpoints').getAll();q.onsuccess=()=>resolve(q.result.filter(x=>x.design_id===plan.design_id));q.onerror=()=>reject(q.error);});}finally{d.close();}
 }
 function recoverNotice(rows){
  notice('이 세션의 중단 기록 '+rows.length+'건이 있습니다. 원자료를 내려받고 BrewMap으로 돌아가세요. 기존 실행을 자동 재개하거나 공식 결과로 변환하지 않습니다.');
  const b=document.createElement('button');b.textContent='중단 복구 JSON 저장';b.onclick=()=>exDownload('BrewMap_TM_recovery_'+ticket.id+'.json',JSON.stringify(rows,null,2),'application/json');root.append(b);
 }
 async function boot(){
  try{
   const id=S.pointer();C.req(id,'BrewMap의 저울 측정 버튼에서 진입하세요.');
   ticket=await S.read(id);C.req(ticket&&ticket.status==='pending','대기 중인 BrewMap 측정 세션이 아닙니다.');
   verifyDesign(ticket.plan);
   const recovery=await checkpoints(ticket.plan);
   if(recovery.length){booting=false;recoverNotice(recovery);return;}
   // Reset initial plan only by official Exchange entry point. No separate input or catalog exposed.
   exLoad(C.clone(ticket.plan));const loadBound=exLoad;exLoad=function(d){C.req(C.equals(d,ticket.plan),'BrewMap의 확정 계획만 사용합니다.');return loadBound(d);};window.onInput828?.(ticket.plan);$('exLayout').value='full_assembly';
   // Personal plan is not research approval. Explicit actual equipment confirmation remains user-controlled.
   beginnerStep=1;beginnerShow(true);document.body.classList.remove('tm-bridge-blocked');booting=false;notice(ticket.snapshot.beanName+' · '+ticket.plan.planned_dose_g+'g / '+ticket.plan.planned_brew_water_g+'g · '+ticket.plan.planned_brew_end_s+'초 · BrewMap 개인 계획');paintBridge();
  }catch(e){booting=false;notice('진입 차단: '+e.message);}
 }
 // Refuse a duplicated tab to prevent two independent measurement engines for one session.
 if(navigator.locks&&S.pointer())navigator.locks.request('bm-tm-run:'+S.pointer(),{ifAvailable:true},async lock=>{if(!lock){booting=false;notice('다른 탭에 동일한 측정 세션이 열려 있습니다.');return;}await boot();await new Promise(resolve=>window.addEventListener('pagehide',resolve,{once:true}));}).catch(e=>notice(e.message));
 else{booting=false;notice('측정 세션 잠금 또는 진입 정보가 없습니다. 지원되는 HTTPS/localhost Chromium 브라우저에서 BrewMap으로 진입하세요.');}
 window.addEventListener('beforeunload',e=>{if(active||prep77||saving||session?.ended&&!saved){e.preventDefault();e.returnValue='';}});
})();
