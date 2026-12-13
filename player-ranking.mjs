// History is authorized on each open. Keep it local to the current profile.
import {incidentName} from './player-penalties.mjs?v=3';
const periods=['recent','lifetime'];
export const fields={vs:'Alliance Duel',strategy:'Win / Save strategy',donations:'Alliance Donations',storm:'Canyon/Desert Storm',siege:'Zombie Siege',
 loyalty:'Loyalty',volunteer:'Leadership service',meteorite:'Meteorite',penalties:'Penalties',balance:'Score limit and rounding'};
const activities={siege:'Zombie Siege · wave',vs:'Alliance Duel',donations:'Alliance Donations',meteorite:'Meteorite',desert:'Desert Storm',canyon:'Canyon Storm',
 'storm-5':'Storm no-show','storm-2':'Storm withdrawal'};
const el=(tag,label,cls)=>{
 const n=document.createElement(tag);if(label!=null)n.textContent=label;if(cls)n.className=cls;return n;
};
const fmt=(v,places=1)=>v.toLocaleString(document.documentElement.lang||'en',{minimumFractionDigits:places,maximumFractionDigits:places});
function stamp(date,year=true){
 const n=el('time',new Date(date+'T00:00:00Z').toLocaleDateString(document.documentElement.lang||'en',
  {month:'short',day:'numeric',year:year?'numeric':undefined,timeZone:'UTC'}));n.dateTime=date;return n;
}
const cents=x=>Math.round(x*100);
export function componentLabel(key,row){
 return key==='storm'&&row.parts?.recent?.stormBaseline?'Storm · neutral baseline':fields[key];
}
export function componentRows(current,previous){
 const read=(row,key)=>{
  const p=row.parts[key],values={};
  for(const k of Object.keys(fields))if(Number.isFinite(p[k]))values[k]=cents(p[k]);
  values.balance=cents(row[key])-Object.values(values).reduce((a,b)=>a+b,0);
  return values;
 };
 const now=periods.map(k=>read(current,k)),prior=previous?.parts?periods.map(k=>read(previous,k)):null;
 return Object.keys(fields).filter(k=>[...now,...(prior||[])].some(p=>p[k]!==undefined&&(p[k]!==0||['vs','donations','strategy','storm','loyalty','siege'].includes(k))))
 .map(k=>({key:k,cells:now.map((p,i)=>({points:p[k]==null?null:p[k]/100,change:prior?((p[k]||0)-(prior[i][k]||0))/100:null}))}));
}
function movement(value,digits=1){
 const n=el('span',value===0?'—':(value>0?'↑ ':'↓ ')+fmt(Math.abs(value),digits),'rank-delta');
 n.dataset.direction=value>0?'up':value<0?'down':'flat';n.dir='ltr';return n;
}
export function comparison(rows,i){
 const next=rows[i+1];
 return next&&Date.parse(rows[i].week)-Date.parse(next.week)===604800000?next:null;
}
function metric(current,previous,k){
 const box=el('div',null,'rank-metric'),line=el('div'),note=el('div');
 const rank=k+'Rank',num=el('strong','#'+current[rank]);num.dir='ltr';
 line.append(num,el('b',fmt(current[k])),el('span','Points'));
 if(previous){
  note.append(movement(previous[rank]-current[rank],0),el('span','Rank'),
   movement((cents(current[k])-cents(previous[k]))/100),el('span','Points'));
 }else note.append(el('span','First recorded week'));
 box.append(el('h3',k==='recent'?'Recent':'Lifetime'),line,note);
 return box;
}
function detail(row,previous){
 const content=el('div',null,'rank-detail');
 if(row.parts){
  for(const item of componentRows(row,previous)){
   const line=el('div',null,'rank-line');
   line.append(el('span',componentLabel(item.key,row)));
   for(const cell of item.cells){
    const n=el('div');n.append(el('b',cell.points===null?'—':fmt(cell.points,2)));
    if(cell.change)n.append(movement(cell.change,2));
    line.append(n);
   }
   content.append(line);
  }
 }
 if(row.entries?.length){
  const activity=el('div',null,'rank-activity');activity.append(el('h4','Recorded activity'));
  for(const [day,type,value] of row.entries){
   const line=el('div'),label=activities[type]||incidentName(type)||fields.penalties;
   line.append(stamp(day,false),el('span',label));
   if(value!=null)line.append(el('b',(type==='meteorite'?'#':'')+fmt(value,0)));
   activity.append(line);
  }
  content.append(activity);
 }
 return content;
}
export function renderRanking(panel,{timeline,today}){
 panel.replaceChildren();
 const current=timeline[0],previous=comparison(timeline,0);
 if(!current){panel.append(el('p','No rating recorded yet.'));return;}
 if(current.through===today){
  const pair=el('div',null,'rank-pair');
  for(const k of periods)pair.append(metric(current,previous,k));
  panel.append(pair);
  if(current.loyaltyStart){
   const loyalty=el('div',null,'rank-service');
   loyalty.append(el('span','Loyalty start'),stamp(current.loyaltyStart),el('span','Credited days'),el('b',fmt(current.loyaltyDays,0)));
   panel.append(loyalty);
  }
 }
 const head=el('div',null,'rank-line rank-head');
 head.append(el('h3','Weekly history'),el('b','Recent'),el('b','Lifetime'));panel.append(head);
 timeline.forEach((week,i)=>{
  const prior=comparison(timeline,i),block=el('details'),summary=el('summary',null,'rank-line'),range=el('span');
  range.append(stamp(week.week,false),el('span','–'),stamp(week.through));
  if(week.through===today)range.append(el('small','Live'));
  summary.append(range);
  for(const key of periods){
   const value=el('div'),rank=el('span','#'+week[key+'Rank']);rank.dir='ltr';
   value.append(rank,el('b',fmt(week[key])));
   if(prior)value.append(movement((cents(week[key])-cents(prior[key]))/100));
   summary.append(value);
  }
  block.append(summary);
  const expand=()=>{if(block.open&&block.childElementCount===1)block.append(detail(week,prior));};
  block.ontoggle=expand;block.open=i===0;expand();panel.append(block);
 });
}
