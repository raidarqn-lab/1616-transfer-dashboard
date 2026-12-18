import {scoreWeekLabel} from './score-week-navigation.mjs?v=dashboard-1';
import {inScoreService} from './score-service.mjs?v=1';
export const DONATION_DAILY_MINIMUM=5000;
export const DONATION_WEEKLY_MINIMUM=DONATION_DAILY_MINIMUM*7;
const shift=(key,n)=>{const d=new Date(key+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
export const donationWeekDates=week=>Array.from({length:7},(_,i)=>shift(week,i));
export function donationWeekPerformance(player,week,minimum=DONATION_WEEKLY_MINIMUM){
 const raw=player.daily?.donations?.weeklyTotal;
 const total=raw==null||raw===''?null:Number(raw),recorded=total!==null&&Number.isFinite(total)&&total>=0;
 if(!inScoreService(player,week,{days:7}))return {week,minimum,total:recorded?total:null,recorded,status:'excused',remaining:null};
 return {week,minimum,total:recorded?total:null,recorded,status:!recorded?'missing':total>=minimum?'met':'below',remaining:recorded?Math.max(0,minimum-total):null};
}
export function mergeDonationScores(players,response){
 if(!Array.isArray(response?.players)||!response.week||!response.today)throw Error('Weekly donations are unavailable. Refresh to retry.');
 const map=new Map(response.players.map(p=>[String(p.key),p]));
 return players.map(p=>{const score=map.get(String(p.key));if(!score)throw Error('The NvSP roster changed while donations were loading. Refresh to retry.');return {...p,daily:{...p.daily,donations:{weeklyTotal:score.weeklyTotal}}};});
}

// The profile feed is newest first. Only confirmed weekly records are
// comparable to the weekly goal. Legacy daily imports can overlap them.
export function donationHistory(full){
 const weeks=new Map();
 for(const record of full.activity||[]){
  if(record.metric!=='donations'||record.period!=='week'||!/^\d{4}-\d\d-\d\d$/.test(record.date))continue;
  const date=new Date(record.date+'T00:00:00Z');
  if(!Number.isFinite(date.getTime())||shift(record.date,0)!==record.date)continue;
  const week=shift(record.date,-((date.getUTCDay()+6)%7));
  if(weeks.has(week))continue;
  const player={scoreService:full.scoreService,daily:{donations:{weeklyTotal:record.score}}};
  weeks.set(week,{...donationWeekPerformance(player,week),record});
 }
 return [...weeks.values()].sort((a,b)=>b.week.localeCompare(a.week));
}

const format=value=>value==null?'—':value.toLocaleString('en-US');
const labels={met:'Target met',below:'Below target',missing:'Not recorded',excused:'Excused'};
function el(tag,text,cls){
 const node=document.createElement(tag);
 if(text!=null)node.textContent=text;
 if(cls)node.className=cls;
 return node;
}
function overview(stats,history,onSelect){
 const root=el('section',null,'dn-overview');
 root.setAttribute('aria-label',history?'Weekly donations':'NvSP donation overview');
 const goal=el('div',null,'dn-goal'),value=el('div');
 value.append(el('span','Weekly Minimum'),el('strong',format(DONATION_WEEKLY_MINIMUM)),el('small','5,000 × 7 days · Monday–Sunday'));
 goal.append(value);
 const breakdown=el('div',null,'dn-breakdown'),track=el('div',null,'dn-distribution'),filters=el('div',null,'dn-filters');
 track.setAttribute('aria-hidden','true');
 filters.setAttribute('role','group');filters.setAttribute('aria-label','Filter');
 const counts={all:stats.length,met:0,below:0,missing:0,excused:0};
 for(const row of stats)counts[row.status]++;
 const buttons=new Map();
 function select(key){
  for(const [status,button] of buttons)button.setAttribute('aria-pressed',String(status===key));
  onSelect(key);
 }
 for(const [status,n] of Object.entries(counts)){
  if(status!=='all'&&n===0&&history)continue;
  if(status!=='all'&&n){
   const segment=el('span');segment.dataset.tone=status;segment.style.flexGrow=String(n);track.append(segment);
  }
  const label=status==='all'?(history?'All weeks':'All players'):labels[status];
  const button=el('button');button.type='button';button.dataset.tone=status;
  button.setAttribute('aria-pressed',String(status==='all'));
  button.append(el('span',label),el('strong',format(n)));
  button.disabled=!n;
  button.onclick=()=>select(status);
  filters.append(button);buttons.set(status,button);
 }
 breakdown.append(filters,track);root.append(goal,breakdown);
 return root;
}

export function donationScore(stats,edit){
 const box=el('div',null,'dn-score');
 box.dataset.tone=stats.status;
 const number=el(edit?'button':'strong',stats.recorded?format(stats.total):edit?'Add total':'—','dn-number');
 if(edit){
  number.type='button';number.setAttribute('aria-label','Edit weekly donations for '+edit.name);
  number.onclick=edit.open;
 }
 const meter=el('span',null,'dn-track'),fill=el('span');
 meter.setAttribute('aria-hidden','true');
 fill.style.width=(stats.status==='excused'?0:Math.min(100,100*(stats.total||0)/stats.minimum))+'%';
 meter.append(fill);
 box.append(number,meter);
 return box;
}

export function donationStatus(stats){
 const badge=el('span',stats.status==='excused'?'Partial week · Excused':labels[stats.status],'dn-status');
 badge.dataset.tone=stats.status;
 if(stats.remaining>0)badge.append(el('small','−'+format(stats.remaining)));
 return badge;
}

export function renderDonationOverview(stats,results){
 const rows=Array.from(results.querySelectorAll('.donation-weekly-grid tbody tr'));
 const count=results.querySelector('.view-count'),empty=el('p','No matching players','dn-empty');
 empty.hidden=rows.length>0;
 const root=overview(stats,false,status=>{
  let shown=0;
  for(const row of rows){
   row.hidden=status!=='all'&&row.dataset.tone!==status;
   if(!row.hidden)shown++;
  }
  count.textContent=shown+' of '+stats.length+' NvSP players';
  empty.hidden=!!shown;
 });
 results.prepend(root);results.append(empty);
}

export function renderPlayerDonations(body,full,details){
 const weeks=donationHistory(full);
 const section=el('section',null,'dn-history'),grid=el('div',null,'dn-weeks');
 const more=el('button','Show more weeks','dn-more');more.type='button';
 let selected='all',limit=8;
 function paint(){
  const filtered=weeks.filter(row=>selected==='all'||row.status===selected);
  grid.replaceChildren();
  for(const stats of filtered.slice(0,limit)){
   const row=el('article',null,'dn-week'),info=details(stats.record);
   const date=el('time',scoreWeekLabel(stats.week));date.dateTime=stats.week;
   row.append(date,donationScore(stats),donationStatus(stats),info);
   grid.append(row);
  }
  more.hidden=filtered.length<=limit;
  if(!weeks.length)grid.append(el('p','No confirmed activity yet','dn-empty'));
 }
 more.onclick=()=>{limit+=8;paint();};
 section.append(overview(weeks,true,status=>{selected=status;limit=8;paint();}),grid,more);
 body.append(section);paint();
}
