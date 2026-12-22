import {dayIndex,dayLimits,vsBand} from './vs-daily-limits.mjs?v=1';
import {directoryRequest,readDirectory} from './hub-directory-data.mjs?v=1';
import {readNvSPMoves,nvspVsStandings} from './vs-week-roster.mjs?v=1';
import {allianceWeekSummary,applyDailyFinals,dailyResult,opponentScorePlayers,weekDays} from './vs-comparison.mjs?v=roster-stats-1';
import {vsScoreStatus} from './vs-performance.mjs?v=service-1';
import {holdOverDates} from './train-rotation.mjs?v=protection-1';
import {inScoreService} from './score-service.mjs?v=1';
import {isNvSPMember} from './donation-review.mjs?v=1';
import {mergeDonationScores,donationWeekPerformance} from './donations-performance.mjs?v=1';

// Use the score grid's service dates, including join-day exemptions. A weekly
// surplus cannot erase a low day. Protection only changes train eligibility.
export function vsRows(players,week,today,mode,protections=[],limits){
 const days=weekDays(week).filter(date=>date<=today);
 const byKey=new Map();
 for(const entry of protections){
  if(!byKey.has(entry.playerKey))byKey.set(entry.playerKey,new Map());
  byKey.get(entry.playerKey).set(entry.date,entry);
 }
 return players.map(player=>{
  const values=player.daily?.vs?.days||{},protection=byKey.get(player.key);
  const eligible=days.filter(date=>inScoreService(player,date,{score:values[date]}));
  const missing=eligible.filter(date=>vsScoreStatus(values[date])==='missing');
  const rule=date=>dayLimits(mode,limits,dayIndex(date));
  const below=eligible.filter(date=>vsBand(values[date],rule(date))==='low');
  const over=eligible.filter(date=>vsBand(values[date],rule(date))==='over');
  const flagged=holdOverDates(mode,week,player,today,protection,limits).length>0;
  const recorded=eligible.filter(d=>!missing.includes(d));
  const target=eligible.reduce((sum,d)=>sum+rule(d).min,0);
  // A weekly-only upload can settle a full week, never individual days.
  const finalWeek=days.length===6&&vsScoreStatus(player.daily?.vs?.weeklyTotal)!=='missing';
  const total=finalWeek?Number(player.daily.vs.weeklyTotal):
   recorded.length?recorded.reduce((sum,d)=>sum+Number(values[d]),0):null;
  const status=!eligible.length?'excused':total===null||missing.length&&!finalWeek?'missing':
   total<target?'below':total===target?'met':'above';
  return {name:player.name,key:player.key,total,target,status,values,missing,below,over,flagged,
   protectedDays:over.filter(d=>protection?.get(d)?.protected)};
 });
}

export function matchup(players,week,today,rival,finals){
 const summarize=(rows,tag,server)=>applyDailyFinals(allianceWeekSummary(rows,week),finals,tag,server);
 const own=summarize(players,'NvSP','1616'),opponent=rival.opponent;
 const other=opponent?summarize(opponentScorePlayers(rival),opponent.tag,opponent.server):null;
 const results=own.days.map((d,i)=>other?dailyResult(d,other.days[i],own.count,other.count,today):null);
 return {own,other,opponent,results,wins:results.filter(r=>r?.state==='win').length,losses:results.filter(r=>r?.state==='loss').length};
}

async function roster(call,week,duelOnly,force){
 const request=directoryRequest({week,rosterOnly:true,duelOnly,donationsOnly:!duelOnly});
 const players=await readDirectory(call,request,force);
 if(!Array.isArray(players)||!players.length||players.some(p=>!p.key||p.totalCount!=null&&Number(p.totalCount)!==players.length)
  ||new Set(players.map(p=>p.key)).size!==players.length)throw Error('Incomplete roster');
 return players;
}
export function scoreReader({call,once,today,force}){
 function duel(week){
  return once('duel:'+week,async()=>{
   const [rows,moves]=await Promise.all([roster(call,week,true,force),readNvSPMoves(call,week)]);
   if(!Array.isArray(moves.notes)||rows.some(p=>p.daily?.vs?.week&&p.daily.vs.week!==week))throw Error('Incomplete week');
   return nvspVsStandings(rows,week,moves.notes);
  });
 }
 const strategy=week=>once('strategy:'+week,async()=>{
  const plan=await call({action:'profile',profileOperation:'week-get',week});
  if(!['hold','conserve','win','unset'].includes(plan.mode))throw Error('Missing plan');
  return {mode:plan.mode,limits:plan.limits};
 });
 const list=(kind,week)=>call({action:'hub-content-list',kind,week,operation:'week'});
 return {
  async vs(week){
   // A failed weekly component can retry independently. Only complete,
   // same-week results are shared within this reader.
   const [rows,rival,summary,{mode}]=await Promise.all([duel(week),
    once('opponents:'+week,async()=>{
     const data=await call({action:'hub-content-list',kind:'vs-opponents',week});
     if(!Array.isArray(data.members)||data.week&&data.week!==week)throw Error('Incomplete matchup');
     return data;
    }),
    once('finals:'+week,async()=>{
     const data=await list('vs-score-editor',week);
     if(!Array.isArray(data.finals)||data.week!==week)throw Error('Incomplete matchup');
     return data;
    }),strategy(week)]);
   return {...matchup(rows,week,today,rival,summary.finals),mode};
  },
  async targets(week){
   const [players,{mode,limits}]=await Promise.all([duel(week),strategy(week)]);
   const protection=['hold','conserve'].includes(mode)?await call({action:'hub-content-list',kind:'vs-train-protection',week}):{days:[]};
   if(!Array.isArray(protection.days))throw Error('Missing protections');
   return {mode,rows:vsRows(players,week,today,mode,protection.days,limits)};
  },
  async donations(week){
   const [members,totals]=await Promise.all([roster(call,week,false,force),list('donation-score-editor',week)]);
   if(totals.week!==week)throw Error('Incorrect week');
   const players=mergeDonationScores(members.filter(isNvSPMember),totals);
   return {rows:players.map(player=>{
    const {total,minimum:target,status}=donationWeekPerformance(player,week);
    return {name:player.name,key:player.key,total,target,status:status==='met'&&total>target?'above':status};
   })};
  }
 };
}
