import {minimumTotal} from './vs-daily-limits.mjs?v=1';
import {awardsHolds,weekendPriority,conserveReview,conserveResult,conserveReason,vsAwardScore,saveAwardReason,inLeadershipRotation,weekendTurn} from './train-awards-plan.mjs?v=rotation-vip-1';
import {isGoldenHammer} from './train-schedule.mjs?v=golden-hammer-1';
import {stars} from './alliance-stars.mjs?v=1';

const shift=(date,n)=>new Date(Date.parse(date+'T00:00Z')+n*86400000).toISOString().slice(0,10);
const score=v=>v!==null&&v!==undefined&&String(v).trim()&&Number.isFinite(+v)&&+v>0?+v:null;
const awarded=r=>Number(r.slot??1)===1&&r.trainType!=='purchased';
const completed=r=>['completed','recorded'].includes(r.status);
const byName=(a,b)=>a.player.name.localeCompare(b.player.name,undefined,{sensitivity:'base'});
const byWait=(a,b)=>(a.last||'').localeCompare(b.last||'')||byName(a,b);

// Use only the ceremony explicitly associated with the preceding schedule week.
// An inferred week is labelled. Never assume the latest ceremony belongs here.
export async function previousStars(call,week){
 const read=event=>call({action:'hub-content-list',kind:'nvsp-stars',...(event!=null?{event}:{})});
 const first=await read();
 if(!first?.allowed)return null;
 const target=first.events.find(item=>item.week===shift(week,-7));
 if(!target)return null;
 const source=target.event===first.event?first:await read(target.event);
 if(!source.allowed||source.event!==target.event)return null;
 const wins=new Map();
 for(const r of source.results){
  if(r.event!==target.event||r.slot!==1||!r.key)continue;
  const category=stars.find(s=>s[0]===r.award);
  if(!category)continue;
  if(!wins.has(r.key))wins.set(r.key,[]);
  wins.get(r.key).push({title:category[1],unit:category[3],value:r.value});
 }
 return {wins,inferred:target.inferred};
}

// The standings endpoint defaults to the latest event. Resolve older weeks by
// their own server dates and never match a player using a display name.
export async function previousMeteorite(call,week){
 const read=eventDay=>call({action:'player-search',operation:'meteorite',eventDay});
 const start=shift(week,-7),first=await read(start),best=new Map();
 if(!first?.allowed||!Array.isArray(first.dates))return best;
 const days=[...new Set(first.dates.filter(day=>day>=start&&day<week))];
 const boards=await Promise.all(days.map(day=>day===start?first:read(day)));
 for(const [i,board] of boards.entries()){
  if(!board?.allowed)continue;
  for(const r of board.results||[]){
   if(r.date!==days[i]||r.tag!=='NvSP'||String(r.server)!=='1616'||r.board!=='player'||!r.key||
    !Number.isInteger(r.rank)||r.rank<1||r.rank>100||![1,2].includes(r.round))continue;
   const prior=best.get(r.key);
   if(!prior||r.rank<prior.rank||r.rank===prior.rank&&r.date>prior.date){
    // Keep the game's displayed precision (e.g. 1.20M) from this exact result.
    best.set(r.key,{rank:r.rank,round:r.round,date:r.date,score:String(r.score??'').trim()||null});
   }
  }
 }
 return best;
}

export async function previousStandouts(call,week){
 const [stars,meteorite]=await Promise.all([previousStars(call,week).catch(()=>null),previousMeteorite(call,week).catch(()=>null)]);
 if(!stars&&!meteorite?.size)return null;
 return {...stars,wins:stars?.wins||new Map(),starsUnavailable:!stars,meteorite};
}

