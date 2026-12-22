// One observation per eligible VS day or donation week. Never spread a weekly
// total over missing days, or let a high reading cancel a different miss.
import {dayLimits,weekLimits,vsBand} from './vs-daily-limits.mjs?v=1';
import {weekDays} from './vs-comparison.mjs?v=roster-stats-1';
import {buildVsWeeks} from './player-vs-dashboard.mjs?v=averages-1';
import {inScoreService} from './score-service.mjs?v=1';
import {donationHistory,donationWeekPerformance} from './donations-performance.mjs?v=1';
import {isNvSPMember} from './donation-review.mjs?v=1';
import {scoreWeekStart} from './score-week-navigation.mjs?v=dashboard-1';

export function savedPlan(strategy){
 if(strategy?.error||!['hold','conserve','win','unset'].includes(strategy?.mode))throw Error('Weekly strategy unavailable');
 return {mode:strategy.mode,limits:weekLimits(strategy.limits)};
}
function vsDay(date,value,{mode,limits},index){
 const rule=dayLimits(mode,limits,index),band=vsBand(value,rule);
 if(band==='missing')return null;
 const low=band==='low',over=band==='over',score=Number(value);
 return {date,mode,score,...rule,low,over,gap:low?rule.min-score:over?score-rule.max:0};
}
function donationWeek(row){
 return {date:row.week,score:row.total,low:row.status==='below',over:false,gap:row.remaining};
}
const counted=row=>row.status==='met'||row.status==='below';
export function weekObservations(players,{metric,week,today,mode,limits}){
 const plan=metric==='vs'?savedPlan({mode,limits}):null;
 const dates=weekDays(week);
 return players.map(player=>{
  const entries=[];
  if(metric==='vs'){
   dates.forEach((date,i)=>{
    const score=player.daily?.vs?.days?.[date];
    if(date>today||!inScoreService(player,date,{score}))return;
    const day=vsDay(date,score,plan,i);
    if(day)entries.push(day);
   });
  }else if(week<=today){
   const row=donationWeekPerformance(player,week);
   if(counted(row))entries.push(donationWeek(row));
  }
  return {player,entries};
 });
}

// Use the same newest-first feed as Player Profile. Keep only score data,
// discard profile details, and make one strategy lookup per distinct week.
function profileScores(full,player,metric,today){
 if(!Array.isArray(full?.activity)||full.error||(full.key!=null&&String(full.key)!==String(player.key)))throw Error('Incomplete history');
 const scoreService=full.scoreService??player.scoreService;
 const activity=full.activity.filter(a=>
  (!a.alliance||isNvSPMember({key:player.key,alliance:a.alliance,server:a.server||1616}))&&
  (!a.server||String(a.server)==='1616'));
 if(metric==='donations'){
  const current=scoreWeekStart(today);
  return donationHistory({activity,scoreService}).filter(row=>row.week<current&&counted(row)).map(donationWeek);
 }
 return buildVsWeeks(activity,{scoreService}).flatMap(week=>week.days.flatMap((day,index)=>
  day.date<=today&&!day.excused&&day.score!==null?[{week:week.start,date:day.date,index,score:day.score}]:[]));
}

// Bound work on slow connections. Cancel queued reads on navigation and never
// publish a partial leaderboard when a read fails.
export async function lifetimeObservations(players,{metric,today,call,active=()=>true,progress=()=>{}}){
 let stopped=false;
 async function collect(items,read){
  const rows=[];
  let next=0,done=0;
  async function worker(){
   while(!stopped&&active()&&next<items.length){
    const i=next++;
    try{rows[i]=await read(items[i]);}
    catch(error){stopped=true;throw error;}
    if(!stopped&&active())progress(++done,items.length);
   }
  }
  await Promise.all(Array.from({length:Math.min(4,items.length)},worker));
  return rows;
 }
 const roster=players.filter(isNvSPMember);
 const data=await collect(roster,async player=>{
  const full=await call({action:'profile',playerKey:player.key,includeActivity:true});
  return {player,entries:profileScores(full,player,metric,today)};
 });
 if(!active())return;
 if(metric==='donations')return data;
 const weeks=[...new Set(data.flatMap(row=>row.entries.map(day=>day.week)))];
 const plans=new Map(await collect(weeks,async week=>[week,savedPlan(await call({action:'profile',profileOperation:'week-get',week}))]));
 if(!active())return;
 return data.map(({player,entries})=>({player,entries:entries.map(day=>vsDay(day.date,day.score,plans.get(day.week),day.index))}));
}

export function rankUnderperformers(observations,{lifetime=false,plan='all'}={}){
 const ranked=[];
 let covered=0,below=0,over=0,hasCap=false;
 for(const {player,entries} of observations){
  const sample=plan==='all'?entries:entries.filter(e=>e.mode===plan);
  if(!sample.length)continue;
  covered++;
  if(!hasCap)hasCap=sample.some(e=>e.max!=null);
  const misses=sample.filter(e=>e.gap>0).sort((a,b)=>b.date.localeCompare(a.date));
  if(!misses.length)continue;
  const low=misses.filter(e=>e.low).length,high=misses.length-low;
  below+=low;over+=high;
  ranked.push({player,misses,low,high,count:misses.length,recorded:sample.length,rate:misses.length/sample.length,
   gap:misses.reduce((n,e)=>n+e.gap,0),average:sample.reduce((n,e)=>n+e.score,0)/sample.length});
 }
 // Compare exact fractions before any display rounding. Search and secondary
 // sorting happen after competition ranks have been assigned.
 const compare=(a,b)=>(lifetime?b.count*a.recorded-a.count*b.recorded:0)||b.count-a.count||b.gap-a.gap;
 ranked.sort((a,b)=>compare(a,b)||a.player.name.localeCompare(b.player.name));
 ranked.forEach((row,i)=>{row.rank=i&&compare(row,ranked[i-1])===0?ranked[i-1].rank:i+1;});
 return {ranked,covered,below,over,hasCap};
}
