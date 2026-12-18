import {recordIcon,fullNumber} from './player-record-ui.mjs?v=1';
import {buildVsWeeks,DAILY_TARGET} from './player-vs-dashboard.mjs?v=averages-1';
import {donationHistory,DONATION_WEEKLY_MINIMUM} from './donations-performance.mjs?v=1';

function el(tag,text,cls){
 const node=document.createElement(tag);
 if(text!=null)node.textContent=text;
 if(cls)node.className=cls;
 return node;
}
function button(text,cls,click){
 const b=el('button',text,cls);
 b.type='button';b.onclick=click;
 return b;
}
const tr=text=>window.NovaHubI18n?.t(text)||text;
const dateText=(date,format={day:'numeric',month:'short',year:'numeric'})=>
 new Date(date+'T00:00:00Z').toLocaleDateString(document.documentElement.lang||'en',{...format,timeZone:'UTC'});

export function profileSeries(activity,player){
 const weeks=buildVsWeeks(activity,player);
 return {
  daily:weeks.filter(w=>w.recorded).map(w=>({start:w.start,points:w.days})),
  weekly:weeks.filter(w=>w.complete).map(w=>({date:w.start,score:w.total,excused:w.partialService})),
  donations:donationHistory({...player,activity}).map(r=>({date:r.week,score:r.total,excused:r.status==='excused'}))
 };
}
export function scoreSummary(points,target){
 const eligible=points.filter(p=>p.score!==null&&!p.excused);
 return {
  met:eligible.filter(p=>p.score>=target).length,
  count:eligible.length,
  average:eligible.length?eligible.reduce((sum,p)=>sum+p.score,0)/eligible.length:null
 };
}
const status=(p,target)=>p.excused?'Excused':p.score===null?'Not recorded':p.score>=target?'Target met':'Below target';
function short(score,target){
 if(score===null)return '—';
 const value=compact.format(score);
 return score<target&&value===compact.format(target)?'<'+value:value;
}
const compact=new Intl.NumberFormat('en',{notation:'compact',maximumSignificantDigits:3});

function scoreChart(points,target,daily){
 const chart=el('div',null,'po-chart'),plot=el('div',null,'po-plot');
 const max=Math.max(target,...points.map(p=>p.score||0))*1.24;
 const guide=el('div',null,'po-guide');
 guide.style.bottom=target/max*100+'%';
 guide.append(el('span',compact.format(target)));
 plot.append(guide);
 const tip=el('div',null,'po-tooltip');
 tip.hidden=true;tip.setAttribute('aria-hidden','true');
 points.forEach((point,index)=>{
  const {date,score,excused}=point;
  const bar=button(null,'po-column',show);
  bar.dataset.state=excused?'excused':score===null?'missing':score>=target?'met':'below';
  const label=[dateText(date),point.theme&&tr(point.theme),fullNumber(score),tr(status(point,target))].filter(Boolean);
  bar.setAttribute('aria-label',label.join(' · '));
  const fill=el('span',null,'po-bar');
  fill.style.height=(score||0)/max*100+'%';
  fill.style.animationDelay=index*35+'ms';
  fill.append(el('bdi',short(score,target)));
  bar.append(fill,el('time',dateText(date,daily?{weekday:'short'}:{month:'numeric',day:'numeric'})));
  function show(){
   tip.replaceChildren(el('span',label.slice(0,-2).join(' · ')),el('strong',label.slice(-2).join(' · ')));
   tip.hidden=false;
   const center=bar.offsetLeft+bar.offsetWidth/2;
   tip.style.left=Math.max(0,Math.min(center-tip.offsetWidth/2,plot.clientWidth-tip.offsetWidth))+'px';
  }
  bar.onfocus=bar.onpointerenter=show;
  bar.onblur=bar.onpointerleave=()=>{tip.hidden=true;};
  bar.onkeydown=e=>{if(e.key==='Escape'&&!tip.hidden){e.preventDefault();e.stopPropagation();tip.hidden=true;}};
  plot.append(bar);
 });
 plot.append(tip);chart.append(plot);
 return chart;
}
function scoreTable(points,target,daily){
 const table=el('table',null,'po-table'),header=table.createTHead().insertRow();
 for(const label of [daily?'Game date':'Week of','Score','Status'])header.append(el('th',label));
 const body=table.createTBody();
 for(const point of points){
  const row=body.insertRow(),cell=el('th',dateText(point.date));cell.scope='row';
  if(point.theme)cell.append(el('small',point.theme));
  const state=el('td',status(point,target));
  if(!point.excused&&point.score!==null)state.className=point.score>=target?'po-pass':'po-low';
  row.append(cell,el('td',fullNumber(point.score)),state);
 }
 return table;
}