// Rank the full active roster before filtering train seats. Equal scores share
// a place. Save Week rewards the smallest qualifying six-day total.
function weeklyResults(players,mode,week,limits,lastSaveWeek){
 const target=minimumTotal('hold',limits);
 const results=new Map(players.filter(p=>p.active!==false).map(p=>[p.key,{
  ...(mode==='conserve'?conserveResult(p,week,limits,lastSaveWeek):{target,vs:vsAwardScore(p,mode,week,limits)}),donations:score(p.donations)
 }]));
 for(const metric of ['vs','donations']){
  const direction=metric==='vs'&&['hold','conserve'].includes(mode)?1:-1;
  const sorted=[...results.values()].filter(r=>r[metric]!=null).sort((a,b)=>direction*(a[metric]-b[metric]));
  let rank;
  sorted.forEach((r,i)=>{
   if(!i||r[metric]!==sorted[i-1][metric])rank=i+1;
   r[metric+'Rank']=rank;
  });
 }
 return results;
}

export function candidates({players,rankPlayers=players,row,week,rows,history=[],mode,limits,lastSaveWeek,cooldownDays=14,ceremony,holdOver,awardBans}){
 const blocked=awardsHolds({week,holdOver,awardBans},row.day);
 const date=shift(week,row.day),end=shift(week,6),results=weeklyResults(rankPlayers,mode,week,limits,lastSaveWeek);
 const roster=new Map(players.map(player=>[player.key,{player,awardsHold:blocked.get(String(player.key)),lastRotation:null,last:player.lastTrain<date?player.lastTrain:null,
  meteorite:ceremony?.meteorite?.get(player.key),wins:ceremony?.wins.get(player.key)||[],...results.get(player.key)}]));
 const track=r=>{
  const item=roster.get(r.playerKey);
  if(!item||!awarded(r)||!(completed(r)||r.status==='scheduled'))return;
  const delta=(Date.parse(date)-Date.parse(r.date))/86400000;
  if(delta>0&&completed(r)&&(!item.last||item.last<r.date))item.last=r.date;
  // Keep the last turn for wait ordering, regardless of cooldown eligibility.
  if(weekendTurn(row)||weekendTurn(r))return;
  if(delta>0&&delta<cooldownDays&&(!item.until||item.until<shift(r.date,cooldownDays)))item.until=shift(r.date,cooldownDays);
  if(delta<0&&-delta<cooldownDays&&(!item.future||item.future>r.date))item.future=r.date;
 };
 for(const r of history){
  // A published turn earlier in this week counts too. Draft reservations never do.
  if(Number(r.slot)===2){
   const item=roster.get(r.playerKey);
   if(item&&completed(r)&&r.date<date&&r.trainType!=='purchased'&&!isGoldenHammer(r)
    &&(!item.lastRotation||item.lastRotation<r.date))item.lastRotation=r.date;
  }else if(r.date<week||r.date>end)track(r);
 }
 for(const r of rows){
  if(!awarded(r)||r.day===row.day||!roster.has(r.playerKey))continue;
  roster.get(r.playerKey).assigned=shift(week,r.day);
  track({...r,date:shift(week,r.day),status:r.status||'scheduled'});
 }
 const list=[...roster.values()];
 // Only flag the leading choices in the searchable roster. A low score
 // should not turn every eligible player into a highlighted recommendation.
 const top=rankSuggestions(list,{row,mode}).slice(0,row.day>=5?1:3);
 top.forEach(({player,metric},i)=>Object.assign(roster.get(player.key),{priority:i+1,metric}));
 const group=x=>x.until?6:x.assigned||x.future?5:x.priority||4;
 return list.sort((a,b)=>group(a)-group(b)||byName(a,b));
}

const views={suggested:'Suggested',stars:'Alliance Stars',meteorite:'Meteorite',vs:'VS',donations:'Alliance Donations',wait:'Longest wait'};
const pageSize=3;

