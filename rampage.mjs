// One Hub read per date or history selection. Tab changes, searching and
// downloads stay local. The observer's private self result never reaches here.
import {node as el,literal,action,icon,finder,switcher} from './hub-reports.mjs?v=1';
import {rankLabel,rankingInfo,lineupFor,boardIds,scopeId,readings,selectReading,rankingRows,selectRows,timeST,band,catalog,exportData} from './rampage-model.mjs?v=1';
import {box,button,select,mast,boardPicker,message,leaderboard,rewardsPanel,detailPanel} from './rampage-views.mjs?v=1';

import {newReminders,reminderPanel} from './rampage-reminders.mjs?v=1';

const tabs=[['player','Individual Ranking','player'],['alliance','Alliance Ranking','alliance'],['rewards','Ranking Rewards','medal'],['reminders','Hit reminders','bell']];
function boardTabs(active,change){
 const group=switcher(tabs,active,change);
 const compact=['Players','Alliance','Rewards','Hit reminders'];
 for(const [index,button] of Array.from(group.children).entries()){
  button.setAttribute('aria-label',tabs[index][1]);
  button.append(el('span',compact[index],'rp-short'));
 }
 return box('rp-rail',group);
}
const scales=[['table','Table','columns'],['chart','Chart','filter'],['cards','Cards','players']];
const defaults=()=>({query:'',tag:'',tier:'',order:'rank'});
const dateLabel=day=>new Intl.DateTimeFormat(document.documentElement.lang||'en',
 {...(window.innerWidth<380?{dateStyle:'short'}:{year:'numeric',month:'short',day:'numeric'}),timeZone:'UTC'}).format(new Date(day+'T00:00:00Z'));
function stampFor(data,tab,id){
 const captures=(data.captures||[]).filter(s=>s.period===tab&&scopeId(s)===id);
 return [...new Set(captures.map(s=>s.observed))].sort((a,b)=>b-a);
}

function downloads(getSelection,download){
 const panel=el('details',null,'rp-download'),summary=el('summary'),list=box('rp-formats');
 summary.setAttribute('aria-label','Export');
 summary.append(el('span','Export'),icon('down'));
 const status=el('small');status.setAttribute('role','status');
 for(const [format,label] of [['xlsx','Excel'],['pdf','PDF'],['png','PNG'],['jpg','JPG']]){
  const option=action(label,async()=>{
   const payload=getSelection();
   if(!payload)return;
   list.inert=true;status.textContent='Preparing…';
   try{await download(format,payload);panel.open=false;status.textContent='';summary.focus();}
   catch{status.textContent='Export failed.';}
   finally{list.inert=false;}
  });
  option.replaceChildren(literal('span',label));
  if(format==='png'||format==='jpg')option.append(el('small','Top 10','rp-top-label'));
  list.append(option);
 }
 list.append(status);panel.append(summary,list);
 panel.onkeydown=e=>{if(e.key==='Escape'){panel.open=false;summary.focus();}};
 panel.onfocusout=e=>{if(e.relatedTarget&&!panel.contains(e.relatedTarget))panel.open=false;};
 return panel;
}

async function save(format,data){
 const {downloadRampage}=await import('./rampage-export.mjs?v=1');
 await downloadRampage(format,data);
}

