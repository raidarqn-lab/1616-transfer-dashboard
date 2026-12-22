import {inScoreService} from './score-service.mjs?v=1';
import {dayLimits,vsBand,DEFAULT_MINIMUM} from './vs-daily-limits.mjs?v=1';
export const VS_DAILY_MINIMUM=DEFAULT_MINIMUM;
const themes=['Radar Training','Base Expansion','Age of Science','Train Heroes','Total Mobilization','Enemy Buster'];
const weekdays=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const iso=date=>date.toISOString().slice(0,10);
const dateAt=key=>new Date(key+'T00:00:00Z');
const shift=(key,n)=>{const d=dateAt(key);d.setUTCDate(d.getUTCDate()+n);return iso(d);};
const monday=key=>shift(key,-((dateAt(key).getUTCDay()+6)%7));
const weekDates=week=>Array.from({length:6},(_,i)=>shift(week,i));
const usDate=key=>key.slice(5,7)+'/'+key.slice(8,10)+'/'+key.slice(0,4);
const isVsDay=key=>/^\d{4}-\d{2}-\d{2}$/.test(key)&&Number.isFinite(dateAt(key).getTime())&&iso(dateAt(key))===key&&dateAt(key).getUTCDay()!==0;

export function vsScoreStatus(value,minimum=VS_DAILY_MINIMUM){
 return vsBand(value,{min:minimum,max:null});
}

// Live podiums stop at today. Train awards always compare all six dates.
// A missing or low day can never be offset by overspending on another day.
export function saveWeekResult(player,week,scores,today,limits,mode='hold'){
 const dates=weekDates(week).filter(date=>!today||date<=today);
 if(!dates.length)return null;
 let total=0,target=0;
 for(const [day,date] of dates.entries()){
  const value=scores?.[date],rule=dayLimits(mode,limits,day);
  if(vsBand(value,rule)!=='good'||!inScoreService(player,date,{score:value}))return null;
  target+=rule.min;
  total+=Number(value);
 }
 return {total,excess:total-target};
}
export function vsDayLabel(key){
 const i=(dateAt(key).getUTCDay()+6)%7;
 return `${weekdays[i]} - ${themes[i]} (${usDate(key)})`;
}
export function vsWeekPerformance(player,week,minimum=VS_DAILY_MINIMUM,today=iso(new Date()),targets={}){
 const days={...player.vsRankHistory,...player.daily?.vs?.days},previousWeek=shift(week,-7),recentStart=shift(today,-29);
 const lows=dates=>dates.filter(key=>key<=today&&inScoreService(player,key,{score:days[key]})&&vsScoreStatus(days[key],targets[key]??minimum)==='low');
 const belowDays=lows(weekDates(week)),previousBelowDays=lows(weekDates(previousWeek));
 const triggerDays=[...previousBelowDays,...belowDays];
 const recentBelowDays=lows(Object.keys(days).filter(key=>isVsDay(key)&&key>=recentStart&&key<=today).sort());
 const entries=dates=>dates.map(date=>({date,label:vsDayLabel(date),score:Number(days[date]),target:targets[date]??minimum}));
 return {week,previousWeek,today,recentStart,minimum,belowDays,previousBelowDays,triggerDays,recentBelowDays,
  recorded:weekDates(week).filter(key=>key<=today&&inScoreService(player,key,{score:days[key]})&&vsScoreStatus(days[key],minimum)!=='missing').length,
  needsRankReview:triggerDays.length>=2,triggerEntries:entries(triggerDays),recentEntries:entries(recentBelowDays)};
}

// Read historical weeks through the existing authenticated roster reader.
// Match stable record keys; never replace current names, membership or weekly totals.
export async function loadVsPerformanceHistory(players,weeks,loadWeek){
 const daysByKey=new Map(players.filter(p=>p.key).map(p=>[p.key,{}]));
 for(const week of [...new Set(weeks)]){
  const roster=await loadWeek(week);
  if(!Array.isArray(roster))throw Error('VS history could not be read.');
  for(const profile of roster){const days=daysByKey.get(profile.key);if(!days)continue;
   for(const day of weekDates(week))if(Object.hasOwn(profile.daily?.vs?.days||{},day))days[day]=profile.daily.vs.days[day];
  }
 }
 return players.map(player=>({...player,vsRankHistory:{...daysByKey.get(player.key),...player.vsRankHistory}}));
}
export const previousVsWeek=week=>shift(week,-7);
export function recentVsHistoryWeeks(today=iso(new Date())){
 const start=shift(today,-29),weeks=[];for(let week=monday(start);week<=today;week=shift(week,7))if(shift(week,5)>=start)weeks.push(week);return weeks;
}