// Rank only the options for the viewed seat. This never fills a train or changes the draft.
export function rankSuggestions(items,{row,mode},view='suggested'){
 if(row.day===3||Number(row.slot??1)!==1)return [];
 const pool=items.filter(x=>x.player.key!==row.playerKey&&x.player.active!==false&&!x.awardsHold&&!x.until&&!x.assigned&&!x.future);
 const tagged=(item,metric)=>({...item,metric});
 if(row.day>=5)return pool.filter(x=>inLeadershipRotation(x.player)).sort((a,b)=>weekendPriority(a.player,b.player,row.day)||byWait(a,b)).map(x=>tagged(x,'rotation'));
 const best=field=>pool.filter(x=>x[field]!=null).sort((a,b)=>
  (field==='vs'&&['hold','conserve'].includes(mode)?a[field]-b[field]:b[field]-a[field])||byWait(a,b)
 ).map(x=>tagged(x,field));
 if(row.day===0){
  const ranked=best('vs');
  if(mode==='conserve'&&(pool.some(x=>x.review)||ranked.length>1&&ranked[0].vs===ranked[1].vs))return [];
  return ranked;
 }
 if(row.day===1)return best('donations');
 if(view==='wait')return pool.filter(x=>x.last).sort(byWait).map(x=>tagged(x,'wait'));
 if(view==='vs'||view==='donations')return best(view);
 const winners=pool.filter(x=>x.wins.length).sort((a,b)=>b.wins.length-a.wins.length||byWait(a,b)).map(x=>tagged(x,'stars'));
 if(view==='stars')return winners;

 const meteor=pool.filter(x=>x.meteorite).sort((a,b)=>a.meteorite.rank-b.meteorite.rank||byWait(a,b)).map(x=>tagged(x,'meteorite'));
 if(view==='meteorite')return meteor;
 // Interleave the two recognition groups before the usual score suggestions.
 // Keep the exact previous order on weeks without an eligible Meteorite result.
 const ranked=[],seen=new Set();
 for(let i=0;i<Math.max(winners.length,meteor.length);i++){
  for(const item of [winners[i],meteor[i]])if(item&&!seen.has(item.player.key)){
   ranked.push(item);seen.add(item.player.key);
  }
 }
 const scores=[best('vs').reverse(),best('donations').reverse()];
 while(scores.some(queue=>queue.length)){
  for(const queue of scores){
   while(queue.length&&seen.has(queue.at(-1).player.key))queue.pop();
   if(!queue.length)continue;
   const next=queue.pop();seen.add(next.player.key);ranked.push(next);
  }
 }
 return ranked;
}

const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const literal=(tag,text,cls)=>{const n=el(tag,text,cls);n.translate=false;return n;};
let dateFormatter,formatterLanguage;
function dateText(d){
 const language=document.documentElement.lang||'en';
 if(language!==formatterLanguage){
  dateFormatter=new Intl.DateTimeFormat(language,{dateStyle:'medium',timeZone:'UTC'});
  formatterLanguage=language;
 }
 return dateFormatter.format(new Date(d+'T00:00Z'));
}
function turnDate(date){
 if(!date)return el('span','No record');
 const time=literal('time',dateText(date));
 time.dateTime=date;
 return time;
}
export function refreshTurnDates(root){
 for(const time of root.querySelectorAll('.train-picker-turns time'))time.textContent=dateText(time.dateTime);
}
const number=n=>Number(n).toLocaleString(document.documentElement.lang||'en');

