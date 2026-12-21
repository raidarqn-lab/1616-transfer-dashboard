import {dayLimits,vsBand,limitLabel} from './vs-daily-limits.mjs?v=1';
import {serverDay} from './member-absences-core.mjs?v=server-utc2-1';
import {inScoreService} from './score-service.mjs?v=1';
import {VS_DAILY_MINIMUM as DAILY_TARGET} from './vs-performance.mjs?v=service-1';
import {bindWeekProtection,protectionRule} from './vs-train-protection.mjs?v=weeks-1';
export {DAILY_TARGET};
const DAY=86400000;
const days=['Mon','Tue','Wed','Thu','Fri','Sat'];
const themes=['Radar Training','Base Expansion','Age of Science','Train Heroes','Total Mobilization','Enemy Buster'];
const shift=(date,n)=>new Date(Date.parse(date+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
const validDate=date=>typeof date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date+'T00:00:00Z'))&&shift(date,0)===date;
const monday=date=>shift(date,-((new Date(date+'T00:00:00Z').getUTCDay()+6)%7));
const score=value=>['number','string'].includes(typeof value)&&String(value).trim()!==''&&Number.isFinite(Number(value))&&Number(value)>=0?Number(value):null;
const dateLabel=date=>new Date(date+'T00:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
const exact=value=>value===null?'Not recorded':Math.round(value).toLocaleString('en-US');
const compact=value=>value===null?'—':value>=1e6?(value/1e6).toLocaleString('en-US',{maximumFractionDigits:2})+'M':exact(value);
// A rounded value on the wrong side of a boundary contradicts the badge.
// The exact score remains available in the button label and score details.
function dailyLabel(points,{min=DAILY_TARGET,max=null}={}){
 const label=compact(points);
 if(points<min&&label===compact(min))return '<'+label;
 if(max!==null&&points>max&&label===compact(max))return '>'+label;
 return label;
}
// The profile API returns current records newest first. Deduplicate each period
// before calculating: a weekly total must never be added to its daily scores.
export function buildVsWeeks(activity=[],player={}){
 const periods=new Map(),weeks=new Map();
 for(const item of activity){if(item.metric!=='vs'||!['day','week'].includes(item.period)||!validDate(item.date))continue;
  if(item.period==='day'&&new Date(item.date+'T00:00:00Z').getUTCDay()===0)continue;
  const key=item.period+':'+(item.period==='week'?monday(item.date):item.date);if(!periods.has(key))periods.set(key,{...item,score:score(item.score)});
 }
 for(const record of periods.values()){
  const start=monday(record.date);if(!weeks.has(start))weeks.set(start,{start,days:Array.from({length:6},(_,i)=>({date:shift(start,i),label:days[i],theme:themes[i],score:null,record:null})),weekly:null});
  const week=weeks.get(start);if(record.period==='week')week.weekly=record;else Object.assign(week.days[Math.round((Date.parse(record.date)-Date.parse(start))/DAY)],{score:record.score,record});
 }
 return [...weeks.values()].sort((a,b)=>b.start.localeCompare(a.start)).map(week=>{
  for(const day of week.days)day.excused=!inScoreService(player,day.date,{score:day.score});
  const recorded=week.days.filter(d=>d.score!==null),dailyTotal=recorded.reduce((sum,d)=>sum+d.score,0),reported=week.weekly?.score??null;
  return {...week,recorded:recorded.length,dailyTotal:recorded.length?dailyTotal:null,total:reported??(recorded.length?dailyTotal:null),complete:reported!==null||recorded.length===6,totalSource:reported!==null?'reported':recorded.length===6?'daily':'partial',partialService:!inScoreService(player,week.start,{days:6}),below:recorded.filter(d=>!d.excused&&d.score<DAILY_TARGET).length};
 });
}
export function summarizeVsWeeks(weeks,today='9999-12-31'){
 const daily=weeks.flatMap(w=>w.days).filter(d=>d.date<=today&&!d.excused&&d.score!==null),complete=weeks.filter(w=>!w.partialService&&w.complete&&w.total!==null&&w.days[5].date<today),met=daily.filter(d=>d.score>=(d.limit?.min??DAILY_TARGET)).length;
 return {days:daily.length,average:daily.length?daily.reduce((sum,d)=>sum+d.score,0)/daily.length:null,best:daily.length?Math.max(...daily.map(d=>d.score)):null,met,rate:daily.length?Math.round(met/daily.length*100):null,weeklyAverage:complete.length?complete.reduce((sum,w)=>sum+w.total,0)/complete.length:null,completeWeeks:complete.length};
}
export function filterVsWeeks(weeks,{range='all',query='',status='all',today=serverDay()}={}){
 const start=range==='all'?null:shift(monday(today),-(Number(range)-1)*7),words=query.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
 return weeks.filter(w=>{
  if(start&&(w.start<start||w.start>monday(today)))return false;
  if(status==='below'&&!w.below||status==='missing'&&w.recorded===6||status==='complete'&&!w.complete)return false;
  const text=[w.start,dateLabel(w.start),w.weekly?.bounty,...w.days.flatMap(d=>[d.date,dateLabel(d.date),d.label,d.theme,d.record?.bounty])].join(' ').toLocaleLowerCase();return words.every(word=>text.includes(word));
 });
}
const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text!=null)node.textContent=text;if(cls)node.className=cls;return node;};
export function renderPlayerVs(root,full,{call,onProtectionSaved,today=serverDay()}={}){
 const weeks=buildVsWeeks(full.activity,full),shell=el('section',null,'player-vs-dashboard');shell.setAttribute('aria-label','Alliance Duel performance');root.append(shell);
 const heading=el('div',null,'pvs-history-heading'),filters=el('button','Filter');
 const key=el('div',null,'pvs-key');
 key.append(el('strong','Daily limits'),el('span','✓','pvs-met'),el('span','Target met'),el('span','↓','pvs-under'),el('span','Under'));
 if(call){
  const help=el('details',null,'pvs-help');
  help.append(el('summary','Health excuse'),el('p','Select Health to protect a day from train rotation penalties. Select Protected to undo. Scores and ranks stay the same.'));
  help.append(el('p',protectionRule));
  key.append(help);
 }
 heading.append(key,filters);shell.append(heading);
 const tools=el('div',null,'pvs-tools'),search=el('input'),range=el('select'),status=el('select');search.type='search';search.placeholder='Search date, theme or source…';search.setAttribute('aria-label','Search VS history');
 const select=(input,label,options)=>{input.setAttribute('aria-label',label);for(const [value,text] of options){const option=el('option',text);option.value=value;input.append(option);}const wrap=el('label',label);wrap.append(input);return wrap;};
 const searchWrap=el('label','Find a week');searchWrap.append(search);tools.append(searchWrap,select(range,'Time range',[['all','Available history'],['4','Last 4 weeks'],['8','Last 8 weeks'],['12','Last 12 weeks']]),select(status,'Show',[['all','All weeks'],['below','Below-target days'],['missing','Missing daily records'],['complete','Complete totals']]));shell.append(tools);
 filters.type='button';filters.setAttribute('aria-controls','pvs-tools');tools.id='pvs-tools';
 function toggleFilters(open){tools.hidden=!open;filters.setAttribute('aria-expanded',String(open));}
 filters.onclick=()=>toggleFilters(tools.hidden);toggleFilters(false);
 const summary=el('div',null,'pvs-summary'),basis=el('p',null,'pvs-basis'),list=el('div',null,'pvs-weeks'),panel=el('section',null,'pvs-record-panel'),more=el('button','Show more weeks','pvs-more');
 panel.hidden=true;panel.tabIndex=-1;panel.setAttribute('aria-label','Selected VS record');more.type='button';
 shell.prepend(summary);shell.append(panel,list,more,basis);
 let visible=8,filtered=[];
 const recordDetails=(week,day,opener)=>{
  const record=day?.record||week.weekly,value=day?day.score:week.total;panel.replaceChildren();panel.hidden=false;
  const top=el('div',null,'pvs-panel-heading'),title=el('h3',day?day.theme+' · '+dateLabel(day.date):'Week of '+dateLabel(week.start)),close=el('button','Close details');close.type='button';close.onclick=()=>{panel.hidden=true;opener.focus();};top.append(title,close);panel.append(top);
  const facts=el('dl');for(const [label,valueText] of [['Score',exact(value)],['Period',day?'Daily score':week.totalSource==='reported'?'Reported weekly total':week.complete?'Total of six daily scores':'Partial total · '+week.recorded+'/6 days'],['Source',record?.bounty||(day?'Not recorded':'Calculated from recorded daily scores')]]){const pair=el('div');pair.append(el('dt',label),el('dd',valueText));facts.append(pair);}panel.append(facts);
  if(day&&opener.closest('.vs-over-cell'))panel.append(el('p',protectionRule));
  else if(day)panel.append(el('p',day.excused?'Excused':day.score===null?'No recorded score for this day.':({low:'Under',over:'Above maximum',good:'Within limits'})[vsBand(day.score,day.limit??{min:DAILY_TARGET,max:null})]));
  if(day?.limit)panel.append(el('strong',limitLabel(day.limit)));
  const evidence=(full.bounties||[]).find(b=>record&&b.bounty===record.bounty&&b.gameDate===record.date);if(evidence){panel.append(el('p',[evidence.state?('Review: '+evidence.state):'',evidence.fileCount!=null?(evidence.fileCount+' screenshots'):'',evidence.reviewedAt?('Reviewed '+new Date(evidence.reviewedAt).toLocaleString()):''].filter(Boolean).join(' · ')));if(evidence.reviewNote)panel.append(el('p',evidence.reviewNote));}
  panel.focus();
 };
 const rows=new Map();
 let loading=0;
 // Limit concurrent week reads. Reuse the same controls and revisions through
 // filtering, and never request history hidden behind “Show more weeks”.
 function pump(){
  for(const row of rows.values()){
   if(loading>=2||!shell.isConnected)return;
   if(!row.line.isConnected||!row.load)continue;
   const load=row.load;row.load=null;loading++;
   void load().finally(()=>{loading--;pump();});
  }
 }
 function dayLabel(i){
  const label=el('span',null,'pvs-day-label');
  label.append(el('span','Day'),' '+(i+1));return label;
 }
 function makeRow(week){
  const line=el('tr',null,'pvs-week'),feedback=el('tr',null,'pvs-feedback'),message=el('td');
  const row={line,feedback},label=el('th'),plan=el('span',null,'pvs-plan'),status=el('div'),strategyStatus=el('div');
  label.scope='row';label.append(el('time',dateLabel(week.start)),plan);
  label.firstChild.dateTime=week.start;line.append(label);
  message.colSpan=8;feedback.append(message);message.append(strategyStatus,status);
  status.setAttribute('role','status');strategyStatus.setAttribute('role','status');
  const header={week:week.start,playerView:true,onProtectionSaved:response=>onProtectionSaved?.(week.start,response)};
  const profile={key:full.key,name:full.name,scoreService:full.scoreService,daily:{vs:{days:Object.fromEntries(week.days.map(day=>[day.date,day.score]))}}};
  const updates=[],bind=call?bindWeekProtection(status,header,call):null;
  header.updateProtection=()=>updates.forEach(update=>update());
  week.days.forEach((day,i)=>{
   const recorded=day.score!==null,under=recorded&&day.score<DAILY_TARGET;
   const cell=el('td'),box=el('div',null,'pvs-cell'),value=el(recorded?'button':'span',null,'pvs-day');
   cell.dataset.state=day.excused?'excused':!recorded?'missing':under?'below':'met';
   const description=day.excused?'Excused':!recorded?'Not recorded':under?'Below target':'Target met';
   const number=el('strong',dailyLabel(day.score));
   if(recorded&&!day.excused){
    const mark=el('span',under?'↓':'✓','pvs-mark');mark.setAttribute('aria-hidden','true');number.prepend(mark);
   }
   value.append(number);
   if(day.excused)value.append(el('small','Excused'));
   const title=[dateLabel(day.date),day.theme,recorded?exact(day.score):null,description].filter(Boolean).join(' · ');
   value.title=title;value.setAttribute('aria-label',title);
   if(recorded){
    value.type='button';value.onclick=()=>recordDetails(week,day,value);
    if(bind&&!day.excused)updates.push(bind(box,value,profile,day.date,day.score));
   }
   box.append(value);cell.append(dayLabel(i),box);line.append(cell);
  });
  const last=el('td'),total=el('button',null,'pvs-week-total');
  total.type='button';total.append(el('strong',compact(week.total)));
  if(week.complete)total.append(el('small','Weekly total','pvs-total-label'));
  else total.append(el('small',week.recorded+'/6 daily scores'));
  total.title=exact(week.total);total.setAttribute('aria-label','View total for week of '+dateLabel(week.start)+': '+exact(week.total));
  total.onclick=()=>recordDetails(week,null,total);last.append(total);line.append(last);
  if(call){
   plan.textContent='…';
   const loadPlan=async()=>{
    strategyStatus.replaceChildren();
    try{
     const {mode,limits}=await call({action:'profile',profileOperation:'week-get',week:week.start});
     if(!['hold','win','unset'].includes(mode))throw Error();
     plan.dataset.mode=header.holdMode=mode;header.limits=limits;
     week.days.forEach((day,i)=>{
      day.limit=dayLimits(mode,limits,i);
      if(day.excused||day.score===null)return;
      const button=line.children[i+1].querySelector('button.pvs-day');
      const band=vsBand(day.score,day.limit);
      const description=band==='over'?'Above maximum':band==='low'?'Below target':'Target met';
      button.title=[dateLabel(day.date),day.theme,exact(day.score),description,limitLabel(day.limit)].join(' · ');
      button.querySelector('strong').lastChild.textContent=dailyLabel(day.score,day.limit);
     });
     week.below=week.days.filter(d=>!d.excused&&vsBand(d.score,d.limit)==='low').length;
     updateSummary();
     plan.textContent=mode==='hold'?'Hold':mode==='win'?'Win':'Not set';
     header.updateProtection();
    }catch{
     plan.textContent='Unavailable';
     const retry=el('button','Retry');retry.type='button';retry.onclick=loadPlan;
     strategyStatus.append(el('span','Weekly Alliance Duel strategy'),retry);
    }
   };
   row.load=()=>updates.length?Promise.all([loadPlan(),header.loadProtection()]):loadPlan();
  }
  return row;
 }
 function updateSummary(){
  const stats=summarizeVsWeeks(filtered,today);
  summary.replaceChildren();
  for(const [label,raw,note] of [
   ['Weekly average',stats.weeklyAverage,'Completed weeks · '+stats.completeWeeks],
   ['Average daily VS',stats.average,stats.days+' recorded days'],
   ['Daily target met',stats.rate===null?'—':stats.rate+'%',stats.met+' of '+stats.days+' recorded days'],
   ['Best recorded day',stats.best,'Daily scores only']
  ]){
   const card=el('div',null,'pvs-stat'),number=el('strong',typeof raw==='string'?raw:compact(raw));
   if(typeof raw==='number')number.title=exact(raw);
   card.append(el('span',label),number,el('small',note));summary.append(card);
  }
 }
 function paint(){
  filtered=filterVsWeeks(weeks,{range:range.value,query:search.value,status:status.value,today});
  updateSummary();
  basis.textContent='Daily scores use each week’s targets. Missing scores are excluded. Recorded zeroes count.';
  panel.hidden=true;list.replaceChildren();
  if(!filtered.length){const empty=el('div',null,'pvs-empty');empty.append(el('h3',weeks.length?'No matching weeks':'No VS scores recorded yet'),el('p',weeks.length?'Try a different date, theme or filter.':'Recorded daily and weekly scores will appear here.'));if(weeks.length){const reset=el('button','Clear filters');reset.type='button';reset.onclick=()=>{search.value='';range.value='all';status.value='all';visible=8;paint();};empty.append(reset);}list.append(empty);}
  if(filtered.length){
   const table=el('table',null,'pvs-grid'),head=table.createTHead().insertRow(),body=table.createTBody();
   table.setAttribute('aria-label','Weekly breakdown');
   const label=el('th','Week');label.append(' ('+filtered.length+')');head.append(label);
   days.forEach((day,i)=>{
    const th=el('th');th.append(dayLabel(i),el('small',day));head.append(th);
   });
   head.append(el('th','Weekly total'));
   for(const th of head.cells)th.scope='col';
   for(const week of filtered.slice(0,visible)){
    if(!rows.has(week))rows.set(week,makeRow(week));
    const row=rows.get(week);body.append(row.line,row.feedback);
   }
   list.append(table);pump();
  }
  const active=!!search.value||range.value!=='all'||status.value!=='all';
  filters.classList.toggle('active',active);
  more.hidden=filtered.length<=visible;more.textContent='Show more weeks ('+Math.max(0,filtered.length-visible)+' remaining)';
 }
 search.oninput=range.onchange=status.onchange=()=>{visible=8;paint();};more.onclick=()=>{visible+=8;paint();};paint();
}
