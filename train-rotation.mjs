import {TRAIN_PENALTY_START,dayIndex,dayLimits,vsBand} from './vs-daily-limits.mjs?v=1';
import {inScoreService} from './score-service.mjs?v=1';
import {isGoldenHammer} from './train-schedule.mjs?v=golden-hammer-1';
import {inLeadershipRotation} from './train-awards-plan.mjs?v=rotation-vip-1';
const dayAfter=(week,day)=>new Date(Date.parse(week+'T00:00:00Z')+day*86400000).toISOString().slice(0,10);
export function withDefaultVips(rows,defaultVip,enabled=true){
 return rows.map(row=>enabled&&!Object.hasOwn(row,'vipPlayerKey')?{...row,vipPlayerKey:defaultVip||'',vipName:null}:{...row});
}
export {TRAIN_PENALTY_START};
// A penalty is a queue event, never a ride or an attendance record.
// The second eligible server date triggers the flag. Re-importing a date
// replaces its value and can never turn one over-cap day into two.
export function holdOverCandidate(mode,week,profile,date,today='9999-12-31',limits){
 if(!['hold','conserve'].includes(mode)||!week||week<TRAIN_PENALTY_START||date<week||date>dayAfter(week,5)||date>today)return false;
 const score=profile.daily?.vs?.days?.[date];
 return vsBand(score,dayLimits(mode,limits,dayIndex(date)))==='over'&&inScoreService(profile,date,{score});
}
export function holdOverDates(mode,week,profile,today='9999-12-31',protection,limits){
 if(!['hold','conserve'].includes(mode)||!week||week<TRAIN_PENALTY_START)return [];
 const dates=[0,1,2,3,4,5].map(day=>dayAfter(week,day)).filter(date=>
  !protection?.get(date)?.protected&&holdOverCandidate(mode,week,profile,date,today,limits));
 return dates.length>=2?dates:[];
}
const regular=r=>Number(r.slot)===2&&!isGoldenHammer(r)&&r.trainType!=='purchased'&&r.playerKey&&['scheduled','completed','recorded'].includes(r.status);
const sameMember=(a,b)=>String(a.playerKey)===String(b.playerKey);
// A stale, single-day response must never advance the queue.
export const qualifiedHold=over=>over.active!==false&&(over.mode==null||['hold','conserve'].includes(over.mode))&&over.week>=TRAIN_PENALTY_START&&
 over.firstDate>=over.week&&over.firstDate<over.date&&over.date<=dayAfter(over.week,5)&&
 [ [over.firstDate,over.firstScore,over.firstMax], [over.date,over.score,over.max] ].every(([date,score,limit])=>{
  const cap=limit===undefined?dayLimits(over.mode??'hold',null,dayIndex(date)).max:limit;
  return Number.isSafeInteger(cap)&&cap>=0&&Number(score)>cap;
 });

