import {inScoreService} from './score-service.mjs?v=1';
const DAY=86400000;
export const DAILY_TARGET=7200000;
const days=['Mon','Tue','Wed','Thu','Fri','Sat'];
const themes=['Radar Training','Base Expansion','Age of Science','Train Heroes','Total Mobilization','Enemy Buster'];
const shift=(date,n)=>new Date(Date.parse(date+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
const validDate=date=>typeof date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date+'T00:00:00Z'))&&shift(date,0)===date;
const monday=date=>shift(date,-((new Date(date+'T00:00:00Z').getUTCDay()+6)%7));
const score=value=>['number','string'].includes(typeof value)&&String(value).trim()!==''&&Number.isFinite(Number(value))&&Number(value)>=0?Number(value):null;
const dateLabel=date=>new Date(date+'T00:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
const exact=value=>value===null?'Not recorded':Math.round(value).toLocaleString('en-US');
const compact=value=>value===null?'—':value>=1e6?(value/1e6).toLocaleString('en-US',{maximumFractionDigits:2})+'M':exact(value);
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
export function summarizeVsWeeks(weeks){
 const daily=weeks.flatMap(w=>w.days).filter(d=>!d.excused&&d.score!==null),complete=weeks.filter(w=>!w.partialService&&w.complete&&w.total!==null),met=daily.filter(d=>d.score>=DAILY_TARGET).length;
 return {days:daily.length,average:daily.length?daily.reduce((sum,d)=>sum+d.score,0)/daily.length:null,best:daily.length?Math.max(...daily.map(d=>d.score)):null,met,rate:daily.length?Math.round(met/daily.length*100):null,weeklyAverage:complete.length?complete.reduce((sum,w)=>sum+w.total,0)/complete.length:null,completeWeeks:complete.length};
}
export function filterVsWeeks(weeks,{range='all',query='',status='all',today=new Date().toISOString().slice(0,10)}={}){
 const start=range==='all'?null:shift(monday(today),-(Number(range)-1)*7),words=query.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
 return weeks.filter(w=>{
  if(start&&(w.start<start||w.start>monday(today)))return false;
  if(status==='below'&&!w.below||status==='missing'&&w.recorded===6||status==='complete'&&!w.complete)return false;
  const text=[w.start,dateLabel(w.start),w.weekly?.bounty,...w.days.flatMap(d=>[d.date,dateLabel(d.date),d.label,d.theme,d.record?.bounty])].join(' ').toLocaleLowerCase();return words.every(word=>text.includes(word));
 });
}
const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text!=null)node.textContent=text;if(cls)node.className=cls;return node;};
export function renderPlayerVs(root,full,{today=new Date().toISOString().slice(0,10)}={}){
 const weeks=buildVsWeeks(full.activity,full),shell=el('section',null,'player-vs-dashboard');shell.setAttribute('aria-label','Alliance Duel performance');root.append(shell);
 const intro=el('div',null,'pvs-intro');intro.append(el('p','PERFORMANCE HISTORY','pvs-eyebrow'),el('p','Daily scores, weekly totals and consistency in one view.'));shell.append(intro);
 const tools=el('div',null,'pvs-tools'),search=el('input'),range=el('select'),status=el('select');search.type='search';search.placeholder='Search date, theme or source…';search.setAttribute('aria-label','Search VS history');
 const select=(input,label,options)=>{input.setAttribute('aria-label',label);for(const [value,text] of options){const option=el('option',text);option.value=value;input.append(option);}const wrap=el('label',label);wrap.append(input);return wrap;};
 const searchWrap=el('label','Find a week');searchWrap.append(search);tools.append(searchWrap,select(range,'Time range',[['all','Available history'],['4','Last 4 weeks'],['8','Last 8 weeks'],['12','Last 12 weeks']]),select(status,'Show',[['all','All weeks'],['below','Below-target days'],['missing','Missing daily records'],['complete','Complete totals']]));shell.append(tools);
 const summary=el('div',null,'pvs-summary'),basis=el('p',null,'pvs-basis'),heading=el('div',null,'pvs-history-heading'),count=el('span'),list=el('div',null,'pvs-weeks'),panel=el('section',null,'pvs-record-panel'),more=el('button','Show more weeks','pvs-more');
 heading.append(el('h3','Weekly breakdown'),count);panel.hidden=true;panel.tabIndex=-1;panel.setAttribute('aria-label','Selected VS record');more.type='button';shell.append(summary,basis,panel,heading,list,more);
 let visible=8,filtered=[];
 const recordDetails=(week,day,opener)=>{
  const record=day?.record||week.weekly,value=day?day.score:week.total;panel.replaceChildren();panel.hidden=false;
  const top=el('div',null,'pvs-panel-heading'),title=el('h3',day?day.theme+' · '+dateLabel(day.date):'Week of '+dateLabel(week.start)),close=el('button','Close details');close.type='button';close.onclick=()=>{panel.hidden=true;opener.focus();};top.append(title,close);panel.append(top);
  const facts=el('dl');for(const [label,valueText] of [['Score',exact(value)],['Period',day?'Daily score':week.totalSource==='reported'?'Reported weekly total':week.complete?'Total of six daily scores':'Partial total · '+week.recorded+'/6 days'],['Source',record?.bounty||(day?'Not recorded':'Calculated from recorded daily scores')]]){const pair=el('div');pair.append(el('dt',label),el('dd',valueText));facts.append(pair);}panel.append(facts);
  if(day)panel.append(el('p',day.excused?'Excused':day.score>=DAILY_TARGET?'Meets the 7.2M daily target.':day.score===null?'No recorded score for this day.':'Below the 7.2M daily target.'));
  const evidence=(full.bounties||[]).find(b=>record&&b.bounty===record.bounty&&b.gameDate===record.date);if(evidence){panel.append(el('p',[evidence.state?('Review: '+evidence.state):'',evidence.fileCount!=null?(evidence.fileCount+' screenshots'):'',evidence.reviewedAt?('Reviewed '+new Date(evidence.reviewedAt).toLocaleString()):''].filter(Boolean).join(' · ')));if(evidence.reviewNote)panel.append(el('p',evidence.reviewNote));}
  panel.focus();
 };
 function paint(){
  filtered=filterVsWeeks(weeks,{range:range.value,query:search.value,status:status.value,today});const stats=summarizeVsWeeks(filtered);summary.replaceChildren();
  for(const [label,value,note] of [['Average daily VS',compact(stats.average),stats.days+' recorded days'],['Best recorded day',compact(stats.best),'Daily scores only'],['Daily target met',stats.rate===null?'—':stats.rate+'%',stats.met+' of '+stats.days+' recorded days'],['Average complete week',compact(stats.weeklyAverage),stats.completeWeeks+' complete totals']]){const card=el('div',null,'pvs-stat'),number=el('strong',value);if(label.includes('Average')||label.includes('Best'))number.title=exact(label.includes('week')?stats.weeklyAverage:label.includes('Best')?stats.best:stats.average);card.append(el('span',label),number,el('small',note));summary.append(card);}
  basis.textContent='Stats follow your filters. Missing scores are excluded; recorded zeroes count. Daily target: 7.2M.';
  count.textContent=filtered.length+' week'+(filtered.length===1?'':'s');count.setAttribute('role','status');panel.hidden=true;list.replaceChildren();
  if(!filtered.length){const empty=el('div',null,'pvs-empty');empty.append(el('h3',weeks.length?'No matching weeks':'No VS scores recorded yet'),el('p',weeks.length?'Try a different date, theme or filter.':'Recorded daily and weekly scores will appear here.'));if(weeks.length){const reset=el('button','Clear filters');reset.type='button';reset.onclick=()=>{search.value='';range.value='all';status.value='all';visible=8;paint();};empty.append(reset);}list.append(empty);}
  for(const week of filtered.slice(0,visible)){
   const card=el('article',null,'pvs-week'),top=el('div',null,'pvs-week-heading'),label=el('div'),total=el('button',null,'pvs-week-total');label.append(el('h4',dateLabel(week.start)+' – '+dateLabel(shift(week.start,5)).replace(/, \d{4}$/,'')),el('span',week.recorded+'/6 daily scores'+(week.below?' · '+week.below+' below target':''),'pvs-coverage'));
   total.type='button';total.append(el('strong',compact(week.total)),el('small',week.totalSource==='reported'?'Reported weekly total':week.complete?'Complete daily total':'Partial total'));total.setAttribute('aria-label','View total for week of '+dateLabel(week.start)+': '+exact(week.total));total.onclick=()=>recordDetails(week,null,total);top.append(label,total);card.append(top);
   const grid=el('div',null,'pvs-day-grid');for(const day of week.days){const recorded=day.score!==null,cell=el(recorded?'button':'div',null,'pvs-day');cell.dataset.state=day.excused?'missing':recorded?(day.score>=DAILY_TARGET?'met':'below'):'missing';const description=day.excused?'Excused':recorded?(day.score>=DAILY_TARGET?'Target met':'Below target'):(day.date>today?'Upcoming':'Not recorded');cell.append(el('span',day.label),el('strong',recorded?compact(day.score):'—'),el('small',description));cell.title=day.theme+' · '+dateLabel(day.date)+' · '+exact(day.score);if(recorded){cell.type='button';cell.setAttribute('aria-label',day.label+' '+dateLabel(day.date)+': '+exact(day.score)+' points · '+description);cell.onclick=()=>recordDetails(week,day,cell);}grid.append(cell);}card.append(grid);list.append(card);
  }
  more.hidden=filtered.length<=visible;more.textContent='Show more weeks ('+Math.max(0,filtered.length-visible)+' remaining)';
 }
 search.oninput=range.onchange=status.onchange=()=>{visible=8;paint();};more.onclick=()=>{visible+=8;paint();};paint();
}