// Keep a single shareable reason in the draft. Only the selected metric is evidence,
// even when the same member appears on multiple pages or in several filters.
export function suggestionReason(x,mode,week){
 const format=n=>Number(n).toLocaleString('en-US');
 if(x.metric==='meteorite'&&x.meteorite)return 'Meteorite · #'+x.meteorite.rank+' · Round '+x.meteorite.round+' · '+x.meteorite.date;
 if(x.metric==='rotation')return 'Leadership Rotation';
 if(x.metric==='wait'&&x.last)return 'Last Awards train · '+x.last;
 if(x.metric==='stars')return x.wins.map(({title,unit,value})=>{
  if(value==null||!Number.isFinite(+value))return title;
  return title+' · '+(unit==='#'?'#'+format(value):format(value)+' '+unit);
 }).join(' · ');
 if(!['vs','donations'].includes(x.metric)||x[x.metric]==null)return '';
 const vs=x.metric==='vs';
 if(vs&&mode==='conserve')return conserveReason(x);
 if(vs&&mode==='hold')return saveAwardReason(x.vs,week,x.target);
 return format(x[x.metric])+(vs?' VS points':' donation points')
  +' · '+shift(week,-7)+' – '+shift(week,-1);
}

// Return the alternative for an explicit opt-in when the leader already wrote a note.
export function applyAwardReason(row,reason=''){
 const automatic=row.selectionSource==='suggested-award'||row.selectionSource?.startsWith('previous-week-');
 delete row.selectionSource;
 if(!automatic&&row.reason?.trim())return reason===row.reason?'':reason;
 row.reason=reason;
 if(reason)row.selectionSource='suggested-award';
 return '';
}

// These explanations stay in the leadership picker. Only suggestionReason goes into a draft.
export function recommendationReasons(x,row,mode,week,ranked){
 const reasons=[],metric=x.metric;
 const range=start=>dateText(start)+' – '+dateText(shift(start,5));
 if(metric==='vs'){
  if(mode==='conserve'||mode==='hold'){
   reasons.push((mode==='conserve'?'Win (conserve)':'Save Week')+' ('+range(shift(week,-7))+') — met all six daily minimums without going over any cap.');
   const excess=mode==='conserve'?x.vs:x.vs-x.target;
   const when=mode==='conserve'?'During Save Week ('+range(x.saveDate)+'), ':'Across all six days, ';
   reasons.push(when+(excess===0?'hit the minimum exactly every day.':'scored '+number(excess)+' VS more than required for the week.'));
  }else reasons.push('Scored '+number(x.vs)+' VS points last week.');
 }else if(metric==='donations')reasons.push('Earned '+number(x.donations)+' alliance donation points last week.');
 if(['vs','donations'].includes(metric)&&(row.day<2||ranked.every(item=>item.metric===metric))){
  const lowest=metric==='vs'&&['hold','conserve'].includes(mode);
  const gap=Math.abs(x[metric]-ranked[0][metric]);
  const best=lowest?'Smallest excess':metric==='vs'?'Highest VS total':'Highest donation total';
  const tied=ranked[1]?.[metric]===ranked[0][metric];
  const pool=row.playerKey?'of the available alternatives':'of all eligible players with complete scores';
  if(x.incomplete)reasons.push('Some Save Week scores are missing, so the winner is still open.');
  else if(gap)reasons.push(lowest?'Scored '+number(gap)+' more VS than the closest saver.':number(gap)+' points behind the leader.');
  else if(lowest&&tied)reasons.push('Tied for closest to the Save Week target.');
  else if(lowest&&!tied)reasons.push('Came closest to the Save Week target '+pool+'.');
  else reasons.push((tied?'Tied for '+best.toLowerCase():best)+' '+pool+'.');
 }
 if(metric==='stars'||metric==='meteorite'){
  const event=x.meteorite;
  if(event&&metric==='meteorite')reasons.push('Placed #'+event.rank+' in Meteorite Round '+event.round+' on '+dateText(event.date)+(event.score?' with '+event.score+' points':'')+'.');
  for(const win of x.wins)reasons.push(win.title+(win.unit==='#'&&win.value!=null?' · #'+number(win.value):' winner'+(win.value==null?'':' · '+number(win.value)+' '+win.unit)));
 }
 if(metric==='stars'&&x.wins.length>1)reasons.unshift('Won '+x.wins.length+' Alliance Stars categories last week.');
 if(metric==='rotation'){
  reasons.push(ranked[0]?.player.key===x.player.key?'Next in line for this leadership seat.':'Eligible for the weekend leadership rotation.');
  if(x.player.leaderNumber)reasons.push('Number '+x.player.leaderNumber+' in the leadership order.');
 }
 if(x.last&&['wait','rotation','stars','meteorite','donations'].includes(metric)){
  const days=Math.round((Date.parse(shift(week,row.day))-Date.parse(x.last))/86400000);
  if(days>0)reasons.push('Has waited '+number(days)+(days===1?' day':' days')+' since their last Awards train.');
 }
 if(reasons.length<2&&row.day<5)reasons.push('Free for this seat and not on an Awards cooldown.');
 return reasons;
}