export function performanceCard(full,profile,open,preferences){
 const series=profileSeries(full.activity||[],{scoreService:full.scoreService||profile.scoreService});
 const modes={daily:'Daily Scores',weekly:'Weekly total',donations:'Alliance Donations'};
 const newest=series.weekly[0]?.date>(series.daily[0]?.start||'')?'weekly':series.daily.length?'daily':series.donations.length?'donations':'daily';
 let mode=preferences.mode||newest;
 const card=el('section',null,'po-performance'),head=el('div',null,'po-head'),tools=el('div',null,'po-tools');
 const title=el('h3'),toggle=el('div',null,'po-toggle'),selector=el('select'),range=el('select');
 selector.setAttribute('aria-label','Score type');range.setAttribute('aria-label','Time range');
 for(const [key,label] of Object.entries(modes)){
  const option=el('option',key==='donations'?label:'VS · '+label);option.value=key;selector.append(option);
 }
 selector.value=mode;
 const content=el('div',null,'po-content'),foot=el('div',null,'po-footer');
 for(const [key,label] of [['chart','Chart'],['table','Table']]){
  const b=button(label,'',()=>{preferences.view=key;paint();});
  b.prepend(recordIcon(key));b.dataset.view=key;toggle.append(b);
 }
 head.append(title,toggle);tools.append(selector,range);card.append(head,tools,content,foot);
 const pageSize=6;
 function ranges(){
  const data=series[mode],daily=mode==='daily';
  range.replaceChildren();
  for(let i=0;i<data.length;i+=daily?1:pageSize){
   const end=data[i],start=data[Math.min(data.length-1,i+pageSize-1)];
   const option=el('option',daily?dateText(end.start):dateText(start.date,{month:'short',day:'numeric'})+' – '+dateText(end.date));
   option.value=String(i);range.append(option);
  }
  range.hidden=!data.length;range.setAttribute('aria-label',daily?'Week of':'Time range');
  range.selectedIndex=preferences[mode]||0;
  paint();
 }
 function paint(){
  const daily=mode==='daily',donations=mode==='donations',offset=Number(range.value);
  title.textContent=donations?'Alliance Donations':'Alliance Duel';
  const points=daily?series.daily[offset]?.points:series[mode].slice(offset,offset+pageSize).reverse();
  const target=donations?DONATION_WEEKLY_MINIMUM:DAILY_TARGET*(daily?1:6);
  const view=preferences.view||'chart';
  for(const b of toggle.children)b.setAttribute('aria-pressed',String(view===b.dataset.view));
  card.dataset.view=view;content.replaceChildren();foot.replaceChildren();
  const link=button('View history','po-link',()=>open(donations?'donations':'vs'));
  link.append(recordIcon('arrow'));
  toggle.hidden=!points?.length;
  if(!points?.length){
   const empty=el('div',null,'po-empty');
   empty.append(recordIcon(donations?'donations':'vs'),el('strong',mode==='weekly'?'No complete weeks yet':'No confirmed activity yet'),el('small',mode==='weekly'?'Weekly totals require a reported total or six daily scores.':'Approved results will appear here. Pending screenshot submissions are kept in review until confirmed.'));
   content.append(empty);foot.append(link);return;
  }
  const {count,met,average}=scoreSummary(points,target);
  const summary=el('div',null,'po-summary');
  for(const [label,value] of [['Target met',count?met+' / '+count:'—'],['Average score',fullNumber(average)],['Target',fullNumber(target)]]){
   const stat=el('div');const number=el('strong',value);number.dir='ltr';stat.append(el('small',label),number);summary.append(stat);
  }
  const key=el('div',null,'po-key');
  for(const [state,label] of [['met','Target met'],['below','Below target'],['excused','Excused'],['missing','Not recorded']]){
   if(points.some(p=>status(p,target)===label))key.append(el('span',label,'po-'+state));
  }
  content.append(summary,view==='chart'?scoreChart(points,target,daily):scoreTable(points,target,daily));
  foot.append(key,link);
 }
 selector.onchange=()=>{preferences.mode=mode=selector.value;ranges();};
 range.onchange=()=>{preferences[mode]=range.selectedIndex;paint();};
 ranges();return card;
}

export function buildOverview(root,profile,full,open,preferences){
 const board=el('div',null,'po-board'),links=el('section',null,'po-links');
 links.append(el('h3','Leader tools'));
 const shortcut=(key,label,detail)=>{
  const b=button(null,'po-shortcut',()=>open(key)),copy=el('span');
  copy.append(el('strong',label),detail);
  b.append(recordIcon(key),copy,recordIcon('arrow'));links.append(b);
  return b;
 };
 const active=(full.hr||[]).filter(n=>n.status!=='Resolved');
 const today=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
 const late=active.filter(n=>n.follow_up&&n.follow_up<today).length;
 const notes=el('small');
 notes.append(el('span','Open'),' '+active.length);
 if(late)notes.append(' · ',el('span','Overdue'),' '+late);
 const follow=shortcut('hr','Notes & Follow-Ups',notes);
 if(late)follow.classList.add('po-due');
 const passport=shortcut('squads','Player Passport',el('small','Squads, owned bases, coupons, growth & planning'));
 passport.classList.add('record-passport-link');
 const plans=el('small');
 if(profile.hardSave)plans.append(el('span','Active hard-save order'));
 if(profile.anticipatedExit)plans.append(profile.hardSave?' · ':'',el('span','Anticipated leaving 1616'));
 if(!plans.childElementCount)plans.append(el('span','Hard save'),' · ',el('span','No active order'));
 shortcut('server_plans','Membership Plans',plans);
 const actions=root.querySelector('.mr-profile-actions');
 if(actions)links.append(actions);
 board.append(performanceCard(full,profile,open,preferences),links);
 root.querySelector('.record-metrics').after(board);
}
