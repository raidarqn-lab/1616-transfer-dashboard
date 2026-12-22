import {weekLimits,minimumTotal,pointLabel} from './vs-daily-limits.mjs?v=1';
import {saveWeekResult} from './vs-performance.mjs?v=save-award-1';

const shift=(week,days)=>new Date(Date.parse(week+'T00:00Z')+days*86400000).toISOString().slice(0,10);


// Match the Duel board by the Monday whose points earned the award.
// Only retain scoring fields. Leadership notes never belong in a train draft.
export async function previousVsPlan(call,week,embedded){
 const prior=shift(week,-7);
 try{
  const plan=embedded??await call({action:'profile',profileOperation:'week-get',week:prior});
  if(plan?.week&&plan.week!==prior)return null;
  if(['hold','conserve','win','unset'].includes(plan?.mode))return {mode:plan.mode,limits:weekLimits(plan.limits)};
 }catch{/* Keep the rest of the scheduler available if the plan is unavailable. */}
 return null;
}
export function trainAwardMode(plan,savedMode){
 if(['hold','conserve','win'].includes(plan))return plan;
 if(plan==='unset'&&['hold','conserve','win'].includes(savedMode))return savedMode;
 return 'manual';
}

// R3+ is stored separately from the R3 game rank.
export const rankDefault=p=>p?.rank==='R4'||(p?.rank==='R3'&&p.r3Plus===true);
export const inLeadershipRotation=p=>p?.leadershipRotation??rankDefault(p);
// Schedules use Monday = 0. Imported history can carry just the ISO date.
export function weekendTurn(row){
 if(row.date)return [0,6].includes(new Date(row.date+'T00:00Z').getUTCDay());
 return row.day===5||row.day===6;
}
export const weekdayAward=row=>Number(row.slot??1)===1&&!weekendTurn(row);
export const AWARDS_PLAN=Object.freeze([
 {day:0,award:'Top VS Score',description:'Monday follows the previous week’s VS plan. Win (push) rewards the highest total. Win (conserve) rewards the highest total within all six daily limits. Save rewards the smallest excess within those limits.'},
 {day:1,award:'Top Donations',description:'Highest donation total from the previous week.'},
 {day:2,award:'Alliance Standout',description:'Leadership chooses a standout member for this week.'},
 {day:3,award:'Dice Roll',description:'Leadership enters the dice-roll winner.'},
 {day:4,award:'Alliance Standout',description:'Leadership chooses another standout member for this week.'},
 {day:5,award:'Leadership Rotation',description:'Weekend turns follow the leadership rotation order.'},
 {day:6,award:'Leadership Rotation',description:'Weekend turns follow the leadership rotation order.'}
].map(Object.freeze));

function score(value){
 if(typeof value!=='number'&&typeof value!=='string')return null;
 if(typeof value==='string'&&!value.trim())return null;
 const number=Number(value);
 return Number.isFinite(number)&&number>=0?number:null;
}
const byName=(a,b)=>String(a.name??'').localeCompare(String(b.name??''),'en',{sensitivity:'base'})||String(a.key??'').localeCompare(String(b.key??''),'en');

// Eligibility (including Awards cooldown) is resolved by the caller for the train date.
export function saveWeekScore(player,week,limits,mode='hold'){
 if(!week||!Number.isFinite(Date.parse(week+'T00:00:00Z')))return null;
 return saveWeekResult(player,shift(week,-7),player.vsDays,undefined,limits,mode)?.total??null;
}
export function saveAwardReason(total,week,target=minimumTotal('hold')){
 return 'Save Week VS · 6/6 · '+total.toLocaleString('en-US')+' VS points · +'+(total-target).toLocaleString('en-US')+' above '+pointLabel(target)+' · '+shift(week,-7)+' – '+shift(week,-2);
}

export function vsAwardScore(player,mode,week,limits){
 if(mode==='hold'||mode==='conserve')return saveWeekScore(player,week,limits,mode);
 return mode==='win'?score(player.vs):null;
}

export const weekendPriority=(a,b,day)=>(a.weekendPriority?.[day-5]??Infinity)-(b.weekendPriority?.[day-5]??Infinity);
export function awardSuggestion(players,day,{mode='win',week,limits}={}){
 if(day===0||day===1){
  const metric=day===0?'vs':'donations';
  const saving=day===0&&mode==='hold';
  const ranked=players.filter(p=>p.active!==false).map(player=>({player,score:day===0?vsAwardScore(player,mode,week,limits):score(player[metric])})).filter(row=>row.score!==null).sort((a,b)=>saving?a.score-b.score:b.score-a.score);
  if(!ranked.length)return {player:null,tied:false};
  if(ranked.length>1&&ranked[0].score===ranked[1].score)return {player:null,tied:true};
  return {player:ranked[0].player,tied:false};
 }
 if(day===5||day===6){
  const ranked=players.filter(player=>inLeadershipRotation(player)).sort((a,b)=>weekendPriority(a,b,day)||String(a.lastTrain||'').localeCompare(String(b.lastTrain||''))||byName(a,b));
  return {player:ranked[0]||null,tied:false};
 }
 return {player:null,tied:false};
}

// Fill only empty performance awards; keep manual choices and the two train types independent.
export function fillPerformanceAwards(rows,{players=[],history=[],week,cooldownDays=14,mode='win',limits}={}){
 const result=rows.map(row=>({...row})),notes=[];let filled=0;
 const dateFor=day=>shift(week,day);
 const priorWeek=dateFor(-7),priorEnd=dateFor(-1);
 for(const day of [0,1]){
  const row=result.find(r=>r.day===day&&Number(r.slot??1)===1);if(!row||row.playerKey)continue;
  if(day===0&&!['hold','conserve','win'].includes(mode)){notes.push('Choose the previous week’s VS strategy to suggest a winner.');continue;}
  const date=dateFor(day),metric=day===0?'vs':'donations',label=day===0?'Top VS':'Top Donations';
  const pool=players.filter(p=>!result.some(r=>weekdayAward(r)&&r.playerKey===p.key)
   &&!history.some(h=>weekdayAward(h)&&h.trainType!=='purchased'&&h.playerKey===p.key&&['completed','scheduled','recorded'].includes(h.status)
    &&(h.date<week||h.date>dateFor(6))&&Math.abs((Date.parse(date)-Date.parse(h.date))/86400000)<cooldownDays));
  const suggestion=awardSuggestion(pool,day,{mode,week,limits});
  if(suggestion.tied){notes.push(label+': tied previous-week scores; choose the conductor.');continue;}
  if(!suggestion.player){notes.push(day===0&&mode==='hold'?'Top VS · No eligible player met all six Save Week targets.':label+': no eligible previous-week score available.');continue;}
  const p=suggestion.player;
  const saving=day===0&&mode==='hold',total=day===0?vsAwardScore(p,mode,week,limits):Number(p[metric]);
  Object.assign(row,{playerKey:p.key,name:p.name,award:day===0?(saving?'Save Week VS':'Top VS Score'):row.award,selectionSource:day===0?'previous-week-vs':'previous-week-donations',reason:saving?saveAwardReason(total,week,minimumTotal('hold',limits)):total.toLocaleString('en-US')+' '+(day===0?'VS':'donation')+' points · '+priorWeek+' to '+(day===0&&mode==='conserve'?shift(week,-2):priorEnd)+'.'});filled++;
 }
 return {rows:result,notes,filled};
}