export function rotationWarning(row,context){
 if(!regular(row)||(!context.holdOver?.length&&!context.rotationPenalties?.length))return;
 const current=context.holdOver?.find(over=>qualifiedHold(over)&&over.date<=(context.today||'9999-12-31')&&over.week===context.week&&sameMember(row,over));
 const date=dayAfter(context.week,row.day);
 if(current&&context.history?.some(r=>regular(r)&&sameMember(row,r)&&r.date===date))return {...current,protected:true};
 if(date<context.today||row.status!=='scheduled')return;
 const queue=rotationQueue({...context,asOf:date});
 const index=queue.findIndex(p=>String(p.key)===String(row.playerKey));
 if(index>0)return queue[index].holdOver;
}
// Replay regular rides and penalties together. No phantom attendance entries,
// and a corrected score automatically restores the original order.
export function rotationQueue({players=[],order=[],history=[],holdOver=[],rotationPenalties=[],startDate='2026-12-07',asOf='9999-12-31',rows,week}={}){
 const eligible=new Map(players.filter(p=>!inLeadershipRotation(p)).map(p=>[String(p.key),p]));
 const queue=[...new Set(order.map(String))].filter(key=>eligible.has(key));
 const additions=[...eligible.values()].filter(p=>!queue.includes(String(p.key))).sort((a,b)=>a.name.localeCompare(b.name,'en',{sensitivity:'base'}));
 queue.push(...additions.map(p=>String(p.key)));
 const rides=history.filter(r=>!(rows&&week&&(r.week===week||(r.date>=week&&r.date<=dayAfter(week,6)))));
 if(rows&&week)rides.push(...rows.map(r=>({...r,date:dayAfter(week,r.day)})));
 const events=rides.filter(r=>regular(r)&&r.date>=startDate&&r.date<asOf).map(ride=>({date:ride.date,ride}));
 const seen=new Set(),deferred=new Map(),active=new Map();
 for(const over of holdOver){
  if(!qualifiedHold(over)||over.date<startDate||over.date>asOf)continue;
  // Only an actual reservation can protect a turn. Newly autofilled seats
  // must not retroactively change whether a member already had a booking.
  const booking=history.find(r=>regular(r)&&sameMember(r,over)&&r.date>=over.week&&r.date<=dayAfter(over.week,6)
   &&rides.some(x=>regular(x)&&sameMember(x,r)&&x.date===r.date));
  events.push({date:booking&&booking.date>over.date?booking.date:over.date,over,defer:!!booking});
 }
 // Each confirmed incident moves a member from their current position.
 // Published rides remain on the calendar. No future skip is accrued.
 for(const incident of rotationPenalties){
  if(!incident.id||!incident.date||incident.date<startDate||incident.date>asOf)continue;
  events.push({date:incident.date,over:{...incident,policy:'eligibility'},defer:false});
 }
 const moveBack=key=>queue.push(...queue.splice(queue.indexOf(key),1));
 function skipDue(){
  // Each deferred week costs exactly one future turn, even across month
  // boundaries. Consume it only when this member reaches the front.
  while(deferred.get(queue[0])?.length){
   const key=queue[0];
   active.set(key,deferred.get(key).shift());
   moveBack(key);
  }
 }
 // Replaying a filled day must give the same order as filling it. Apply an
 // immediate move before that day's ride and a protected move after the ride.
 const phase=e=>e.defer?2:e.ride?1:0;
 for(const {date,ride,over,defer} of events.sort((a,b)=>a.date.localeCompare(b.date)||phase(a)-phase(b))){
  if(date>asOf||(defer&&date===asOf))continue;
  const key=String((ride||over).playerKey);
  const identity=(over?'over:'+(over.id||over.week):'ride:'+date)+':'+key;
  if(seen.has(identity)||!eligible.has(key))continue;
  seen.add(identity);
  if(defer){
   if(!deferred.has(key))deferred.set(key,[]);
   deferred.get(key).push(over);
  }else{
   if(over)active.set(key,over);
   else active.delete(key);
   moveBack(key);
  }
  skipDue();
 }
 return queue.map(key=>{
  const pending=deferred.get(key),over=pending?.[0]||active.get(key);
  return over?{...eligible.get(key),holdOver:over,pendingSkips:pending?.length||0}:eligible.get(key);
 });
}
export function fillRotation(rows,context){
 const result=rows.map(r=>({...r}));
 for(const row of result.filter(r=>Number(r.slot)===2&&!isGoldenHammer(r)).sort((a,b)=>a.day-b.day)){
  if(row.playerKey)continue;
  const queue=rotationQueue({...context,rows:result,asOf:dayAfter(context.week,row.day)});
  // Preserve later reservations when filling gaps earlier in the same week.
  const reserved=new Set(result.filter(r=>Number(r.slot)===2&&r.day>row.day&&r.playerKey&&['scheduled','completed'].includes(r.status)).map(r=>String(r.playerKey)));
  const player=queue.find(p=>!reserved.has(String(p.key)));
  if(player)Object.assign(row,{playerKey:player.key,name:player.name,reason:'Alliance member rotation.'});
 }
 return result;
}
