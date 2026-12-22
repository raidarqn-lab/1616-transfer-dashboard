import {node,literal,action,icon,heading,switcher,finder} from './hub-reports.mjs?v=1';
import {vsPopover} from './vs-popover.mjs?v=compact-1';
import {matchesScoreSearch,weekDays} from './vs-comparison.mjs?v=roster-stats-1';
import {DONATION_WEEKLY_MINIMUM} from './donations-performance.mjs?v=1';
import {appendProtectionGuide,protectionIcon} from './vs-train-protection.mjs?v=weeks-1';
import {serverDay} from './member-absences-core.mjs?v=server-utc2-1';
import {scoreWeekLabel,scoreWeekStart} from './score-week-navigation.mjs?v=dashboard-1';
import {dayLimits,limitLabel} from './vs-daily-limits.mjs?v=1';
import {savedPlan,weekObservations,lifetimeObservations,rankUnderperformers} from './score-underperformance.mjs?v=1';

const plans={hold:'Save week',conserve:'Win (conserve)',win:'Win (push)',unset:'Not set'};
const locale=()=>document.documentElement.lang||'en';
const number=value=>Math.round(value).toLocaleString(locale());
function percent(value){
 // Avoid displaying 34,999 of 35,000 as having reached 100%.
 const below=value<1&&value>=.9995;
 return (below?'<':'')+(below?1:value).toLocaleString(locale(),{style:'percent',maximumFractionDigits:1});
}
const dateLabel=date=>new Date(date+'T00:00Z').toLocaleDateString(locale(),{weekday:'short',month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
const tr=key=>window.NovaHubI18n?.t(key)??key;
const scopeOptions=[['week','Weekly','calendar'],['life','Lifetime','players']];
const viewOptions=[['table','Table','columns'],['chart','Chart','filter']];
const filters={low:'Below target',high:'Over limit'};
const rules={
 vs:'Each VS day uses the minimum and maximum saved for that week.',
 unset:'No plan set. Only the 7.2M daily minimum applies.',
 donations:'35,000 per week. Partial membership weeks are excused.'
};

function select(label,choices,current,onChange){
 const input=node('select');
 input.setAttribute('aria-label',label);
 for(const [id,text] of choices){
  const option=node('option',text);option.value=id;input.append(option);
 }
 input.value=current;input.onchange=()=>onChange(input.value);
 return input;
}
function detailList(row,vs){
 const list=node('ul',null,'su-records');
 for(const entry of row.misses){
  const item=node('li'),date=vs?dateLabel(entry.date):scoreWeekLabel(entry.date,locale());
  item.append(literal('time',date));
  if(vs){
   const strategy=node('span',plans[entry.mode]);
   strategy.append(literal('bdi',limitLabel(entry),'su-range'));
   item.append(strategy);
  }
  const result=node('span',entry.over?filters.high:filters.low,entry.over?'su-high':'su-low');
  result.append(literal('b',' '+(entry.over?'+':'−')+number(entry.gap)));
  item.append(literal('strong',number(entry.score)),result);
  list.append(item);
 }
 return list;
}
function resultTable(rows,{vs,showHigh,lifetime,chart,openProfile}){
 const single=!vs&&!lifetime;
 const table=node('table',null,'report-table su-table'),body=node('tbody'),head=node('thead'),header=node('tr');
 const columns=chart?[single?'Weekly total':'Miss rate']:[...(single?['Weekly total']:[vs?'Days missed':'Weeks missed']),
  ...(showHigh?[filters.low,filters.high]:[]),...(lifetime?['Average score']:[])];
 for(const text of ['#','Player',...columns,showHigh?'Total deviation':'Shortfall','Details']){
  const th=node('th',text);th.scope='col';header.append(th);
 }
 head.append(header);table.append(head,body);
 table.setAttribute('aria-label','Underperformers');
 if(chart)table.classList.add('su-chart');
 for(const row of rows){
  const {player}=row,line=node('tr',null,'su-row'),name=node('td'),detail=node('tr'),info=node('td');
  const open=action(null,()=>openProfile(player),'report-link');
  open.append(literal('bdi',player.name));
  if(player.allianceRank)open.append(literal('small',player.allianceRank));
  name.append(open);
  const cell=(value,label,cls)=>{
   const td=node('td',null,cls);
   td.append(node('small',label,'su-mobile'),literal('bdi',value));return td;
  };
  const ratio=number(row.count)+' / '+number(row.recorded);
  line.append(literal('td',number(row.rank),'su-place'),name);
  if(chart){
   const graph=node('td',null,'su-graph'),track=node('div',null,'su-track');
   track.setAttribute('aria-hidden','true');
   const parts=single?[[row.average/DONATION_WEEKLY_MINIMUM,'su-donated']]:
    [[row.low/row.recorded,'su-low'],[row.high/row.recorded,'su-high']];
   for(const [fraction,cls] of parts){
    const piece=node('span',null,cls);
    piece.style.inlineSize=100*fraction+'%';track.append(piece);
   }
   graph.append(literal('strong',single?number(row.average):percent(row.rate)),track,
    literal('small',single?percent(row.average/DONATION_WEEKLY_MINIMUM):ratio));
   line.append(graph);
  }else{
   const summary=cell(single?number(row.average):ratio,columns[0],'su-ratio');
   if(!single)summary.append(literal('small',percent(row.rate)));
   line.append(summary);
   if(showHigh)line.append(cell(number(row.low),filters.low,'su-low'),cell(number(row.high),filters.high,'su-high'));
   if(lifetime)line.append(cell(number(row.average),'Average score','su-mean'));
  }
  line.append(cell(number(row.gap),showHigh?'Total deviation':'Shortfall','su-gap'));
  const toggle=action(null,()=>{
   detail.hidden=!detail.hidden;
   if(!detail.hidden&&!info.childElementCount)info.append(detailList(row,vs));
   toggle.setAttribute('aria-expanded',String(!detail.hidden));
  },'su-toggle');
  toggle.setAttribute('aria-label','Show details for '+player.name);
  toggle.setAttribute('aria-expanded','false');toggle.append(icon('down'));
  const last=node('td');last.append(toggle);line.append(last);
  detail.hidden=true;info.colSpan=line.children.length;detail.append(info);detail.className='su-detail';
  body.append(line,detail);
 }
 return table;
}

export function createUnderperformers({call,onProfile,onRetry,onScope}){
 const root=node('section',null,'hub-report score-underperformers');
 root.id='score-underperformers';root.hidden=true;root.setAttribute('aria-label','Underperformers');
 let source,ticket=0,observations,strategy,cache;
 let lifetime=false,view='table',plan='all',reason='all',query='',sort='rank',rankFilter='all';
 const scope=switcher(scopeOptions,'week',id=>{
  if(lifetime===(id==='life'))return;
  lifetime=id==='life';plan=reason=rankFilter='all';sort='rank';onScope(lifetime);load();
 });
 const mast=heading('players','NvSP','Underperformers',scope),body=node('div');
 root.append(mast,body);
 function message(text){
  const status=node('div',null,'report-message');
  status.setAttribute('role','status');status.append(node('span',text));body.replaceChildren(status);
  return status;
 }
 function failed(retry){
  message('Unable to load. Try again.').append(action('Try Again',retry));
 }
 async function load(){
  const id=++ticket,active=()=>id===ticket&&!root.closest('[hidden]');
  observations=null;
  if(!active())return;
  if(source?.failed)return failed(onRetry);
  const status=message('Loading…');
  if(!source)return;
  const {metric,week,players,members,header}=source,today=source.today||serverDay();
  try{
   let rows;
   if(lifetime){
    if(cache?.today===today&&Date.now()-cache.loaded<60000)rows=cache.rows;
    else{
     const progress=literal('strong','');
     status.append(progress);
     rows=await lifetimeObservations(members,{metric,today,call,active,progress:(n,total)=>{progress.textContent=number(n)+' / '+number(total);}});
     if(active())cache={rows,today,loaded:Date.now()};
    }
   }else{
    const value=metric==='vs'?await header.strategy:null;
    if(!active())return;
    strategy=value?savedPlan(value):null;
    rows=weekObservations(players,{metric,week,today,...strategy});
   }
   if(!active())return;
   observations=rows;paint();
  }catch{
   if(active())failed(lifetime?load:onRetry);
  }
 }
 function paint(){
  const {metric,week}=source,vs=metric==='vs',today=source.today||serverDay();
  const selected=lifetime?plan:strategy?.mode;
  const result=rankUnderperformers(observations,{lifetime,plan:lifetime?plan:'all'});
  const showHigh=vs&&result.hasCap;
  if(!showHigh)reason='all';
  const card=node('div',null,'report-card'),guide=node('div',null,'su-guide');
  const description=node('div'),caption=node('strong',!vs?'Weekly Minimum':selected==='all'?'All plans':plans[selected]);
  const rule=vs?(selected==='unset'?rules.unset:rules.vs):rules.donations;
  description.append(caption,node('span',rule));
  const open=week===scoreWeekStart(today)&&!lifetime;
  if(open)description.append(node('small','In progress','su-open'));
  const help=node('details'),helpText=node('div');
  helpText.append(node('p','Only recorded, eligible scores count. Missing scores never count as zero.'),
   node('p',lifetime?'Lifetime ranks current NvSP members by miss rate, then misses and total deviation.':'Weekly ranks use the most misses first, then the largest total deviation.'));
  if(vs)helpText.append(node('p','Shortfalls and excesses add up. A Health rescue only affects the train rotation.'));
  if(!vs&&lifetime)helpText.append(node('p','Only completed weeks count.'));
  help.append(node('summary','How it works'),helpText);
  guide.append(description);
  if(vs&&!lifetime&&source.header.editStrategy){
   guide.append(action('Daily limits',source.header.editStrategy,'su-edit-limits'));
  }
  guide.append(help);
  if(vs&&!lifetime){
   const ranges=node('div',null,'su-limits');
   ranges.setAttribute('aria-label','Daily limits');
   weekDays(week).forEach((date,i)=>{
    const label=new Date(date+'T00:00Z').toLocaleDateString(locale(),{weekday:'short',timeZone:'UTC'});
    const item=node('div'),range=limitLabel(dayLimits(selected,strategy.limits,i));
    item.append(literal('time',label),literal('bdi',range));
    ranges.append(item);
   });
   guide.append(ranges);
  }
  const stats=node('div',null,'su-stats'),tools=node('div',null,'report-tools');
  const container=node('div',null,'su-results'),count=node('span',null,'su-count');
  count.setAttribute('role','status');
  const metricItem=(key,title,value)=>{
   const control=key?action(null,()=>{reason=key;render();},'su-stat'):node('div',null,'su-stat');
   if(key)control.dataset.reason=key;
   control.append(node('span',title),literal('strong',value));stats.append(control);
  };
  metricItem(showHigh?'all':null,'Off target',number(result.ranked.length));
  metricItem(null,'Players with scores',number(result.covered));
  if(showHigh){
   metricItem('low','Days below target',number(result.below));
   metricItem('high','Days over limit',number(result.over));
  }else if(lifetime||vs)metricItem(null,vs?'Days missed':'Weeks missed',number(result.below));
  else metricItem(null,'Shortfall',number(result.ranked.reduce((sum,r)=>sum+r.gap,0)));
  const viewChoice=switcher(viewOptions,view,id=>{view=id;render();});
  const search=finder('Search player or UID',value=>{query=value;render();});
  search.querySelector('input').value=query;
  tools.append(viewChoice);
  if(lifetime&&vs)tools.append(select('Weekly strategy',[['all','All plans'],...Object.entries(plans)],plan,value=>{plan=value;reason='all';paint();}));
  const ranks=[...new Set(result.ranked.map(row=>row.player.allianceRank).filter(Boolean))].sort();
  if(!ranks.includes(rankFilter))rankFilter='all';
  if(ranks.length>1)tools.append(select('Filter member rank',[['all','All member ranks'],...ranks.map(rank=>[rank,rank])],rankFilter,value=>{rankFilter=value;render();}));
  const sorts=[['rank','Ranking'],...(!vs&&!lifetime?[['average','Weekly total']]:
   [['rate','Miss rate'],['count',vs?'Days missed':'Weeks missed'],['gap',showHigh?'Total deviation':'Shortfall']]),['player','Player name']];
  tools.append(select('Sort by',sorts,sort,value=>{sort=value;render();}),search);
  const download=action('Download',null,'su-download'),menu=node('div',null,'su-menu');
  download.append(icon('down'));vsPopover(download,menu,{end:true});
  const exportStatus=node('span');exportStatus.setAttribute('role','status');
  tools.append(download,menu);
  const summary=node('div',null,'su-summary');
  summary.append(count,exportStatus);
  if(vs){
   const explain=action(null,null,'su-rescue'),legend=node('div',null,'su-legend');
   explain.append(protectionIcon(false),node('span','Health · Train rescue'));
   vsPopover(explain,legend,{end:true});
   appendProtectionGuide(legend);summary.append(explain,legend);
  }
  if(lifetime&&!vs)summary.append(node('span','Only completed weeks count.'));
  card.append(stats,tools,summary,container);body.replaceChildren(guide,card);
  let visible;
  for(const format of ['xlsx','pdf','png','jpg']){
   const button=action(null,async()=>{
    download.disabled=true;exportStatus.textContent='Loading…';
    const spec={metric,week,rows:visible,lifetime,showHigh,rule,open,plan:vs?selected:null,plans,reason,rankFilter,locale:locale(),tr};
    try{
     const {exportUnderperformers}=await import('./score-underperformers-export.mjs?v=1');
     await exportUnderperformers(spec,format);exportStatus.textContent='';
    }catch{exportStatus.textContent='Unable to load. Try again.';}
    finally{download.disabled=!visible.length;}
   });
   button.append(literal('span',format==='xlsx'?'Excel (.xlsx)':format.toUpperCase()));menu.append(button);
  }
  function render(){
   visible=result.ranked.filter(r=>(reason==='all'||r[reason])&&
    (rankFilter==='all'||rankFilter===r.player.allianceRank)&&matchesScoreSearch(r.player,query));
   if(sort==='player')visible.sort((a,b)=>a.player.name.localeCompare(b.player.name,locale()));
   else if(sort!=='rank')visible.sort((a,b)=>b[sort]-a[sort]);
   for(const b of stats.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.reason===reason));
   count.replaceChildren(node('span','Players'),literal('b',number(visible.length)+' / '+number(result.ranked.length)));
   download.disabled=!visible.length;
   container.replaceChildren(visible.length?
    resultTable(visible,{vs,showHigh,lifetime,chart:view==='chart',openProfile:p=>onProfile(p,metric)}):
    node('p',!result.covered?'No confirmed activity yet':!result.ranked.length?'All recorded scores met the plan.':'No matching players','report-empty'));
  }
  render();
 }
 // A limits-only save keeps the same mode. Invalidate even when the tab is
 // hidden and cancel any older in-flight ranking before it can replace this one.
 window.addEventListener('nova-vs-plan',({detail})=>{
  if(source?.metric!=='vs')return;
  cache=null;
  if(lifetime||source.week===detail.week)load();
 });
 window.addEventListener('nova-language-change',()=>{if(!root.hidden&&observations)paint();});
 return {
  root,
  show(){root.hidden=false;onScope(lifetime);load();},
  hide(){ticket++;root.hidden=true;body.replaceChildren();observations=null;},
  reset(){
   this.hide();source=cache=null;query='';plan=reason=rankFilter='all';sort='rank';lifetime=false;
   for(const b of scope.children)b.setAttribute('aria-pressed',String(b.dataset.choice==='week'));
  },
  update(next){
   if(next?.week!==source?.week)reason=rankFilter='all';
   source=next;cache=null;load();
  }
 };
}
