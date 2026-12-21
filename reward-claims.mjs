import {node as el,literal,action,icon} from './hub-reports.mjs?v=1';

import {insignia} from './reward-art.mjs?v=1';

const types={fireworks:'Fireworks',gift:'Lucky Gifts',party:'Alliance Parties'};
const box=cls=>el('div',null,cls);
export function claimOrder(list){
 const rows=list.claims.map((r,i)=>({...r,position:list.fragments?null:i+1}));
 const absolute=r=>r.time>=1500000000000;
 if(!rows.every(r=>Number.isSafeInteger(r.time))||
   (list.category==='fireworks'&&rows.some(absolute)&&!rows.every(absolute)))return rows;
 rows.sort((a,b)=>a.time-b.time);
 for(const [i,r] of rows.entries()){
  const tied=rows[i-1]?.time===r.time;
  r.rank=tied?rows[i-1].rank:i+1;
  r.tied=tied||r.time===rows[i+1]?.time;
 }
 return rows;
}
export function counts(lists){
 const players=new Map();
 for(const l of new Map(lists.map(list=>[list.ref,list])).values()){
  for(const row of claimOrder(l)){
   const p=players.get(row.uid)||{uid:row.uid,name:'',total:0,first:0,timed:0};
   if(!p.name)p.name=row.name;
   p.total++;
   if(row.rank)p.timed++;
   if(row.rank===1&&!row.tied)p.first++;
   players.set(row.uid,p);
  }
 }
 return players;
}
function identity(name,uid,profile){
 const person=el('span',null,'rc-person');
 const link=profile?.(uid,name);
 if(link){
  const button=action(null,link,'rc-link');
  button.append(literal('bdi',name||uid));person.append(button);
 }else person.append(name?literal('bdi',name):el('span','Unknown'));
 if(uid)person.append(literal('small',uid));
 return person;
}
function table(labels,rows){
 const wrap=box('rc-scroll'),grid=el('table'),head=grid.createTHead().insertRow(),body=grid.createTBody();
 for(const label of labels){const th=el('th',label);th.scope='col';head.append(th);}
 for(const cells of rows){
  const tr=body.insertRow();
  for(const cell of cells)tr.insertCell().append(cell);
 }
 wrap.append(grid);
 return wrap;
}
const date=stamp=>new Date(stamp*1000).toLocaleString(document.documentElement.lang||'en',{dateStyle:'medium',timeStyle:'medium'});
function detail(list,players,mode,profile,match,analyze){
 const panel=box('rc-detail'),head=box('rc-head'),who=box('rc-who'),meta=box('rc-meta');
 who.append(el('small',list.category==='party'?'Hosted by':'Shared by'),identity(list.sender,list.senderUid,profile));
 meta.append(el('small','First observed'),literal('time',date(list.observed)),el('span',list.label));
 head.append(who,meta);
 const rows=claimOrder(list),timed=!!rows[0]?.rank;
 const title=timed?'Claim order':list.fragments?'Recipients':'List position';
 const subtitle=timed?'Equal times share a place.':list.fragments?'Partial records combined. Order unknown.':'List order only. Claim times are incomplete.';
 const showTime=rows.some(r=>r.time!=null);
 const relative=list.category==='party'||(list.category==='fireworks'&&rows.some(r=>r.time!=null&&r.time<15e11));
 const note=el('p',subtitle,'rc-note');
 const label=box('rc-heading');
 label.append(el('h3',title),literal('strong',rows.length+(list.capacity?' / '+list.capacity:'')));
 panel.append(head,label,note);
 const headings=[timed?'Rank':list.fragments?'—':'List position','Player','Claims'];
 if(showTime)headings.push(relative?'Game time':'UTC');
 if(list.category==='gift')headings.push('Diamonds');
 const entries=rows.map(r=>{
  const pos=literal('b',r.rank?'#'+r.rank:r.position?'#'+r.position:'—');
  const cell=el('span');cell.append(pos);
  if(r.tied)cell.append(el('small','Tied'));
  const person=identity(r.name,r.uid,profile);
  if(match(r.name,r.uid))person.classList.add("rc-found");
  if(r.double)person.append(el('small',list.category==='party'?'Bonus':'Double'));
  const count=action(null,()=>analyze(r.uid),'rc-count');
  count.append(literal('strong',players.get(r.uid).total),icon('filter'));count.title='Position frequency';
  count.setAttribute('aria-label','Position frequency');
  const cells=[cell,person,count];
  if(showTime){
   const value=r.time==null?'—':list.category==='party'||r.time<15e11?String(r.time):new Date(r.time).toISOString().slice(11,23);
   cells.push(literal('span',value));
  }
  if(list.category==='gift')cells.push(literal('span',r.diamonds??'—'));
  return cells;
 });
 if(mode==='cards'){
  const cards=box('rc-cards');
  for(const [place,player,...stats] of entries){
   const card=box('rc-card'),top=box('rc-top');
   top.append(place,player);card.append(top);
   for(const [i,stat] of stats.entries()){
    const pair=box('rc-value');
    pair.append(el('small',headings[i+2]),stat);card.append(pair);
   }
   cards.append(card);
  }
  panel.append(cards);
 }else if(mode==='chart'){
  const chart=box('rc-chart');
  const peak=Math.max(...rows.map(r=>players.get(r.uid).total));
  chart.append(el('small','Claims across loaded records'));
  for(const [i,[place,person,total]] of entries.entries()){
   const bar=box('rc-bar'),value=el('meter');
   value.min=0;value.max=peak;value.value=players.get(rows[i].uid).total;
   value.setAttribute('aria-label','Claims');bar.append(place,person,value,total);
   chart.append(bar);
  }
  panel.append(chart);
 }else panel.append(table(headings,entries));
 return panel;
}
function picker(aria,items,change){
 const select=el('select');select.setAttribute('aria-label',aria);
 for(const [key,label] of items){
  const option=el('option',label);option.value=key;select.append(option);
 }
 select.onchange=()=>change(select.value);
 return select;
}
function reportMenu(selection){
 const menu=el('details',null,'rc-export'),toggle=el('summary','Export'),formats=box('rc-formats');
 const note=el('small');note.setAttribute('role','status');
 toggle.prepend(icon('down'));
 for(const [format,label] of [['xlsx','Excel'],['pdf','PDF'],['png','PNG'],['jpg','JPG']]){
  const button=action(null,async()=>{
   const data=selection();
   if(!data)return;
   formats.inert=true;note.textContent='Preparing…';
   try{
    const {downloadRewards}=await import('./reward-export.mjs?v=1');
    await downloadRewards(format,data);note.textContent='';menu.open=false;toggle.focus();
   }catch{note.textContent='Export failed.';}
   finally{formats.inert=false;}
  });
  button.append(literal('b',label),el('small',format==='xlsx'?'History':'Selected'));
  formats.append(button);
 }
 formats.append(note);menu.append(toggle,formats);
 menu.onkeydown=e=>{if(e.key==='Escape'){menu.open=false;toggle.focus();}};
 menu.onfocusout=e=>{if(e.relatedTarget&&!menu.contains(e.relatedTarget))menu.open=false;};
 return menu;
}
export function setupRewards(root,call,change,openPlayer){
 let category='fireworks',revision=0,lists=[],active='',more=false,busy=false,mode='table';
 let profiles={},selection=null,comparing=false,days=7;
 const comparison=box('rc-comparison');
 let focusUID='';
 function analyze(uid){
  focusUID=uid;comparing=true;days=0;open(category);
 }
 const compare=action('Fair share',()=>{focusUID='';comparing=!comparing;open(category);});
 compare.className='rc-switch';compare.prepend(icon('players'));
 const profile=(uid,name)=>{
  const key=profiles[uid];
  if(typeof key==='string'&&key&&openPlayer)return ()=>openPlayer({key,name:name||uid});
 };
 const app=box('rc-app'),tools=box('rc-tools'),tabs=box('rc-tabs'),results=box('rc-results'),bottom=box('rc-bottom');
 const search=el('input'),refresh=action('Refresh',()=>comparing?loadComparison():load(false),'rc-refresh'),status=el('p',null,'rc-note');
 const order=picker('Sort by',[['new','Newest first'],['old','Oldest first'],['count','Claims'],['host','Name']],render);
 const filter=picker('Filter',[['all','All records'],['timed','Timed lists'],['position','List position'],['fragments','Partial records']],render);
 const views=box('rc-views'),mast=box('rc-mast'),title=box('rc-title'),metrics=box('rc-metrics'),art=box('rc-design');
 search.type='search';search.placeholder='Sender, recipient or UID';search.setAttribute('aria-label',search.placeholder);
 search.oninput=render;status.setAttribute('role','status');
 for(const [k,label] of Object.entries(types)){
  const b=action(label,()=>{if(category!==k)open(k);});
  b.dataset.category=k;b.prepend(icon({fireworks:'stars',gift:'medal',party:'players'}[k]));tabs.append(b);
 }
 for(const [key,label,symbol] of [['table','Table','columns'],['chart','Chart','filter'],['cards','Cards','players']]){
  const button=action(null,()=>{mode=key;render();});
  button.dataset.mode=key;button.title=label;button.setAttribute('aria-label',label);
  button.append(icon(symbol),el('span',label));views.append(button);
 }
 const actions=box('rc-actions'),menu=reportMenu(()=>selection);
 const heading=box('rc-heading');
 title.append(literal('small','NOVA SAPPHIRE  ◆  1616'),el('h2','Rewards'));
 mast.append(art,title,metrics);
 refresh.prepend(icon('reset'));
 actions.append(compare,refresh,menu);heading.append(tabs,actions);
 const finder=box('rc-search');
 finder.append(icon('search'),search);
 tools.append(finder,filter,order,views);
 const help=el('details',null,'rc-help');
 help.append(el('summary','How it works'),el('p','Each player counts once per record. Each fireworks wave is a separate record.'),
  el('p','List positions show the order supplied by the game. Only comparable times establish claim order.'),
  el('p','First observed is the local capture time. Game time uses the original values.'),
  el('p','Search keeps the full list visible. Counts cover matching records only.'));
 app.append(mast,heading,tools,status,results,bottom,help,comparison);
 function switchView(){
  for(const el of [tools,results,bottom,help])el.hidden=comparing;
  if(!comparing)comparison.replaceChildren();
  comparison.hidden=!comparing;compare.setAttribute('aria-pressed',String(comparing));
  compare.replaceChildren(icon(comparing?'previous':'players'),el('span',comparing?'History':'Fair share'));
  menu.hidden=comparing||!selection;
 }
 async function loadComparison(){
  const ticket=++revision,current=()=>ticket===revision;
  selection=null;lists=[];profiles={};menu.hidden=true;
  results.replaceChildren();bottom.replaceChildren();metrics.replaceChildren();comparison.replaceChildren();
  status.textContent='Loading…';refresh.disabled=true;
  try{
   const [{periodData},{compareRewards}]=await Promise.all([import('./reward-frequency.mjs?v=1'),import('./reward-compare.mjs?v=1')]);
   if(!current())return;
   const response=await periodData({category,days,call,current});
   if(!current())return;
   if(response?.denied){status.textContent='Access denied';return;}
   const {panel,data}=compareRewards({category,label:types[category],records:response.lists,
    roster:response.roster,profiles:response.profiles,order:claimOrder,days,openPlayer,focus:focusUID,
    changeDays:value=>{days=value;loadComparison();},
    inspect:list=>{
     if(!current())return;
     comparing=false;lists=response.lists;profiles=response.profiles;
     active=list.ref;busy=false;more=false;filter.value='all';order.value='new';search.value='';
     switchView();render();
     results.querySelector('.rc-detail')?.scrollIntoView({block:'nearest'});
    }
   });
   comparison.replaceChildren(panel);
   for(const [key,value] of [['Records',data.records],['Players',data.players.filter(p=>p.total).length],['Claims',data.total]]){
    const metric=box('rc-metric');metric.append(literal('strong',value.toLocaleString()),el('small',key));metrics.append(metric);
   }
   status.textContent='';
  }catch{
   if(!current())return;
   status.textContent='Could not load rewards.';status.append(action('Try Again',loadComparison));
  }finally{if(current())refresh.disabled=false;}
 }
 function render(){
  const term=search.value.trim().toLowerCase();
  const match=(name,uid)=>!!term&&[name,uid].some(value=>value?.toLowerCase().includes(term));
  const matching=lists.filter(l=>{
   if(term&&!match(l.sender,l.senderUid)&&!l.claims.some(r=>match(r.name,r.uid)))return false;
   if(filter.value==='all')return true;
   const timed=!!claimOrder(l)[0]?.rank;
   return filter.value==='timed'?timed:filter.value==='fragments'?l.fragments:!timed&&!l.fragments;
  });
  if(order.value==='old')matching.reverse();
  if(order.value==='count')matching.sort((a,b)=>b.claims.length-a.claims.length);
  if(order.value==='host')matching.sort((a,b)=>a.sender.localeCompare(b.sender));
  results.replaceChildren();bottom.replaceChildren();
  const players=counts(matching),selected=matching.find(l=>l.ref===active)||matching[0];
  const totals=[...players.values()].sort((a,b)=>b.total-a.total||b.first-a.first||a.uid.localeCompare(b.uid));
  selection=selected?{category,lists:matching,selected,players:totals}:null;
  menu.hidden=!selected;
  metrics.replaceChildren();
  for(const [key,value] of [['Records',matching.length],['Players',players.size],['Claims',totals.reduce((n,p)=>n+p.total,0)]]){
   const metric=box('rc-metric');
   metric.append(literal('strong',busy?'—':value.toLocaleString()),el('small',key));metrics.append(metric);
  }
  for(const b of views.children)b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
  if(selected){
   const records=box('rc-records'),history=box('rc-history');
   const historyTitle=box('rc-heading'),pager=box('rc-pager'),page=literal('span','');
   const relative=step=>{
    const next=history.children[Array.from(history.children).findIndex(b=>b.getAttribute('aria-pressed')==='true')+step];
    if(!next)return;
    next.click();
    next.scrollIntoView({block:'nearest',inline:'nearest'});
   };
   const previous=action(null,()=>relative(-1)),following=action(null,()=>relative(1));
   previous.setAttribute('aria-label','Previous');following.setAttribute('aria-label','Next');
   previous.append(icon('previous'));following.append(icon('next'));
   function updatePager(index){
    previous.disabled=index===0;following.disabled=index===matching.length-1;
    page.textContent=(index+1)+' / '+matching.length;
   }
   pager.append(previous,page,following);historyTitle.append(el('h3','History'),pager);
   updatePager(matching.indexOf(selected));
   records.append(historyTitle,history);
   for(const l of matching){
    const b=action(null,()=>{
     active=l.ref;selection.selected=l;updatePager(matching.indexOf(l));
     for(const item of history.children)item.setAttribute('aria-pressed',String(item===b));
     results.lastElementChild.replaceWith(detail(l,players,mode,profile,match,analyze));
    });
    b.setAttribute('aria-pressed',String(l===selected));
    b.append(identity(l.sender,l.senderUid),literal('strong',l.claims.length),literal('time',date(l.observed)));
    history.append(b);
   }
   results.append(records,detail(selected,players,mode,profile,match,analyze));
   const chosen=history.querySelector('[aria-pressed=true]');
   if(chosen){
    history.scrollTop=chosen.offsetTop;
    if(history.scrollWidth>history.clientWidth)history.scrollLeft=chosen.offsetLeft-(document.documentElement.dir==='rtl'?history.clientWidth-chosen.offsetWidth:0);
   }
  }else if(!busy){
   const empty=box('rc-empty');
   empty.append(insignia(category),el('p',lists.length?'No matches':'No rewards received from Scout yet.'));
   if(lists.length)empty.append(action('Reset',()=>{search.value='';filter.value='all';render();}));
   results.append(empty);
  }
  if(more){const older=action('Show more',()=>load(true));older.disabled=busy;bottom.append(older);}
  if(!matching.length)return;
  const scope=box('rc-scope');
  scope.append(el('span','Claims across loaded records'),literal('b',matching.length),el('span','Records'));
  bottom.append(scope);
  const byPlayer=el('details',null,'rc-totals'),summary=el('summary','Claims by player');
  byPlayer.append(summary);
  byPlayer.ontoggle=()=>{
   if(!byPlayer.open||byPlayer.children.length>1)return;
   const grid=box('rc-summary-table');
   const sort=picker('Sort by',[['total','Claims'],['first','First without ties'],['name','Name']],show);
   function show(){
    const sorted=totals.slice();
    if(sort.value==='first')sorted.sort((a,b)=>b.first-a.first);
    if(sort.value==='name')sorted.sort((a,b)=>a.name.localeCompare(b.name));
    grid.replaceChildren(table(['Player','Claims','First without ties','Timed lists'],sorted.map(p=>[
      identity(p.name,p.uid,profile),literal('b',p.total),literal('span',p.timed?p.first:'—'),literal('span',p.timed)])));
   }
   byPlayer.append(sort,grid);show();
  };
  bottom.append(byPlayer);
 }
 async function load(append){
  const ticket=++revision;
  busy=true;status.textContent='Loading…';refresh.disabled=true;
  if(!append){lists=[];more=false;profiles={};}
  render();
  try{
   const result=await call({action:'hub-content-list',kind:'nvsp-rewards',category,...(append?{before:lists.at(-1).ref}:{})});
   if(ticket!==revision)return;
   if(result?.allowed!==true){
    lists=[];more=false;profiles={};selection=null;metrics.replaceChildren();menu.hidden=true;
    results.replaceChildren();bottom.replaceChildren();status.textContent='Access denied';return;
   }
   if(result.category!==category||!Array.isArray(result.lists)||result.lists.some(l=>l.category!==category||!l.claims?.length))throw Error();
   profiles={...profiles,...result.profiles};
   lists=[...new Map([...lists,...result.lists].map(l=>[l.ref,l])).values()];
   more=result.more===true;status.textContent='';busy=false;render();
  }catch{
   if(ticket!==revision)return;
   busy=false;status.textContent='Could not load rewards.';render();status.append(action('Try Again',()=>load(append)));
  }finally{
   if(ticket===revision){busy=false;refresh.disabled=false;}
  }
 }
 function open(tab){
  if(category!==tab)focusUID='';
  category=Object.hasOwn(types,tab)?tab:category;
  change(category);search.value='';active='';filter.value='all';order.value='new';menu.open=false;
  art.replaceChildren(insignia(category));
  for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.category===category));
  root.replaceChildren(app);switchView();return comparing?loadComparison():load(false);
 }
 return {open,close(){revision++;focusUID='';comparison.replaceChildren();lists=[];selection=null;profiles={};results.replaceChildren();bottom.replaceChildren();root.replaceChildren();}};
}
