import {createRankReviewFlag,vsWeekPerformance,VS_DAILY_MINIMUM,loadVsPerformanceHistory,previousVsWeek,recentVsHistoryWeeks} from './vs-performance.mjs?v=donations-1';
// Current scores render independently. Only a complete history may enable rank flags.
export function createVsHistoryState({players,week,today,loadWeek,isCurrent=()=>true}){
 let pending=null,recent=null,enriched=players;
 const state={ready:false,pending:true,week,today,byKey:new Map(),onChange:null,
  start(){
   if(pending)return pending;
   state.pending=true;
   pending=(async()=>{
    try{const next=await loadVsPerformanceHistory(players,[previousVsWeek(week)],loadWeek);if(!isCurrent())return;enriched=next;state.byKey=new Map(next.map(p=>[p.key,p]));state.ready=true;}
    catch{if(!isCurrent())return;state.ready=false;pending=null;}
    finally{if(isCurrent()){state.pending=false;state.onChange?.();}}
   })();return pending;
  },
  flagFor(doc,player){
   if(!state.ready)return null;
   const current=state.byKey.get(player.key);
   if(!current)return null;
   const evaluate=p=>vsWeekPerformance(p,week,VS_DAILY_MINIMUM,today);
   return createRankReviewFlag(doc,evaluate(current),{
    playerName:player.name,
    loadHistory:async()=>evaluate((await state.loadRecent()).find(p=>p.key===player.key)||current)
   });
  },
  loadRecent(){
   if(!recent){const weeks=recentVsHistoryWeeks(today).filter(w=>w!==week&&w!==previousVsWeek(week));recent=loadVsPerformanceHistory(enriched,weeks,loadWeek).catch(error=>{recent=null;throw error;});}
   return recent;
  }
 };return state;
}
