import {holdWeekAdherence,VS_DAILY_MINIMUM} from './vs-performance.mjs?v=service-1';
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
 {day:0,award:'Top VS Score',description:'Win Week: highest eligible previous-week score. Save Week: least overspending after reaching 7.2M on all six days.'},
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
export function saveWeekScore(player,week){
 if(!week||!Number.isFinite(Date.parse(week+'T00:00:00Z')))return null;
 const dates=Array.from({length:6},(_,day)=>new Date(Date.parse(week+'T00:00:00Z')+(day-7)*86400000).toISOString().slice(0,10));
 return holdWeekAdherence(player,dates,player.vsDays||{})?.total??null;
}

export function saveWeekReason(total,week){
 const date=offset=>new Date(Date.parse(week+'T00:00:00Z')+offset*86400000).toISOString().slice(0,10);
 const format=n=>Number(n).toLocaleString('en-US');
 return 'Save Week VS · 6/6 · '+format(total)+' VS points · +'+format(total-6*VS_DAILY_MINIMUM)+' above 43.2M · '+date(-7)+' – '+date(-2);
}

// Read the strategy from Alliance Duel for the SCORED week, not the train week.
export async function readPreviousVsStrategy(call,week){
 const prior=new Date(Date.parse(week+'T00:00:00Z')-7*86400000).toISOString().slice(0,10);
 const result=await call({action:'profile',profileOperation:'week-get',week:prior});
 if(result?.week!==prior||!['win','hold','unset'].includes(result?.mode))throw Error('Weekly strategy could not be loaded. Refresh the roster to retry.');
 return result.mode;
}
export const resolvedVsMode=(recorded,draftMode)=>['win','hold'].includes(recorded)?recorded:
 recorded==='unset'&&['win','hold'].includes(draftMode)?draftMode:'manual';

export const weekendPriority=(a,b,day)=>(a.weekendPriority?.[day-5]??Infinity)-(b.weekendPriority?.[day-5]??Infinity);
export function awardSuggestion(players,day,{mode='win',week}={}){
 if(day===0||day===1){
  if(day===0&&!['hold','win'].includes(mode))return {player:null,tied:false};
  const metric=day===0?'vs':'donations';
  const saving=day===0&&mode==='hold';
  const ranked=players.map(player=>({player,score:saving?saveWeekScore(player,week):score(player[metric])})).filter(row=>row.score!==null).sort((a,b)=>saving?a.score-b.score:b.score-a.score);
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
export function fillPerformanceAwards(rows,{players=[],history=[],week,cooldownDays=14,mode='win'}={}){
 const result=rows.map(row=>({...row})),notes=[];let filled=0;
 const dateFor=day=>new Date(Date.parse(week+'T00:00:00Z')+day*86400000).toISOString().slice(0,10);
 const priorWeek=dateFor(-7),priorEnd=dateFor(-1);
 for(const day of [0,1]){
  const row=result.find(r=>r.day===day&&Number(r.slot??1)===1);if(!row||row.playerKey)continue;
  const date=dateFor(day),metric=day===0?'vs':'donations',label=day===0?'Top VS':'Top Donations';
  const pool=players.filter(p=>!result.some(r=>weekdayAward(r)&&r.playerKey===p.key)
   &&!history.some(h=>weekdayAward(h)&&h.playerKey===p.key&&['completed','scheduled','recorded'].includes(h.status)
    &&(h.date<week||h.date>dateFor(6))&&Math.abs((Date.parse(date)-Date.parse(h.date))/86400000)<cooldownDays));
  const suggestion=awardSuggestion(pool,day,{mode,week});
  if(suggestion.tied){notes.push(label+': tied previous-week scores; choose the conductor.');continue;}
  if(!suggestion.player){notes.push(label+(day===0&&mode==='hold'?': no eligible member meeting the previous-week Hold podium rules (7.2M+ all six days; max 14M Monday–Thursday).':day===0&&!['hold','win'].includes(mode)?': Set the previous week’s strategy before calculating the VS award.':': no eligible previous-week score available.'));continue;}
  const p=suggestion.player;
  const saving=day===0&&mode==='hold',total=saving?saveWeekScore(p,week):Number(p[metric]);
  Object.assign(row,{playerKey:p.key,name:p.name,award:day===0?(saving?'Save Week VS':'Top VS Score'):row.award,selectionSource:day===0?'previous-week-vs':'previous-week-donations',reason:saving?saveWeekReason(total,week):total.toLocaleString('en-US')+' '+(day===0?'VS':'donation')+' points · '+priorWeek+' to '+priorEnd+'.'});filled++;
 }
 return {rows:result,notes,filled};
}
