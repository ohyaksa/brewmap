/* BrewMap-side integration, isolated from 3D timer and original CSV functions. */
(function(){
 'use strict';
 const C=BMTM,S=BMTMStore,$=id=>document.getElementById(id);
 let selected=null,busy=false,saveQueue=Promise.resolve(),tmSaveTimer=null,returning=false;
 const owner=()=>({name:currentUserName,role:isMaster?'MASTER':'GUEST'});
 const signed=()=>$('mainContainer')?.style.display==='block';
 const msg=t=>{if($('tm-status'))$('tm-status').textContent=t;};
 const evalMsg=t=>{if($('tasting-save-status'))$('tasting-save-status').textContent=t;};
 function n(id){const el=$(id),v=el?.value;C.req(v!==undefined&&v!==''&&Number.isFinite(Number(v))&&el.checkValidity(),id+' 입력 확인');return Number(v);}
 function snapshot(){
  C.req(signed()&&wizardState.dripper&&wizardState.bean&&wizardState.recipe&&wizardState.grind,'드리퍼, 원두, 레시피, 분쇄 설정을 먼저 완료하세요.');
  const s=currentBrewSnapshot();Object.assign(s,{dose:n('dose-num'),water:n('water-num'),temp:n('temp-num'),time:n('time-num'),modeKey:currentModeKey,weightIdx:currentWeightIdx,specialEquipment:!!currentBaristaPreset?.requiresSpecialEquipment,grinderName:(window.COFFEE_GRINDERS||[]).find(g=>g.id===s.grinderId)?.name||null});
  if(s.grinderMode==='registered')s.grinderSetting=n('grinder-dial-num');
  s.measuredTDS=s.measuredBeverageMass=s.measuredEY=null;
  return s;
 }
 function showPlan(plan){return plan.stages.map((s,i)=> (i+1)+'. '+s.water_g+'g · '+s.start_s+'~'+s.end_s+'초 · 대기 '+s.wait_s+'초').join('\n');}
 async function start(){
  if(busy)return;busy=true;$('tm-start').disabled=true;
  try{
   C.req(location.protocol!=='file:'&&isSecureContext,'HTTPS 또는 localhost에서 실행해야 저울과 저장소를 사용할 수 있습니다.');
   C.req(!brewRunning&&!$('brewModal').classList.contains('open'),'기존 3D 추출을 종료하고 시작하세요.');
   const old=S.pointer()&&await S.read(S.pointer());if(old?.status==='pending'){msg('진행 중인 저울 세션이 있습니다. 아래 기록에서 계속하거나 폐기하세요.');$('tm-records').open=true;await paint();return;}
   if(old?.result&&old.status==='measured'&&!old.evaluation){msg('이전 측정 결과의 평가를 먼저 확인하세요.');$('tm-records').open=true;await paint();return;}
   const s=snapshot();buildPourStages();const plan=C.makePlan(s,pourStages,Date.now());
   if(!confirm('BrewMap 레시피를 그대로 사용합니다.\n'+s.beanName+' · '+s.dose+'g / '+s.water+'g / '+s.time+'초\n'+showPlan(plan)))return;
   beginNewBrewSession();const record={id:currentBrewSessionId,owner:owner(),snapshot:s,plan,status:'pending',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
   await S.create(record);location.assign('timemore/index.html');
  }catch(e){msg('시작하지 못했습니다: '+e.message);}finally{busy=false;$('tm-start').disabled=false;}
 }
 function restoreControls(s){
  // Restore recipe for context only; original evaluation values restored separately.
  presetLockedFields.clear();currentBaristaPresetId=null;currentBaristaPreset=null;isAllLocked=false;for(const k of Object.keys(lockStates))lockStates[k]=false;
  if($( 'origin-select')&&window.ORIGIN_DB?.[s.origin])$('origin-select').value=s.origin;
  selectDripper(s.dripper,true);wizardState={dripper:true,bean:true,recipe:true,grind:true};
  recipeType=s.recipeType||'general';currentModeKey=s.modeKey||'standard';currentWeightIdx=s.weightIdx??3;currentDripperLabel=s.dripperLabel;
  if(s.baristaPresetId){currentBaristaPreset=(window.BARISTA_PRESETS||[]).find(p=>p.id===s.baristaPresetId)||null;currentBaristaPresetId=currentBaristaPreset?.id??null;}
  for(const [id,v] of Object.entries({dose:s.dose,water:s.water,temp:s.temp,time:s.time})){if($(id+'-num'))$(id+'-num').value=v;if($(id))$(id).value=v;}
  const radio=document.querySelector('input[name="grinder-mode"][value="'+(s.grinderMode==='registered'?'registered':'general')+'"]');if(radio)radio.checked=true;
  if(s.grinderMode==='registered'&&Array.from($('grinder-select').options).some(x=>x.value===s.grinderId)){$('grinder-select').value=s.grinderId;onGrinderChange();$('grinder-dial-num').value=s.grinderSetting;}
  if(s.grinderMode==='general'){const g=[...document.querySelectorAll('input[name="general-grind-level"]')].find(x=>Number(x.value)===s.generalGrindLevel);if(g)g.checked=true;}
  onGrinderModeChange();refreshWizard();for(const [id,v] of Object.entries({dose:s.dose,water:s.water,temp:s.temp,time:s.time})){if($(id+'-num'))$(id+'-num').value=v;if($(id))$(id).value=v;}
 }
 function isOwner(r){return C.equals(r.owner,owner())}
 function metric(tds){if(!selected)return null;const m=C.metrics(selected,tds,$('tm-tds-confirm')?.checked===true);return {...m,withinGoldenCupTDS:m.isMeasured&&m.measuredTDS_percent>=1.15&&m.measuredTDS_percent<=1.35,withinGoldenCupEY:m.isMeasured&&m.calculatedEY_percent>=18&&m.calculatedEY_percent<=22};}
 function fillEval(r){
  const e=r.evaluation||{};for(const k of ['sour','sweet','bitter']){const x=$('flavor-'+k),v=e.ratings?.[k];x.value=v??2.5;x.dataset.rated=v!==null&&v!==undefined?'true':'false';}
  currentOverallRating=e.overall??null;$('tasting-rebrew-intent').value=e.intent||'';$('tasting-personal-note').value=e.note||'';
  const s=C.summary(r);$('measured-tds').value=e.tds??'';$('measured-bev').value=s.beverage??'';$('measured-bev').step='0.1';$('measured-bev').readOnly=true;$('tm-tds-confirm').checked=e.confirmed===true;$('measured-tds').disabled=!s.actual;
  $('tm-tds-confirm').disabled=!s.actual;$('tm-result-summary').textContent=[s.mode==='coffee_real'?'실제 커피 측정':s.mode==='simulation'?'가상 추출 · 실측 아님':s.mode+' · 연구 제외','상태 '+s.status,'G2 '+fmt(s.groundDose)+' g','최초액 '+fmt(s.beverage)+' g','W1 '+fmt(s.water)+' g','C−C1 '+fmt(s.kettle)+' g','대표 물량 '+fmt(s.representative)+' g','D5 '+fmt(s.d5)+' g',s.quality.join(' · ')].join(' | ');
  $('tm-result-summary').classList.toggle('tm-test',!s.actual);$('tm-evaluation-details').textContent=s.actual?'원액 TDS 및 측정기 보정·최초액 계량 조건 확인 후 EY 계산. D5는 최초액에 합산하지 않습니다.':'가상/시험/중단 결과는 실측 관능평가 및 기존 실측 기록으로 저장되지 않습니다.';
  for(const id of ['flavor-sour','flavor-sweet','flavor-bitter','tasting-rebrew-intent','tasting-personal-note'])$(id).disabled=!s.actual;
  $('overall-rating-stars').style.pointerEvents=s.actual?'':'none';$('btn-save-tasting').disabled=!s.actual;
  renderOverallRatingStars();updateFlavorChart();updateDial();
 }
 function fmt(x){return Number.isFinite(x)?x.toFixed(1):'미확인';}
 async function openResult(r){
  if(!isOwner(r)){msg('이 측정 결과의 사용자와 현재 사용자가 일치하지 않습니다.');return;}
  if(selected&&selected.id!==r.id)await closeResult();
  selected=r;S.setPointer(r.id);currentBrewSessionId=r.id;latestTastingRecord=null;tastingSkipped=false;restoreControls(r.snapshot);
  const modal=$('brewModal');modal.classList.add('tm-result-mode','open');$('modal-title').textContent='TIMEMORE 추출 결과';$('modal-subtitle').textContent=r.snapshot.beanName+' · '+r.plan.planned_dose_g+'g / '+r.plan.planned_brew_water_g+'g';
  $('tm-result-summary').hidden=false;$('tm-tds-label').hidden=false;$('tm-evaluation-details').hidden=false;
  fillEval(r);showPostBrewEvaluation();evalMsg(r.evaluation?'저장된 평가를 불러왔습니다.':'측정 원자료 저장 완료 · 평가 입력은 선택');
 }
 const originalSchedule=scheduleTastingAutoSave,originalSave=saveTastingEvaluation,originalSkip=skipTastingEvaluation,originalClose=closeBrewModal,originalPersist=persistTastingEvaluation;
 function evaluation(finalize){
  if(!selected)return;
  const r=selected,s=C.summary(r);if(!s.actual){if(finalize)evalMsg('실제 커피 계량만 관능평가할 수 있습니다.');return;}
  let t=$('measured-tds').value;C.req(t===''||$('measured-tds').checkValidity(),'TDS 입력 범위 확인');
  const confirmed=$('tm-tds-confirm').checked,m=metric(t),previous=r.evaluation;
  return {status:finalize||previous?.status==='completed'?'completed':'draft',tds:t===''?null:Number(t),confirmed,ey:m?.calculatedEY_percent??null,beverage:s.beverage,groundDose:s.groundDose,ratings:getFlavorRatings(),overall:currentOverallRating,intent:$('tasting-rebrew-intent').value,note:$('tasting-personal-note').value,updatedAt:new Date().toISOString()};
 }
 function legacy(r,e){
  // Use existing storage key, preserve all prior rows, reject corrupt data, never save tests.
  if(!C.summary(r).actual)return;
  const old=localStorage.getItem(TASTING_LOG_STORAGE_KEY),rows=old===null?[]:JSON.parse(old);C.req(Array.isArray(rows),'기존 평가 기록 형식 오류');
  const previous=rows.find(x=>x.sessionId===r.id),ss=C.summary(r);
  const rec={...r.snapshot,id:r.id,sessionId:r.id,date:previous?.date||new Date(r.createdAt).toLocaleString('ko-KR'),updatedAt:e.updatedAt,author:r.owner.name,roleCode:r.owner.role,measuredTDS:e.tds,measuredBeverageMass:ss.beverage,measuredEY:e.ey,flavorRatings:e.ratings,overallRating:e.overall,rebrewIntent:e.intent,personalNote:e.note,note:e.note,recordStatus:e.status,timemore:{runId:ss.runId,revision:ss.revision,groundDose:ss.groundDose,source:'ble_scale',initialConfirmed:ss.initialConfirmed,tdsConfirmed:e.confirmed}};
  localStorage.setItem(TASTING_LOG_STORAGE_KEY,JSON.stringify([rec,...rows.filter(x=>x.sessionId!==r.id)]));latestTastingRecord=rec;renderTastingHistorySummary();
 }
 function persist(finalize=false){
  if(!selected)return Promise.resolve(false);
  let e;try{e=evaluation(finalize)}catch(err){evalMsg(err.message);return Promise.resolve(false);}
  if(!e)return Promise.resolve(true);
  const r=selected,o=owner();saveQueue=saveQueue.catch(()=>{}).then(async()=>{const saved=await S.evaluation(r.id,e,o);if(selected?.id===r.id)selected=saved;try{legacy(saved,e);evalMsg('✓ TIMEMORE 평가 '+(e.status==='completed'?'완료':'임시')+' 저장');}catch(err){evalMsg('TIMEMORE 원본 평가 저장 성공 · 기존 평가 보관함 연결 실패: '+err.message);}await paint();return true;}).catch(err=>{evalMsg('평가 저장 실패: '+err.message);return false;});return saveQueue;
 }
 scheduleTastingAutoSave=function(){if(!selected)return originalSchedule();clearTimeout(tmSaveTimer);tmSaveTimer=setTimeout(()=>{tmSaveTimer=null;void persist(false)},450)};
 persistTastingEvaluation=function(finalize=false){if(!selected)return originalPersist(finalize);void persist(finalize);return true;};
 saveTastingEvaluation=function(){if(!selected)return originalSave();clearTimeout(tmSaveTimer);tmSaveTimer=null;void persist(true)};
 skipTastingEvaluation=function(){if(!selected)return originalSkip();void closeResult()};
 async function closeResult(){
  if(!selected)return;
  clearTimeout(tmSaveTimer);tmSaveTimer=null;
  if(C.summary(selected).actual&&!await persist(false)){if(!confirm('평가 저장에 실패했습니다. 계량 원자료는 보존된 상태입니다. 닫을까요?'))return;}
  const modal=$('brewModal');modal.classList.remove('tm-result-mode','open');selected=null;S.setPointer(null);
  $('tm-result-summary').hidden=true;$('tm-tds-label').hidden=true;$('tm-evaluation-details').hidden=true;
  $('measured-bev').step='1';$('measured-bev').readOnly=false;$('measured-tds').disabled=false;for(const id of ['flavor-sour','flavor-sweet','flavor-bitter','tasting-rebrew-intent','tasting-personal-note'])$(id).disabled=false;$('overall-rating-stars').style.pointerEvents='';$('btn-save-tasting').disabled=false;
  beginNewBrewSession();await paint();
 }
 closeBrewModal=function(){if(!selected)return originalClose();void closeResult()};
 function rowButton(label,fn){const b=document.createElement('button');b.type='button';b.className='excel-btn';b.textContent=label;b.onclick=fn;return b}
 async function paint(){
  if(!signed())return;try{
   const rows=(await S.list()).filter(r=>isMaster||isOwner(r)).sort((a,b)=>b.createdAt.localeCompare(a.createdAt)),box=$('tm-sessions');box.replaceChildren();
   for(const r of rows.filter(x=>x.status!=='abandoned').slice(0,60)){
    const line=document.createElement('div');line.className='tm-session';const t=document.createElement('div');t.textContent=(isMaster?r.owner.name+' · ':'')+r.snapshot.beanName+' · '+r.plan.planned_dose_g+'g · '+(r.result?r.result.out.run_mode+' / '+(r.evaluation?.status||r.result.out.run_status):'측정 대기')+' · '+new Date(r.createdAt).toLocaleString('ko-KR');line.append(t);
    if(r.result){if(isOwner(r))line.append(rowButton('결과 · 평가',()=>openResult(r)));else{line.append(rowButton('측정 요약',()=>msg(r.owner.name+' · '+JSON.stringify(C.summary(r)))));}}
    else if(isOwner(r)){line.append(rowButton('측정 화면',()=>{const p=S.pointer();if(p&&p!==r.id){msg('다른 진행 중 세션을 먼저 종료하세요.');return;}S.setPointer(r.id);location.assign('timemore/index.html')}),rowButton('세션 폐기',async()=>{if(!confirm('세션을 폐기합니다. 기존 저울 복구 원자료는 보존합니다.'))return;try{await S.abandon(r.id,owner());if(S.pointer()===r.id)S.setPointer(null);await paint()}catch(e){msg(e.message)}}))}
    box.append(line);
   }
  }catch(e){msg('저울 기록 조회 실패: '+e.message);}
 }
 function download(name,content,type){const u=URL.createObjectURL(new Blob([content],{type})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),2000)}
 async function exportAll(kind){try{const rows=(await S.list()).filter(x=>x.result&&isOwner(x));C.req(rows.length,'저장된 측정 결과 없음');if(kind==='csv')download('BrewMap_TIMEMORE_요약.csv',C.summaryCSV(rows),'text/csv;charset=utf-8');else download('BrewMap_TIMEMORE_백업.zip',TMZip.pack({'sessions.json':JSON.stringify({schema:'brewmap.tm.backup.v1',records:rows}), 'summary.csv':C.summaryCSV(rows),...Object.fromEntries(rows.flatMap(r=>[[r.id+'/output.json',JSON.stringify(r.result.out,null,2)],[r.id+'/raw.json',JSON.stringify(r.result.raw)],[r.id+'/timeseries.csv',r.result.csv]]))}),'application/zip');msg('백업 파일 생성 완료');}catch(e){msg('백업 실패: '+e.message)}}
 async function importBackup(file){try{C.req(file&&file.size<=100*1024*1024,'백업 파일 100MB 이하');const data=TMZip.unpack(await file.arrayBuffer()),doc=JSON.parse(data['sessions.json']);C.req(doc.schema==='brewmap.tm.backup.v1','백업 형식 오류');if(!confirm('현재 사용자 자료만 검증한 뒤 새 기록을 복원합니다.'))return;const n=await S.recover(doc.records,owner());msg('복원 '+n+'건 완료 (기존 동일 자료 유지)');await paint();}catch(e){msg('복원 실패: '+e.message)}}
 async function startup(){
  $('tm-start').onclick=start;$('tm-refresh').onclick=paint;$('tm-csv').onclick=()=>exportAll('csv');$('tm-backup').onclick=()=>exportAll('zip');$('tm-restore').onchange=e=>{void importBackup(e.target.files[0]);e.target.value='';};$('tm-tds-confirm').onchange=()=>{updateDial();scheduleTastingAutoSave()};
  let r=null;try{r=S.pointer()?await S.read(S.pointer()):null;}catch(e){msg('세션 저장소 접근 실패: '+e.message);}
  if(r&&r.owner.role==='GUEST'&&new URLSearchParams(location.search).has('tm')&&(!signed()||!isOwner(r)))completeLogin(false,r.owner.name,false);
  if(signed()){await paint();if(r?.result&&isOwner(r)&&new URLSearchParams(location.search).has('tm')&&!returning){returning=true;await openResult(r);history.replaceState(null,'',location.pathname);}}
 }
 const origLogin=completeLogin;completeLogin=function(...a){const x=origLogin(...a);if($('tm-sessions')){void paint();if(new URLSearchParams(location.search).has('tm')&&!returning){void (async()=>{const id=S.pointer(),r=id&&await S.read(id);if(r?.result&&isOwner(r)&&!returning){returning=true;await openResult(r);history.replaceState(null,'',location.pathname);}})().catch(e=>msg(e.message));}}return x};
 window.BMTMParent={metric,start,openResult,paint,get selected(){return selected;}};
 window.addEventListener('DOMContentLoaded',()=>{void startup().catch(e=>msg(e.message));});
})();