function recommendationCard(x,row,mode,week,choose,ranked,view){
 const b=el('article',null,'train-candidate tl-recommendation');
 b.dataset.key=x.player.key;
 const name=literal('strong',x.player.name),action=el('button','Select conductor','tl-select-action');
 action.type='button';action.setAttribute('aria-label','Select '+x.player.name+' as conductor');
 action.onclick=()=>choose(x.player.key,suggestionReason(x,mode,week));
 b.onclick=event=>{if(!event.target.closest('button'))action.click();};
 const head=el('span',null,'tl-choice-head');head.append(name,action);
 const last=el('span',null,'tl-last-turn train-picker-turns');
 for(const [type,date] of [['Awards',x.last],['Rotation',x.lastRotation]]){
  const turn=el('span');turn.append(el('span','Last '+type+' train'),turnDate(date));last.append(turn);
 }
 const heading=el('strong','Why this player?','tl-reason-heading');
 const first=ranked[0],second=ranked[1];
 if(!x.incomplete&&(first?.player.key===x.player.key||row.day<2&&x.metric&&first?.[x.metric]===x[x.metric])){
  const mixed=[2,4].includes(row.day)&&view==='suggested';
  const tied=!mixed&&second&&(['vs','donations'].includes(x.metric)?second[x.metric]===x[x.metric]:
   x.metric==='wait'?x.last===second.last:x.metric==='stars'?x.wins.length===second.wins.length:
   x.metric==='meteorite'?x.meteorite.rank===second.meteorite.rank:false);
  head.prepend(el('span',mixed?'Suggested first':tied?'Tied for first':row.playerKey?'Top alternative':'Best match','tl-best-match'));
 }
 const list=el('ol',null,'tl-reasons');
 list.setAttribute('role','list');
 for(const reason of recommendationReasons(x,row,mode,week,ranked)){
  const item=el('li');item.append(el('span',reason));list.append(item);
 }
 b.append(head,last,heading,list);
 return b;
}