let activeDismiss=null,hintSequence=0;
export function createRankReviewFlag(document,performance,{loadHistory,playerName='Player'}={}){
 if(!performance.needsRankReview)return null;
 const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const flag=el('button');flag.type='button';flag.className='vs-rank-review-flag';
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
 const pole=document.createElementNS(svg.namespaceURI,'path');pole.setAttribute('d','M5 3v18');pole.setAttribute('fill','none');pole.setAttribute('stroke','currentColor');pole.setAttribute('stroke-width','2');pole.setAttribute('stroke-linecap','round');
 const cloth=document.createElementNS(svg.namespaceURI,'path');cloth.setAttribute('d','M6 4c4-3 8 3 13 0v10c-5 3-9-3-13 0Z');cloth.setAttribute('fill','currentColor');svg.append(pole,cloth);flag.append(svg,el('span','Demote in rank'));
 const custom=performance.triggerEntries.some(e=>e.target!==performance.minimum);
 const explanation='Two or more days below the daily minimum across this week and the previous week.';
 flag.setAttribute('aria-label',custom?playerName+' · '+explanation:`${playerName}: Demote in rank. ${performance.triggerDays.length} recorded days below ${performance.minimum===7200000?'7.2M':performance.minimum.toLocaleString('en-US')} across the selected week and previous week. Show explanation.`);
 const view=document.defaultView;let tip=null,hovered=false,focused=false,leaveTimer=null,loaded=!loadHistory;
 const hide=()=>{clearTimeout(leaveTimer);if(activeDismiss===dismiss)activeDismiss=null;tip?.remove();tip=null;flag.removeAttribute('aria-describedby');view.removeEventListener('scroll',scroll,true);view.removeEventListener('resize',dismiss);document.removeEventListener('keydown',escape);document.removeEventListener('pointerdown',outside,true);};
 const dismiss=()=>{hovered=false;focused=false;hide();};
 const escape=e=>{if(e.key==='Escape')dismiss();};
 const outside=e=>{if(!flag.contains(e.target)&&!tip?.contains(e.target))dismiss();};
 const scroll=e=>{if(!tip?.contains(e.target))dismiss();};
 const leave=()=>{clearTimeout(leaveTimer);leaveTimer=setTimeout(()=>{if(!hovered&&!focused&&!tip?.contains(document.activeElement))hide();},150);};
 const position=()=>{if(!tip)return;const box=flag.getBoundingClientRect(),size=tip.getBoundingClientRect(),gap=8;tip.style.left=Math.max(gap,Math.min(box.left,view.innerWidth-size.width-gap))+'px';tip.style.top=Math.max(gap,box.top-size.height-gap>=gap?box.top-size.height-gap:Math.min(box.bottom+gap,view.innerHeight-size.height-gap))+'px';};
 const list=(entries,title)=>{const section=el('section'),heading=el('h4',title),ul=el('ul');for(const entry of entries){const li=el('li');li.append(el('span',entry.label),el('b',entry.score.toLocaleString('en-US')+(entry.target!==VS_DAILY_MINIMUM?' / '+entry.target.toLocaleString('en-US'):'')));ul.append(li);}section.append(heading,ul);return section;};
 const paint=(error=false)=>{
  if(!tip)return;tip.replaceChildren(el('strong','Demote in rank'));
  const reason=el('p',custom?explanation:`${performance.triggerDays.length} recorded days below ${performance.minimum.toLocaleString('en-US')} across two weeks. The flag appears at 2 days.`);reason.className='vs-rank-reason';
  const counts=el('p',`Week of ${usDate(performance.week)}: ${performance.belowDays.length} · Previous week: ${performance.previousBelowDays.length}`);counts.className='vs-rank-counts';tip.append(reason,counts);
  const content=el('div');content.className='vs-rank-history';content.tabIndex=0;content.setAttribute('aria-label','Low-score dates and scores');
  if(!loaded||error){content.append(list(performance.triggerEntries,'Days triggering this flag'));content.append(el('p',error?'The past month could not be loaded. Close and reopen this flag to retry.':'Loading the past month…'));}
  else{const older=performance.triggerEntries.filter(e=>e.date<performance.recentStart);if(older.length)content.append(list(older,'Flag dates outside the past month'));
   content.append(list(performance.recentEntries,`Last 30 days · ${usDate(performance.recentStart)}–${usDate(performance.today)}`));if(!performance.recentEntries.length)content.append(el('p','No recorded days below minimum in the past 30 days.'));
  }
  tip.append(content,el('small','Only recorded daily scores count. Rank changes stay manual.'));position();
 };
 const show=()=>{
  clearTimeout(leaveTimer);if(tip)return;activeDismiss?.();activeDismiss=dismiss;tip=el('div');tip.className='vs-rank-review-hint';tip.id='vs-rank-hint-'+(++hintSequence);tip.setAttribute('role','tooltip');(flag.closest('dialog')||document.body).append(tip);flag.setAttribute('aria-describedby',tip.id);
  tip.onpointerenter=()=>{hovered=true;};tip.onpointerleave=()=>{hovered=false;leave();};tip.onfocusout=leave;
  view.addEventListener('scroll',scroll,true);view.addEventListener('resize',dismiss);document.addEventListener('keydown',escape);document.addEventListener('pointerdown',outside,true);paint();
  if(!loaded){const shown=tip;Promise.resolve().then(loadHistory).then(next=>{performance=next;loaded=true;if(tip===shown)paint();}).catch(()=>{if(tip===shown)paint(true);});}
 };
 flag.onpointerenter=()=>{hovered=true;show();};flag.onpointerleave=e=>{hovered=!!tip?.contains(e.relatedTarget);leave();};flag.onfocus=()=>{focused=true;show();};flag.onblur=()=>{focused=false;leave();};flag.onclick=show;
 return flag;
}

