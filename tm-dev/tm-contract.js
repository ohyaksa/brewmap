/* BrewMap TIMEMORE integration contract v1; no BLE implementation in this file. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.BMTM=api;})(globalThis,function(){
 'use strict';
 const VERSION='1.656-TM-DEV', clone=x=>JSON.parse(JSON.stringify(x)), near=(a,b,t=.000001)=>Math.abs(a-b)<=t, req=(ok,msg)=>{if(!ok)throw Error(msg)}, positive=x=>typeof x==='number'&&Number.isFinite(x)&&x>0, number=x=>typeof x==='number'&&Number.isFinite(x), val=m=>m?.status==='valid'&&number(m.value)?m.value:null, round1=x=>Math.round(x*10)/10;
 const drippers={bluebottle:'Blue Bottle',hario:'Hario V60',kalita:'Kalita Wave'};
 // Scope is explicit: unverified special equipment and bypass remain 3D-only.
 function makePlan(snapshot,stages,epoch){
  const s=clone(snapshot);req(s&&s.origin&&s.beanName,'원두 선택 필요');req(Object.hasOwn(drippers,s.dripper)&&!s.specialEquipment,'현재 드리퍼는 블루투스 통합 호환 미확인 · 기존 3D 사용');
  req(s.modeKey!=='bypass','바이패스 실측 호환 미확인 · 기존 3D 사용');
  req(positive(s.dose)&&positive(s.water)&&positive(s.temp)&&s.temp<=100,'원두량·물량·온도 확인');
  req(Number.isInteger(s.time)&&s.time>0&&s.time<=3599,'추출시간 확인');req(Number.isSafeInteger(epoch)&&epoch>0,'계획 ID 오류');
  const raw=stages.filter(r=>r.id!=='prep');req(raw.length>=1&&raw.length<=100,'회차 수 확인');
  let next=0,cum=0;
  const out=raw.map((r,i)=>{
   req([r.startSec,r.pourEndSec,r.endSec].every(Number.isInteger)&&r.startSec===next&&r.pourEndSec>r.startSec&&r.endSec>=r.pourEndSec,'기존 레시피 시간 불일치: '+(i+1)+'회차');
   req(number(r.startWater)&&number(r.targetWater)&&near(r.startWater,cum)&&r.targetWater>r.startWater,'기존 레시피 누적 목표량 불일치: '+(i+1)+'회차');
   const water=r.targetWater-r.startWater;req(near(r.addWater,water),'추가 주입량 불일치: '+(i+1)+'회차');
   cum=r.targetWater;next=r.endSec;const bloom=i===0&&(r.id==='bloom'||/뜸/.test(r.name||''));
   return {stage_id:bloom?'B':'P'+(i+1),kind:bloom?'bloom':'pour',water_g:water,start_s:r.startSec,end_s:r.pourEndSec,wait_s:r.endSec-r.pourEndSec,target_flow_g_s:water/(r.pourEndSec-r.startSec),pour_method:r.name||'BrewMap 레시피'};
  });
  req(next===s.time&&near(cum,s.water),'선택 레시피 합계와 마지막 시간이 일치하지 않습니다. 3D 또는 설정 확인.');
  const grinder=s.grinderMode==='registered'?(s.grinderName||s.grinderId||'미확인'):'일반 분쇄도';
  const setting=s.grinderMode==='registered'?String(s.grinderSetting??'미확인'):String(s.generalGrindLevel??'미확인');
  let d=null;if(s.grinderId==='baratza_encore_original'&&Number.isInteger(s.grinderSetting)&&s.grinderSetting>=1&&s.grinderSetting<=40)d=s.grinderSetting;
  if(s.grinderId==='feima_600n'&&(s.grinderSetting===4||s.grinderSetting===5))d=s.grinderSetting===4?14:18;
  const id='BM-PER-'+String(epoch).padStart(4,'0');
  return {schema_version:'1.1',document_type:'brewscale200.input',experiment_id:id,experiment_no:epoch,design_id:id+'-R01',design_revision:1,created_at:new Date(epoch).toISOString(),design_status:'approved',purpose:'BrewScale 직접 입력 · BrewMap 개인 확정 (공식 연구 승인 아님)',compare_experiment_nos:[],beans:[{bean_ref:'brewmap:'+s.origin,name:s.beanName,planned_mass_g:s.dose,purchase_ref:null}],planned_dose_g:s.dose,equipment:{dripper:drippers[s.dripper],grinder,grinder_setting:setting,brewmap_d:d},planned_brew_water_g:s.water,planned_bypass_water_g:0,planned_ratio_water_per_coffee:s.water/s.dose,planned_temperature_c:s.temp,planned_brew_end_s:s.time,stages:out,measurement_requirements:{required:[],optional:[]},controls:['BrewMap 개인 레시피 그대로 사용 · 공식 연구 회차와 무관'],notes:'BrewMap '+VERSION+' / '+s.origin+' / '+(s.recipeType||'general')};
 }
 function equals(a,b){if(a===b)return true;if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;const ak=Object.keys(a).sort(),bk=Object.keys(b).sort();return ak.length===bk.length&&ak.every((k,i)=>k===bk[i]&&equals(a[k],b[k]));}
 function validateResult(plan,r){
  req(r&&r.out&&r.raw&&typeof r.csv==='string','결과 원자료 없음');const o=r.out;
  req(o.schema_version==='1.1'&&['brewscale200.output','brewscale200.coffee_test'].includes(o.document_type),'결과 형식 미지원');
  req(o.design_id===plan.design_id&&o.experiment_id===plan.experiment_id&&equals(plan,o.design_snapshot),'계획/결과 불일치');
  req(typeof o.run_id==='string'&&o.run_id.length>0&&Number.isInteger(o.result_revision)&&o.result_revision>0,'실행 ID/개정번호 오류');
  req(['coffee_real','coffee_test','water_test','simulation'].includes(o.run_mode)&&['completed','partial','aborted'].includes(o.run_status),'실행 모드/상태 오류');
  req(o.measurements&&o.derived&&o.actual_conditions&&Array.isArray(o.quality_notes)&&Array.isArray(r.raw.samples),'계량 원본/품질 누락');
  req(!r.raw.session||r.raw.session.run_id===o.run_id,'원자료 실행 불일치');return o;
 }
 function mergeResult(record,result){
  const o=validateResult(record.plan,result);if(record.result){
   const prev=record.result.out;req(prev.run_id===o.run_id,'다른 실행 결과 병합 금지');req(o.result_revision>=prev.result_revision,'이전 결과로 덮어쓰기 금지');
   if(o.result_revision===prev.result_revision){req(equals(record.result,result),'같은 개정번호의 내용 충돌');return record;}
  }else req(!['abandoned','evaluated'].includes(record.status),'종료된 세션');
  return {...record,result:clone(result),status:'measured',updatedAt:new Date().toISOString()};
 }
 function summary(r){
  const o=r.result.out,m=o.measurements,c=o.actual_conditions,d=o.derived,actual=o.run_mode==='coffee_real'&&o.run_status!=='aborted'&&r.result.raw?.session?.mode==='ble';
  const dose=val(m.dose_g),a=val(m.a_g),a1=val(m.a1_g);
  // Derivation is conditional on original engine's confirmation. Do not use raw_value.
  const beverage=number(d.initial_beverage_g)&&d.initial_beverage_g>0&&a!==null&&a1!==null&&near(d.initial_beverage_g,a1-a,.11)&&c.same_abc_configuration==='confirmed'?round1(d.initial_beverage_g):null;
  // G1-only is not actual ground dose; source must be explicitly known.
  const native=r.result.raw?.doseInfo||{};const ground=actual&&positive(dose)&&native.g2Valid===true&&number(native.g2)&&near(dose,native.g2,.11)?dose:null;
  return {runId:o.run_id,revision:o.result_revision,mode:o.run_mode,status:o.run_status,actual,groundDose:ground,beverage:actual?beverage:null,reportedDose:dose,reportedBeverage:beverage,water:val(m.scale_net_water_g),kettle:number(d.kettle_delta_g)?d.kettle_delta_g:null,representative:number(d.representative_brew_water_g)?d.representative_brew_water_g:null,d5:val(m.d5_g),quality:[...(d.quality_flags||[])],initialConfirmed:r.result.raw?.initialConfirmed===true};
 }
 function metrics(record,tds,confirmed){
  const s=summary(record);const n=typeof tds==='string'&&tds.trim()!==''?Number(tds):tds;
  const eligible=s.actual&&s.initialConfirmed&&confirmed===true&&positive(s.groundDose)&&positive(s.beverage)&&positive(n)&&n<=5;
  return {isMeasured:!!eligible,calculatedEY_percent:eligible?Math.round(n*s.beverage/s.groundDose*100)/100:null,measuredTDS_percent:eligible?n:null,measuredBeverageMassG:eligible?s.beverage:null,statusText:eligible?'TIMEMORE 실측':'실측 조건 미확인'};
 }
 const HEAD=['sessionId','runId','resultRevision','mode','runStatus','groundDose_g','initialBeverage_g','W1_g','C_C1_g','representativeWater_g','D5_g','TDS_pct','EY_pct','evaluationStatus'];
 const csvCell=x=>'"'+String(x??'').replace(/"/g,'""')+'"';
 function summaryCSV(records){return '\uFEFF'+[HEAD.join(','),...records.filter(x=>x.result).map(x=>{const s=summary(x),e=x.evaluation||{};return [x.id,s.runId,s.revision,s.mode,s.status,s.groundDose,s.beverage,s.actual?s.water:null,s.actual?s.kettle:null,s.actual?s.representative:null,s.actual?s.d5:null,e.tds,e.ey,e.status].map(csvCell).join(',')})].join('\r\n');}
 return {VERSION,clone,req,makePlan,equals,validateResult,mergeResult,summary,metrics,summaryCSV};
});