export function awardsWarning(h){
 if(h.restricted)return 'Ineligible for this Awards Train. Check the Penalties tab in the player profile.';
 return 'Exceeded the VS cap on at least two unprotected days last week ('+dateText(h.firstDate)+' and '+dateText(h.date)+'). Excluded from automatic Awards picks this week.';
}
function candidateButton(x,row,mode,week,choose){
 const b=el('button',null,'train-candidate');b.dataset.key=x.player.key;b.type='button';b.onclick=()=>choose(x.player.key,suggestionReason(x,mode,week));
 b.setAttribute('aria-pressed',String(x.player.key===row.playerKey));
 const title=el('div'),turns=el('div',null,'train-picker-data train-picker-turns');
 title.append(literal('strong',x.player.name));
 if(row.day===0&&mode==='conserve'&&x.vs==null){
  b.disabled=!x.qualified;
  title.append(el('span',x.review?conserveReview:'Check all six scores. One day outside the daily limits rules out this award.'));
 }
 for(const [label,date] of [['Last Awards train',x.last],['Last Rotation train',x.lastRotation]]){
  const turn=el('span');
  turn.append(el('span',label),turnDate(date));
  turns.append(turn);
 }
 b.append(title,turns);
 if(x.awardsHold){
  b.append(el('span',awardsWarning(x.awardsHold),'train-warning'));
  if(x.awardsHold.restricted){b.disabled=true;b.onclick=null;}
  else if(!b.disabled&&!x.until&&!x.assigned&&!x.future){
   title.append(el('span','Select manually','train-picker-pill'));
   b.onclick=()=>{if(confirm(x.player.name+'\n'+awardsWarning(x.awardsHold)+'\nAssign manually anyway?'))choose(x.player.key,'');};
  }
 }
 if(x.until||x.assigned||x.future){
  b.disabled=true;
  title.append(el('span',x.until?'On cooldown':'Already assigned','train-picker-pill blocked'));
  const availability=el('div',null,'train-picker-data');
  b.append(availability);
  availability.append(el('span',x.until?'Eligible from':'Scheduled'),literal('span',dateText(x.until||x.assigned||x.future)));
 }
 const info=el('div',null,'train-picker-data evidence');
 function result(label,rank,value,unit='Points'){
  const line=el('div',null,'train-result');
  line.append(el('span',label));
  if(rank!=null)line.append(literal('bdi','#'+number(rank)));
  if(value!=null){
   line.append(literal('bdi',value),el('span',unit));
  }else if(unit!=='#')line.append(el('span','No record'));
  info.append(line);
  return line;
 }
 if(row.day<5&&row.day!==3){
  if(x.meteorite&&[2,4].includes(row.day)){
   const m=x.meteorite;
   const line=result('Meteorite',m.rank,m.score);
   line.append(el('span',m.round===1?'Round 1':'Round 2'),literal('span',dateText(m.date)));
  }
  for(const win of x.wins){
   // Rank-only ceremonies report the actual place. Other Stars are category winners.
   if(win.unit==='#'){
    result(win.title,win.value,null,'#');
   }else result(win.title,1,win.value==null?null:number(win.value),win.unit);
  }
  if(row.day!==1&&x.vs!=null){
   if(mode==='conserve'){
    result('Win (conserve) · '+dateText(shift(week,-7))+' – '+dateText(shift(week,-2)),null,'6/6','within limits');
    result('Save Week · '+dateText(x.saveDate)+' – '+dateText(shift(x.saveDate,5)),null,'+'+number(x.vs),'above minimums');
   }
   else if(mode==='hold')result('Save Week · 6/6',x.vsRank,'+'+number(x.vs-x.target),'above target');
   else result('VS',x.vsRank,number(x.vs));
  }
  if(row.day!==0&&x.donations!=null)result('Alliance Donations',x.donationsRank,number(x.donations));
 }
 if(x.metric==='rotation')info.append(el('span','Leadership Rotation'),el('span',x.player.leaderNumber?'#'+x.player.leaderNumber:'Longest wait'));
 if(info.childNodes.length)b.append(info);

 return b;
}

