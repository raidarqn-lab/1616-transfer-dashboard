import {dayLimits} from './vs-daily-limits.mjs?v=1';
import {createRankReviewFlag,vsWeekPerformance,VS_DAILY_MINIMUM,loadVsPerformanceHistory,previousVsWeek,recentVsHistoryWeeks} from './vs-performance.mjs?v=service-1';
// Current scores render independently. Only a complete history may enable rank flags.
export function createVsHistoryState({players,week,today,loadWeek,loadPlan,isCurrent=()=>true}){
 let pending=null,recent=null,enriched=players;
 const targets={};
 function setPlan(date,plan){
  for(let i=0;i<6;i++){
   const key=new Date(Date.parse(date+'T00:00Z')+i*86400000).toISOString().slice(0,10);
   targets[key]=dayLimits(plan?.mode,plan?.limits,i).min;
  }
 }
 async function readPlans(dates){
  if(loadPlan)await Promise.all(dates.map(async date=>setPlan(date,await loadPlan(date))));
 }
 const state={setPlan,ready:false,pending:true,week,today,byKey:new Map(),onChange:null,
  start(){
   if(pending)return pending;
   state.pending=true;
   pending=(async()=>{
    try{const [next]=await Promise.all([loadVsPerformanceHistory(players,[previousVsWeek(week)],loadWeek),readPlans([week,previousVsWeek(week)])]);if(!isCurrent())return;enriched=next;state.byKey=new Map(next.map(p=>[p.key,p]));state.ready=true;}
    catch{if(!isCurrent())return;state.ready=false;pending=null;}
    finally{if(isCurrent()){state.pending=false;state.onChange?.();}}
   })();return pending;
  },
  flagFor(doc,player){
   if(!state.ready)return null;
   const current=state.byKey.get(player.key);
   if(!current)return null;
   const evaluate=p=>vsWeekPerformance(p,week,VS_DAILY_MINIMUM,today,targets);
   return createRankReviewFlag(doc,evaluate(current),{
    playerName:player.name,
    loadHistory:async()=>evaluate((await state.loadRecent()).find(p=>p.key===player.key)||current)
   });
  },
  loadRecent(){
   if(!recent){const weeks=recentVsHistoryWeeks(today).filter(w=>w!==week&&w!==previousVsWeek(week));recent=Promise.all([loadVsPerformanceHistory(enriched,weeks,loadWeek),readPlans(weeks)]).then(([rows])=>rows).catch(error=>{recent=null;throw error;});}
   return recent;
  }
 };return state;
}