export function setupRampage({root,call,openPlayer,onTabChange=()=>{},download=save}){
 let reminders=newReminders(),reminderOnly=false;
 let seq=0,data=null,tab='player',mode='table',scope={},filters=defaults(),asOf,chosen;
 const app=box('hub-report rp');
 const focus=(selector)=>app.querySelector(selector)?.focus({preventScroll:true});
 function switchTo(next,{tag='',tier='',highlight}={}){
  reminderOnly=next==='reminders';
  if(reminderOnly)next='player';
  if(!tabs.some(([id])=>id===next))return;
  if(tab!==next&&next!=='rewards'&&tab!=='rewards'&&scope[tab]!=null){
   // Prefer the same boss, then the actual event board. Never substitute another boss.
   if(selectReading(data,next,scope[tab]))scope[next]=scope[tab];
   else if(selectReading(data,next,'event'))scope[next]='event';
  }
  tab=next;chosen=highlight;filters={...defaults(),tag,tier};
  onTabChange(reminderOnly?'reminders':tab);render();
  focus('.rp-rail [aria-pressed=true]');
 }
 const filter=tag=>switchTo('player',{tag});
 function dayToRefresh(){return asOf||data.day!==data.days?.[0]?data.day:undefined;}
 function render(){
  const rewards=tab==='rewards';
  const boards=readings(data,tab),ids=boardIds(data,tab);
  const reading=selectReading(data,tab,rewards?'event':scope[tab]);
  if(reading&&!rewards)scope[tab]=scopeId(reading);
  const related=period=>{
   if(rewards||!reading||reading.boss==null)return selectReading(data,period,scope[period]);
   return selectReading(data,period,scopeId(reading))??selectReading(data,period,'event');
  };
  const player=related('player'),team=related('alliance');
  const recorded=selectReading(data,'rewards','event');
  const tiers=recorded?.rows||catalog;
  const rows=reading&&!rewards?rankingRows(data,reading):[];
  const playerTags=new Set(player?.rows.map(r=>r.tag).filter(Boolean));
  let matches=rows;
  const rail=boardTabs(reminderOnly?'reminders':tab,switchTo);
  const stage=box('report-card rp-stage');
  const results=box('rp-results'),count=literal('span','','rp-count');
  count.setAttribute('role','status');
  const exportMenu=downloads(()=>exportData(data,reading,matches,tiers,matches.length!==rows.length),download);
  if(rewards)for(const note of exportMenu.querySelectorAll('.rp-top-label'))note.remove();
  const options=box('rp-options');
  if(data.day){
   const days=select('Event date',data.days.map(day=>[day,dateLabel(day),true]),data.day,day=>load(day));
   options.append(days);
  }
  const stamps=stampFor(data,tab,rewards?'event':scope[tab]);
  if(stamps.length>1||asOf){
   const choices=[['','Latest'],...stamps.map(t=>[String(t),timeST(t),true])];
   if(asOf&&!stamps.includes(asOf))choices.push([String(asOf),timeST(asOf),true]);
   const history=select('History',choices,String(asOf||''),v=>load(data.day,Number(v)||undefined));
   history.title=asOf?timeST(asOf):'History';
   options.append(history);
  }
  const refresh=button('Refresh',()=>load(dayToRefresh(),asOf),'reset','rp-action rp-refresh');
  refresh.title='Refresh';
  options.append(refresh);
  if(!reminderOnly)options.append(exportMenu);
  if(options.querySelector('.rp-history'))options.append(el('span','History','rp-history-label'));
  const bar=box('rp-bar',rail,options);
  const stamp=box('rp-stamp');
  if(reading){
   stamp.append(el('span','Snapshot'),literal('time',timeST(reading.observed)));
  }
  function chooseBoard(id){
   reminders.all=false;
   scope[tab]=id;
   const other=tab==='player'?'alliance':'player';
   if(selectReading(data,other,id))scope[other]=id;
   else if(selectReading(data,other,'event'))scope[other]='event';
   else delete scope[other];
   filters=defaults();render();focus('.rp-board[aria-pressed=true]');
  }
  function identify(id,monster){
   if(monster)data.bossLabels.set(id,monster);
   else data.bossLabels.delete(id);
   render();
   if(app.querySelector('.rp-guide .rp-identify'))app.querySelector('.rp-guide-toggle').click();
   focus('.rp-identify');
  }
  app.replaceChildren(mast(data,player,team,switchTo,filter,rewards?[]:boards,chooseBoard,scope[tab]),bar,stage);
  if(!rewards&&ids.length)stage.append(boardPicker(ids,scope[tab],boards,data,chooseBoard,identify));
  if(rewards){
   const source=recorded?stamp:box('rp-stamp',el('span','Game catalog'),literal('span','41200 · '+lineupFor(data).season));
   const heading=box('rp-line',el('h3','Individual Ranking Rewards'),source);
   stage.append(heading,el('p','Based on total damage across all bosses.','rp-help'),
    rewardsPanel(tiers,chosen,t=>switchTo('player',{tier:t.low+'-'+t.high}),Boolean(player)));
   if(player?.boss!=null)heading.after(el('p','Boss ranks are for reference only.','rp-help'));
   if(chosen)app.querySelector('[data-chosen]')?.scrollIntoView({block:'nearest'});
   return;
  }
  if(!reading){
   exportMenu.hidden=true;
   stage.append(message('No standings recorded for this view yet.'),button('Ranking Rewards',()=>switchTo('rewards'),'medal'));
   return;
  }
  if(tab==='player')stage.append(reminderPanel(data,reading,boards,reminders,openPlayer,reminderOnly));
  if(reminderOnly)return;
  const settings={max:rows.reduce((peak,row)=>Math.max(peak,row.score),0),tiers,player:tab==='player',playerTags,openPlayer,filter,
   showTier:t=>switchTo('rewards',{highlight:t.low})};
  const reset=button('Reset',()=>{filters=defaults();render();focus('input');},'close','rp-action rp-clear');
  function draw(){
   matches=selectRows(rows,filters);
   count.textContent=matches.length+' / '+rows.length;
   reset.hidden=!filters.query&&!filters.tag&&!filters.tier&&filters.order==='rank';
   exportMenu.hidden=!matches.length;
   results.replaceChildren(matches.length?leaderboard(matches,{...settings,mode}):message('No matches'));
  }
  const search=finder(tab==='player'?'Name, tag, ID or #rank':'Alliance, tag, ID or #rank',q=>{filters.query=q;draw();});
  const input=search.querySelector('input');
  input.value=filters.query;
  // Keep the full search syntax available when the visible hint is abbreviated.
  input.title=input.placeholder;
  const hint=el('span','Name, tag or ID','rp-hint');
  if(tab==='alliance')hint.textContent='Alliance or ID';
  hint.setAttribute('aria-hidden','true');
  search.append(hint);
  const advanced=box('rp-advanced');
  const toggle=button('Filters',()=>{
   const active=toggle.getAttribute('aria-expanded')!=='true';
   toggle.setAttribute('aria-expanded',String(active));
   advanced.classList.toggle('rp-open',active);
  },'filter','rp-action rp-toggle');
  toggle.setAttribute('aria-expanded','false');
  if(filters.tag||filters.tier||filters.order!=='rank'){
   toggle.setAttribute('aria-expanded','true');advanced.classList.add('rp-open');
  }
  const tools=box('rp-tools',search,toggle,advanced,reset);
  if(tab==='player'){
   const tagOptions=[...playerTags].sort().map(t=>[t,t,true]);
   advanced.append(select('Alliance',[['','All alliances'],...tagOptions],filters.tag,v=>{filters.tag=v;draw();}),
    select('Rank band',[['','All rank bands'],...tiers.map(t=>[t.low+'-'+t.high,band(t),true])],filters.tier,v=>{filters.tier=v;draw();}));
  }
  const sorts=[['rank',rankLabel(),true],['low','Lowest damage'],['name','Name']];
  if(tab==='player'&&rows.some(row=>row.power!=null))sorts.push(['power','Power']);
  advanced.append(select('Sort by',sorts,filters.order,v=>{filters.order=v;draw();}));
  const {boss}=rankingInfo(reading,data);
  const heading=boss?boss.name+' · '+'Damage Ranking':'Damage Ranking';
  const title=box('rp-line',box('rp-heading',el('h3',heading),count,stamp),
    switcher(scales,mode,value=>{mode=value;draw();}));
  stage.append(title,tools,results);
  const podium=tab==='player'&&detailPanel(data,player);
  if(podium)app.append(podium);
  draw();
 }
 async function load(day,cutoff){
  const ticket=++seq;
  const priorDay=data?.day;
  root.setAttribute('aria-busy','true');
  root.replaceChildren(app);app.replaceChildren(message('Loading…'));
  try{
   const response=await call({action:'hub-content-list',kind:'nvsp-rampage',...(day?{day}:{}),...(cutoff?{asOf:cutoff}:{})});
   if(ticket!==seq||root.hidden)return;
   if(response?.allowed!==true){data=null;app.replaceChildren(message('Access denied'));return;}
   if(response.server!==1616||!Array.isArray(response.snapshots)||!Array.isArray(response.days))throw Error('Invalid report');
   const bossLabels=priorDay===response.day&&data&&lineupFor(data).key===lineupFor(response).key?data.bossLabels:new Map();
   data={...response,bossLabels};asOf=cutoff;
   if(priorDay!==response.day){reminders={...newReminders(),marked:reminders.marked,open:reminders.open};scope={};filters=defaults();chosen=undefined;}
   if(filters.tag&&!selectReading(data,'player',scope.player)?.rows.some(r=>r.tag===filters.tag))filters.tag='';
   render();
  }catch{
   if(ticket===seq){data=null;app.replaceChildren(message('Could not load standings.',()=>load(day,cutoff)));}
  }finally{if(ticket===seq)root.removeAttribute('aria-busy');}
 }
 function close(){
  ++seq;data=null;reminderOnly=false;reminders=newReminders();scope={};filters=defaults();asOf=chosen=undefined;
  app.replaceChildren();root.removeAttribute('aria-busy');
 }
 window.addEventListener('nova-rampage-close',close);
 window.addEventListener('nova-rampage-open',({detail})=>{
  const next=detail?.tab||tab;
  if(data){switchTo(next);return;}
  reminderOnly=next==='reminders';
  if(reminderOnly)tab='player';
  else if(tabs.some(([key])=>key===next))tab=next;
  onTabChange(reminderOnly?'reminders':tab);load();
 });
 window.addEventListener('nova-language-change',()=>{if(data&&!root.hidden&&!root.hasAttribute('aria-busy'))render();});
 root.addEventListener('click',event=>{for(const menu of app.querySelectorAll('.rp-download[open]'))if(!menu.contains(event.target))menu.open=false;});
}