// One inline roster. The selected seat owns its search and paging state.
export function suggestedAwards(args){
 const {row,mode,select,loadStars,week}=args;
 const state=args.state||{view:args.suggestionView||'suggested',offset:0,query:''};
 const wrap=el('section',null,'tl-recommendations');
 const ticket=Symbol();state.ticket=ticket;
 const heading=el('strong',row.day===3?'Choose dice winner':row.playerKey?'Other eligible choices':'Suggested conductors');
 const search=el('input',null,'tl-roster-search');
 search.type='search';search.placeholder='Search all conductors';search.value=state.query;
 search.setAttribute('aria-label',search.placeholder);
 const filters=el('div',null,'tl-suggestion-filters'),notice=el('div',null,'tl-review-note');
 notice.setAttribute('role','status');
 const cards=el('div',null,'tl-suggestion-list'),pager=el('div',null,'tl-suggestion-pages');
 const prev=el('button','Previous'),next=el('button','Next'),range=literal('span','');
 prev.type=next.type='button';range.setAttribute('role','status');pager.append(prev,range,next);
 wrap.append(heading,filters,search,notice,cards,pager);
 const standout=[2,4].includes(row.day);
 let items=[],ceremony,loading=standout;
 const choose=(key,reason)=>{if(key!==row.playerKey)select(key,reason);};
 function render(){
  const view=state.view,q=state.query.toLocaleLowerCase().trim();
  heading.textContent=q?'Search results':row.day===3?'Choose dice winner':row.playerKey?'Other eligible choices':'Suggested conductors';
  let ranked=rankSuggestions(items,args,view),message='',review=[];
  if(row.day===0&&mode==='conserve'&&!ranked.length){
   const pool=items.filter(x=>x.player.key!==row.playerKey&&x.player.active!==false&&!x.awardsHold&&!x.until&&!x.assigned&&!x.future);
   const missing=pool.filter(x=>x.review);
   const scored=pool.filter(x=>x.vs!=null).sort((a,b)=>a.vs-b.vs||byWait(a,b));
   if(missing.length||scored.length>1&&scored[0].vs===scored[1].vs){
    review=missing;
    message=missing.length?'Missing Save Week scores for '+missing.length+' player'+(missing.length===1?'':'s')+'. Review before assigning.':'The closest savers are tied. Choose a conductor below.';
    ranked=scored.map(x=>({...x,metric:'vs',incomplete:!!missing.length}));
   }
  }
  if(loading)message='Loading Alliance Stars and Meteorite results…';
  else if(standout&&(!ceremony||ceremony.starsUnavailable))message='Alliance Stars unavailable.';
  else if(ceremony?.inferred)message='Week estimated from Alliance Duel standings.';
  const keys=new Set(ranked.map(x=>x.player.key));
  const other=items.filter(x=>x.player.active!==false&&x.player.key!==row.playerKey&&!keys.has(x.player.key));
  const list=q?[...ranked,...other].filter(x=>x.player.name.toLocaleLowerCase().includes(q)):row.day===3?other.filter(x=>!x.awardsHold&&!x.until&&!x.assigned&&!x.future):[...ranked,...review];
  if(state.offset>=list.length)state.offset=0;
  const page=list.slice(state.offset,state.offset+pageSize);
  cards.replaceChildren(...page.map(x=>keys.has(x.player.key)?recommendationCard(x,row,mode,week,choose,ranked,view):candidateButton(x,row,mode,week,choose)));
  if(!page.length&&!loading)cards.append(el('small',q?'No matching players.':'No eligible suggestions. Search the roster to review other players.'));
  notice.textContent=message;
  for(const control of filters.children)control.setAttribute('aria-pressed',String(control.dataset.metric===view));
  pager.hidden=list.length<=pageSize;prev.disabled=!state.offset;next.disabled=state.offset+pageSize>=list.length;
  range.textContent=page.length?number(state.offset+1)+'–'+number(state.offset+page.length)+' / '+number(list.length):'';
 }
 function move(delta){
  state.offset+=delta;render();
  const first=cards.querySelector('button:not(:disabled)');
  first?.focus({preventScroll:true});wrap.scrollIntoView({block:'start'});
 }
 prev.onclick=()=>move(-pageSize);next.onclick=()=>move(pageSize);
 search.oninput=()=>{state.query=search.value;state.offset=0;render();};
 if(standout)for(const [metric,title] of Object.entries(views)){
  const control=el('button',title);control.type='button';control.dataset.metric=metric;
  control.onclick=()=>{state.view=metric;state.offset=0;render();};filters.append(control);
 }
 function show(result){
  if(state.ticket!==ticket)return;
  ceremony=result;loading=false;items=candidates({...args,ceremony});render();
 }
 if(standout){
  notice.textContent='Loading Alliance Stars and Meteorite results…';
  loadStars().then(result=>show(result),()=>show(null));
 }else show(null);
 return wrap;
}
