import {node as el,literal,action,icon} from './hub-reports.mjs?v=1';

import {timeOrder,msText,timingNote,isObservation} from './reward-timing.mjs?v=1';
import {dronePatterns} from './reward-events.mjs?v=1';
import {insignia} from './reward-art.mjs?v=1';

import {periodData} from './reward-frequency.mjs?v=3';
import {itemName,itemText} from './reward-items.mjs?v=1';
import {rewardTile} from './train-platform.mjs?v=options-1';

const types={fireworks:'Fireworks',gift:'Lucky Gifts',party:'Alliance Parties',dig:'Dig Rewards'};
const local=value=>globalThis.NovaHubI18n?.t(value)??value;
function stacks(items){
 if(!items?.length)return literal('span','—');
 const group=box('rc-stacks');
 for(const item of items){
  const tile=el('span',null,'rc-stack'),name=itemName(item);
  tile.title='#'+item.type+'/'+item.id;
  if(name)tile.append(rewardTile(el,item.id,0,false,'classic'),el('span',name));
  else tile.append(literal('bdi',tile.title));
  tile.append(literal('bdi','× '+item.quantity.toLocaleString(document.documentElement.lang||'en'),'rc-qty'));
  group.append(tile);
 }
 return group;
}
const box=cls=>el('div',null,cls);
export function claimOrder(list){
 const rows=list.claims.map((r,i)=>({...r,position:list.fragments?null:i+1}));
 const clock=timeOrder(rows,list.category);
 if(!clock)return rows;
 rows.sort((a,b)=>clock(a)-clock(b));
 for(const [i,r] of rows.entries()){
  const tied=i>0&&clock(rows[i-1])===clock(r);
  r.rank=tied?rows[i-1].rank:i+1;
  r.tied=tied||i+1<rows.length&&clock(rows[i+1])===clock(r);
 }
 return rows;
}
// Screen observations have no game IDs. Count an exact spelling once per
// screen record, with its local section and row, outside all UID analytics.
export function screenCounts(lists){
 const byName=new Map();
 for(const list of new Map(lists.map(l=>[l.ref,l])).values()){
  const seen=new Set();
  for(const row of list.claims){
   if(!row.name||seen.has(row.name))continue;
   seen.add(row.name);
   const p=byName.get(row.name)||{name:row.name,total:0,appearances:[]};
   p.total++;
   p.appearances.push({sender:list.sender,section:row.section,row:row.row});
   byName.set(row.name,p);
  }
 }
 return byName;
}
export function counts(lists){
 const players=new Map();
 for(const l of new Map(lists.map(list=>[list.ref,list])).values()){
  if(l.day)continue;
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
const when=list=>list.day?new Date(list.day+'T00:00:00Z').toLocaleDateString(document.documentElement.lang||'en',{dateStyle:'medium',timeZone:'UTC'}):date(list.observed);
function screenRow(row){
 const label=el('span');
 label.append(literal('b',row.row));
 if(row.section==='opening'||row.section==='lower')label.append(el('small',row.section==='opening'?'Opening rows':'Lower rows'));
 return label;
}
function reach(total,recorded){
 const label=el('span',null,'rc-rate');
 label.append(literal('strong',total+' / '+recorded),
  literal('small',(total/recorded).toLocaleString(document.documentElement.lang||'en',{style:'percent',maximumFractionDigits:1})));
 return label;
}
function digTimeline(list,profile){
 const panel=el('details',null,'rc-timeline');
 panel.open=!list.claims.length;
 panel.append(el('summary','Dig timeline'));
 for(const [index,t] of list.digTraces.entries()){
  const rows=[];
  if(t.mapMs!=null)rows.push({atMs:t.mapMs,label:'Map appearance'});
  for(const s of t.shares)rows.push({...s,label:'Alliance share'});
  for(const s of t.squads)rows.push({...s,label:'Squad sent'});
  if(t.endMs!=null)rows.push({atMs:t.endMs,label:'Dig completed'});
  const title=el('strong','Nova Scout');
  title.append(' ',literal('bdi',index+1));
  const trail=el('ol');
  for(const row of rows.sort((a,b)=>a.atMs-b.atMs)){
   const item=el('li'),time=box('rc-person'),event=box('rc-person');
   time.append(literal('bdi',new Date(row.atMs).toISOString().slice(11,23)+' UTC'),
    literal('small',t.mapMs==null?'—':msText({ms:row.atMs-t.mapMs})));
   event.append(el('span',row.label));
   if(row.uid)event.append(identity(row.name,row.uid,profile));
   item.append(time,event);trail.append(item);
  }
  panel.append(title,trail);
 }
 panel.append(el('p','Times are local receipt gaps from map appearance on each Scout. A squad dispatch is separate from a claim.','rc-note'));
 return panel;
}
function dispatchReview(lists,profile,term,match,mode){
 const players=dronePatterns(lists).filter(p=>!term||match(p.name,p.uid));
 if(!players.length)return;
 const panel=el('details',null,'rc-totals rc-dispatch');
 panel.open=true;
 const tools=box('rc-heading'),grid=box('rc-summary-table');
 const sort=picker('Sort by',[['fast','Before share ≤ 1 s'],['total','Dispatches'],['ms','Median delay'],['name','Name']],show);
 tools.append(el('strong','Drone dig'),sort);
 panel.append(el('summary','Squads before the first observed share'),tools,
  el('p','One dispatch per player per dig owned by someone else. All Scouts reporting that dispatch must agree on order. Missing shares, ties and disagreements are excluded from the rate.','rc-note'),
  grid,el('p','The 95% range estimates the fast dispatch rate assuming independent digs. Reward counts cover those fast dispatches only. A depleted pool cannot show who missed out or prove automation.','rc-note'));
 function show(){
  const sorted=[...players].sort((a,b)=>sort.value==='name'?a.name.localeCompare(b.name):
   sort.value==='ms'?a.ms-b.ms:sort.value==='total'?b.total-a.total:b.fast-a.fast||b.comparable-a.comparable);
  const ratio=(n,d)=>d?reach(n,d):literal('span','—');
  const percent=n=>n.toLocaleString(document.documentElement.lang||'en',{style:'percent',maximumFractionDigits:1});
  const labels=['Name','Before share ≤ 1 s','95% range','Before share','Dispatches','Median delay',
    'No share observed','Uncertain order','Reward observed','Pool depleted'];
  const entries=sorted.map(p=>[
    identity(p.name,p.uid,profile),ratio(p.fast,p.comparable),literal('bdi',p.interval?p.interval.map(percent).join(' – '):'—'),
    ratio(p.before,p.comparable),p.total,msText(p),p.missing,p.uncertain,ratio(p.rewarded,p.fast),ratio(p.empty,p.knownPool)
  ]);
  if(mode==='table'){grid.replaceChildren(table(labels,entries));return;}
  const content=box(mode==='cards'?'rc-cards':'rc-chart');
  for(const [i,p] of sorted.entries()){
   const card=box(mode==='cards'?'rc-card':'rc-dispatch-line');
   const [person,ratioCell,interval,...rest]=entries[i];
   const name=box('rc-top'),plot=box('rc-dispatch-plot');
   name.append(person,ratioCell);
   const scale=el('meter');
   scale.min=0;scale.max=1;scale.value=p.comparable?p.fast/p.comparable:0;
   scale.setAttribute('aria-label',local('Before share ≤ 1 s'));
   plot.append(el('small','Before share ≤ 1 s'));
   if(p.comparable)plot.append(scale);
   else plot.append(literal('bdi','—'));
   const range=box('rc-value');
   range.append(el('small','95% range'),interval);
   card.append(name,plot,range);
   if(mode==='cards')for(const [j,value] of rest.entries()){
    const pair=box('rc-value');
    pair.append(el('small',labels[j+3]),value);card.append(pair);
   }
   content.append(card);
  }
  grid.replaceChildren(content);
 }
 show();
 return panel;
}
function participationButton(player,recorded,analyze){
 const button=action(null,()=>analyze(player.uid),'rc-count');
 button.append(reach(player.total,recorded),icon('filter'));button.title='Position frequency';
 button.setAttribute('aria-label',[local('Position frequency'),player.name||player.uid,player.total+' / '+recorded].join(' · '));
 return button;
}
function detail(list,players,mode,profile,match,analyze,recorded){
 const panel=box('rc-detail'),head=box('rc-head'),who=box('rc-who'),meta=box('rc-meta');
 const screen=!!list.day;
 const player=r=>players.get(screen?r.name:r.uid);
 const dig=list.category==='dig',treasure=!screen&&(dig||list.category==='party');
 who.append(el('small',dig?'Dig owner':list.category==='party'?'Hosted by':'Shared by'),identity(list.sender,list.senderUid,profile));
 meta.append(el('small',screen?'Screen records':'First observed'),literal('time',when(list)));
 if(screen&&list.giftDiamonds){
  const amount=el('span','Diamonds');amount.prepend(literal('bdi',list.giftDiamonds.toLocaleString()+' '));meta.append(amount);
 }else if(!screen)meta.append(el('span',list.label));
 head.append(who);
 if(dig){
  const sharer=box('rc-who');
  sharer.append(el('small','Shared by'),identity(list.sharedBy,list.sharedByUid,profile));
  head.append(sharer);
 }
 head.append(meta);panel.append(head);
 if(dig||list.offers||list.remaining!=null){
  const pool=box('rc-pool'),offer=box('rc-offer');
  offer.append(el('small','Offered rewards'),list.offers?stacks(list.offers):el('span','Unknown'));
  if(!isObservation(list))pool.append(offer);
  if(list.remaining!=null){
   const left=box('rc-left');
   left.append(el('small','Remaining (estimate)'),literal('strong',isObservation(list)?list.remaining+' / '+list.capacity:list.remaining));
   pool.append(left);
  }
  panel.append(pool);
 }
 if(dig&&list.digTraces?.length)panel.append(digTimeline(list,profile));
 if(!list.claims.length){
  panel.append(el('p','No claims observed yet. This record is excluded from Fair share.','rc-note'));
  return panel;
 }
 const rows=screen?list.claims:claimOrder(list),timed=!screen&&!!rows[0]?.rank;
 const watched=isObservation(list);
 const title=screen?'Screen row':watched?'Receipt order':timed?'Claim order':list.fragments?'Recipients':'List position';
 const subtitle=screen?'Partial screens show visible rows only. Counts use exact names. Claim times and player IDs are unknown. These records are excluded from Fair share.':
  timed?'Equal times share a place.':list.fragments?'Partial records combined. Order unknown.':'List order only. Claim times are incomplete.';
 const showTime=!screen&&rows.some(r=>r.time>=15e11)&&!treasure;
 const note=el('p',subtitle,'rc-note');
 const label=box('rc-heading');
 const size=screen?list.shown:list.capacity;
 label.append(el('h3',title),literal('strong',rows.length+(size?' / '+size:'')));
 panel.append(label,note);
 if(!screen)panel.append(el('p',timingNote(watched),'rc-note'));
 const headings=[screen?'Screen row':timed?'Rank':list.fragments?'—':'List position','Player',screen?'Appearances':'Claimed / recorded'];
 if(treasure)headings.push('Claimed rewards');
 if(!screen)headings.push(watched?'Observer delay':'Claim time (ms)');
 if(watched)headings.push('Scouts','Spread (ms)');
 if(showTime)headings.push('UTC');
 if(list.category==='gift')headings.push('Diamonds');
 if(screen&&list.category==='party')headings.push('Level','Reward');
 const entries=rows.map(r=>{
  const pos=literal('b',r.rank?'#'+r.rank:r.position?'#'+r.position:'—');
  const cell=el('span');cell.append(pos);
  if(r.tied)cell.append(el('small','Tied'));
  const person=identity(r.name,r.uid,profile);
  if(match(r.name,r.uid))person.classList.add("rc-found");
  if(r.double)person.append(el('small',treasure?'Bonus':'Double'));
  if(screen&&r.lucky)person.append(el('small','Lucky One'));
  const count=screen?reach(player(r).total,recorded):participationButton(player(r),recorded,analyze);
  const cells=[screen?screenRow(r):cell,person,count];
  if(treasure)cells.push(stacks(r.items));
  if(!screen){
   const delay=box('rc-clock');
   delay.append(literal('bdi',msText(r)),el('small',r.basis));cells.push(delay);
  }
  if(watched)cells.push(literal('span',r.observers??'—'),literal('span',r.observers>1?r.spread+' ms':'—'));
  if(showTime){
   const value=r.time==null||r.time<15e11?'—':new Date(r.time).toISOString().slice(11,23);
   cells.push(literal('span',value));
  }
  if(list.category==='gift')cells.push(literal('span',r.diamonds??'—'));
  if(screen&&list.category==='party'){
   const item=el('span',r.item);
   item.prepend(literal('bdi',r.quantity+' × '));cells.push(literal('span',r.level),item);
  }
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
  const peak=recorded;
  chart.append(el('small',screen?'Appearances':'Claims across loaded records'));
  for(const [i,[place,person,total]] of entries.entries()){
   const bar=box('rc-bar'),value=el('meter');
   value.min=0;value.max=peak;value.value=player(rows[i]).total;
   value.setAttribute('aria-label',headings[2]);bar.append(place,person,value,total);
   if(!screen)person.append(literal('bdi',msText(rows[i]),'rc-clock'));
   if(treasure&&rows[i].items)bar.append(stacks(rows[i].items));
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
    const {downloadRewards}=await import('./reward-export.mjs?v=5');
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
 let category='fireworks',revision=0,lists=[],active='',busy=false,mode='table';
 let screens=[],screen=false,observations=[],watching=false,historyReady=false;
 let totalsOpen=false,totalsSort='total';
 let profiles={},selection=null,comparing=false,days=0;
 const comparison=box('rc-comparison'),preview=el('dialog',null,'rp-preview');
 let reviewing=false,reviewDays=0,settings={};
 const patterns=action('Claim patterns',()=>open(reviewing?category:'patterns'),'rp-open');
 patterns.prepend(icon('filter'));
 preview.onclose=()=>{if(!preview.open)preview.replaceChildren();};
 let focusUID='';
 function analyze(uid,list){
  open(list?.category||category,{fair:true,uid,observer:list?isObservation(list):watching});
 }
 const compare=action('Fair share',()=>open(category,{fair:!comparing}));
 compare.className='rc-switch';compare.prepend(icon('players'));
 const profile=(uid,name)=>{
  const key=profiles[uid];
  if(typeof key==='string'&&key&&openPlayer)return ()=>openPlayer({key,name:name||uid});
 };
 const app=box('rc-app'),tools=box('rc-tools'),tabs=box('rc-tabs'),results=box('rc-results'),bottom=box('rc-bottom');
 // Keep one native keyboard action per selection. The rest of its row can
 // activate it too, without hijacking a profile link or copying text.
 app.addEventListener('click',event=>{
  if(event.defaultPrevented||event.target.closest('button,a,summary,input,select,textarea'))return;
  const row=event.target.closest('tbody tr,.rc-card,.rc-bar');
  const button=row?.querySelector('.rc-pick,.rc-count');
  if(!button)return;
  const range=window.getSelection();
  if(range&&!range.isCollapsed&&range.containsNode(row,true))return;
  button.click();
 });
 const search=el('input'),refresh=action('Refresh',()=>reviewing?loadReview():comparing?loadComparison():load(),'rc-refresh'),status=el('p',null,'rc-note');
 const order=picker('Sort by',[['new','Newest first'],['old','Oldest first'],['count','Claims'],['host','Name']],render);
 const filter=picker('Filter',[['all','All records'],['timed','Timed lists'],['position','List position'],['fragments','Partial records']],render);
 for(const [key,label] of [['regular','Regular dig'],['drone','Drone dig'],['pending','No claims']]){
  const option=el('option',label);option.value=key;option.hidden=true;filter.append(option);
 }
 const views=box('rc-views'),mast=box('rc-mast'),title=box('rc-title'),metrics=box('rc-metrics'),art=box('rc-design');
 const sources=box('rc-scope rc-sources');
 for(const [kind,label] of [['scout','Nova Scout'],['screen','Screen records'],['observer','Observer delay']]){
  const button=action(label,()=>{
   screen=kind==='screen';watching=kind==='observer';active='';filter.value='all';menu.open=false;
   totalsOpen=false;totalsSort='total';render();
  });
  button.dataset.source=kind;sources.append(button);
 }
 search.type='search';search.placeholder='Sender, recipient or UID';search.setAttribute('aria-label',search.placeholder);
 search.oninput=render;status.setAttribute('role','status');
 for(const [k,label] of Object.entries(types)){
  const b=action(label,()=>{if(reviewing||comparing||category!==k)open(k);});
  b.dataset.category=k;b.prepend(icon({fireworks:'stars',gift:'medal',party:'players',dig:'meteor'}[k]));tabs.append(b);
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
 actions.append(patterns,compare,refresh,menu);heading.append(tabs,actions);
 const finder=box('rc-search');
 finder.append(icon('search'),search);
 tools.append(finder,filter,order,views);
 const help=el('details',null,'rc-help');
 help.append(el('summary','How it works'),el('p','Each player counts once per record. Each fireworks wave is a separate record.'),
  el('p','List positions show the order supplied by the game. Only comparable times establish claim order.'),
  el('p','First observed is the local capture time. Game time uses the original values.'),
  el('p','Participation counts lists with recipients. Search keeps the denominator unchanged.'));
 const digHelp=el('p','Shared by identifies the first matching share Scout observed. Remaining is the lowest reported count. Offers do not establish individual payouts.');
 help.append(digHelp);
 app.append(mast,heading,sources,tools,status,results,bottom,help,comparison,preview);
 function switchView(){
  const analysis=comparing||reviewing;
  for(const el of [tools,results,bottom,help])el.hidden=analysis;
  sources.hidden=analysis||(!screens.length&&!observations.length);
  if(!analysis)comparison.replaceChildren();
  patterns.setAttribute('aria-pressed',String(reviewing));
  compare.hidden=reviewing;comparison.hidden=!analysis;
  compare.setAttribute('aria-pressed',String(comparing));
  compare.replaceChildren(icon(comparing?'previous':'players'),el('span',comparing?'History':'Fair share'));
  menu.hidden=analysis||!selection;
 }
 function inspectRecord(list,group,links,uid){
  profiles=links;
  const head=box('rc-heading');
  const close=action('Close',()=>preview.close());
  head.append(el('h3',types[list.category]),close);
  const panel=detail(list,group.players,'table',(id,name)=>{
   const show=profile(id,name);
   if(show)return ()=>{preview.close();show();};
  },(_,id)=>uid===id,id=>analyze(id,list),group.records);
  preview.setAttribute('aria-label',types[list.category]);
  preview.replaceChildren(head,panel);preview.showModal();
  panel.querySelector('.rc-found')?.scrollIntoView({block:'center'});
 }
 async function loadReview(){
  const ticket=++revision,current=()=>ticket===revision;
  selection=null;lists=[];screens=[];screen=false;profiles={};menu.hidden=true;
  observations=[];
  results.replaceChildren();bottom.replaceChildren();metrics.replaceChildren();comparison.replaceChildren();
  status.textContent='Loading…';refresh.disabled=true;
  try{
   const {reviewPatterns}=await import('./reward-review.mjs?v=3');
   if(!current())return;
   const metricsFor=({records,players,claims})=>{
    metrics.replaceChildren();
    for(const [key,value] of [['Records',records],['Players',players],['Claims',claims]]){
     const metric=box('rc-metric');metric.append(literal('strong',value.toLocaleString()),el('small',key));metrics.append(metric);
    }
   };
   const view=await reviewPatterns({types,call,current,days:reviewDays,order:claimOrder,settings,openPlayer,metricsFor,
    changeDays:value=>{reviewDays=value;loadReview();},inspect:inspectRecord});
   if(!current())return;
   if(view.denied){status.textContent='Access denied';return;}
   comparison.replaceChildren(view.panel);
   if(!metrics.childElementCount)metricsFor({records:0,players:0,claims:0});
   status.textContent='';
  }catch{
   if(!current())return;
   status.textContent='Could not load rewards.';status.append(action('Try Again',loadReview));
  }finally{if(current())refresh.disabled=false;}
 }
 async function loadComparison(reveal=false){
  const ticket=++revision,current=()=>ticket===revision;
  // Analysis omits screen records. Retain only this category's authorized
  // history while comparing, and discard it on a denial or a section change.
  selection=null;lists=[];observations=[];profiles={};menu.hidden=true;
  results.replaceChildren();bottom.replaceChildren();metrics.replaceChildren();comparison.replaceChildren();
  status.textContent='Loading…';refresh.disabled=true;
  try{
   const {compareRewards}=await import('./reward-compare.mjs?v=4');
   if(!current())return;
   const response=await periodData({category,days,call,current});
   if(!current())return;
   if(response?.denied){screens=[];screen=false;historyReady=false;status.textContent='Access denied';return;}
   const collection=watching?response.observations:response.lists;
   const {panel,data}=compareRewards({category,label:watching?'Fireworks observations':types[category],records:collection,
    roster:response.roster,profiles:response.profiles,order:claimOrder,days,openPlayer,focus:focusUID,
    changeFocus:uid=>{focusUID=uid;},
    changeDays:value=>{days=value;loadComparison();},
    inspect:list=>{
     if(!current())return;
     comparing=false;screen=false;lists=response.lists;observations=response.observations;profiles=response.profiles;
     active=list.ref;busy=false;filter.value='all';order.value='new';search.value='';
     switchView();
     if(days||(!historyReady&&['gift','party'].includes(category))){
      load(list.ref);
      return;
     }
     render();
     results.querySelector('.rc-detail')?.scrollIntoView({block:'nearest'});
    }
   });
   comparison.replaceChildren(panel);
   if(reveal){
    const selected=panel.querySelector('.rc-pick[aria-pressed=true]');
    selected?.scrollIntoView({block:'nearest'});
    panel.querySelector('.rc-spotlight')?.scrollIntoView({block:'start'});
   }
   for(const [key,value] of [['Records',data.records],['Players',data.players.filter(p=>p.total).length],['Claims',data.total]]){
    const metric=box('rc-metric');metric.append(literal('strong',value.toLocaleString()),el('small',key));metrics.append(metric);
   }
   status.textContent='';
  }catch{
   if(!current())return;
   status.textContent='Could not load rewards.';status.append(action('Try Again',()=>loadComparison(reveal)));
  }finally{if(current())refresh.disabled=false;}
 }
 function render(){
  sources.hidden=comparing||(!screens.length&&!observations.length);
  for(const b of sources.children){
   b.hidden=b.dataset.source==='screen'?!screens.length:b.dataset.source==='observer'&&!observations.length;
   b.setAttribute('aria-pressed',String(b.dataset.source===(screen?'screen':watching?'observer':'scout')));
  }
  filter.hidden=screen;help.hidden=screen||comparing;
  const dataset=screen?screens:watching?observations:lists;
  search.placeholder=screen?'Name':['dig','party'].includes(category)?'Name, UID or item':'Sender, recipient or UID';
  digHelp.hidden=category!=='dig';
  search.setAttribute('aria-label',search.placeholder);
  const term=search.value.trim().toLowerCase();
  const match=(name,uid)=>!!term&&[name,uid].some(value=>value?.toLowerCase().includes(term));
  const cohort=dataset.filter(l=>{
   if(screen||filter.value==='all')return true;
   if(filter.value==='regular')return l.label==='Regular dig';
   if(filter.value==='drone')return l.label==='Drone dig';
   if(filter.value==='pending')return l.claims.length===0;
   if(!l.claims.length)return false;
   const timed=!!claimOrder(l)[0]?.rank;
   return filter.value==='timed'?timed:filter.value==='fragments'?l.fragments:!timed&&!l.fragments;
  });
  const recorded=cohort.filter(l=>l.claims.length).length;
  const hasItem=items=>items?.some(item=>match(itemText(item,local),String(item.id))||match(itemName(item)));
  const matching=cohort.filter(l=>!term||match(l.sender,l.senderUid)||match(l.sharedBy,l.sharedByUid)||
    l.digTraces?.some(t=>[...t.shares,...t.squads].some(r=>match(r.name,r.uid)))||
    match(l.label,local(l.label))||hasItem(l.offers)||l.claims.some(r=>match(r.name,r.uid)||hasItem(r.items)));
  if(order.value==='old')matching.reverse();
  if(order.value==='count')matching.sort((a,b)=>b.claims.length-a.claims.length);
  if(order.value==='host')matching.sort((a,b)=>a.sender.localeCompare(b.sender));
  results.replaceChildren();bottom.replaceChildren();
  const missing=active&&!dataset.some(l=>l.ref===active);
  const players=screen?screenCounts(cohort):counts(cohort),selected=!missing&&(matching.find(l=>l.ref===active)||matching[0]);
  const totals=[...players.values()].sort((a,b)=>b.total-a.total||(screen?a.name.localeCompare(b.name):b.first-a.first||a.uid.localeCompare(b.uid)));
  selection=selected&&!screen?{category,lists:matching,selected,players:totals,recorded}:null;
  menu.hidden=!selection;
  metrics.replaceChildren();
  for(const [key,value] of [['Records',cohort.length],[screen?'Names':'Players',players.size],[screen?'Appearances':'Claims',totals.reduce((n,p)=>n+p.total,0)]]){
   const metric=box('rc-metric');
   metric.append(literal('strong',busy?'—':value.toLocaleString()),el('small',key));metrics.append(metric);
  }
  for(const b of views.children)b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
  if(matching.length){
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
    previous.disabled=index<=0;following.disabled=index===matching.length-1;
    page.textContent=(index<0?'—':index+1)+' / '+matching.length;
   }
   pager.append(previous,page,following);historyTitle.append(el('h3','History'),pager);
   updatePager(matching.indexOf(selected));
   records.append(historyTitle,history);
   for(const l of matching){
    const b=action(null,()=>{
     active=l.ref;
     if(missing){render();return;}
     if(selection)selection.selected=l;updatePager(matching.indexOf(l));
     for(const item of history.children)item.setAttribute('aria-pressed',String(item===b));
     results.lastElementChild.replaceWith(detail(l,players,mode,profile,match,analyze,recorded));
    });
    b.setAttribute('aria-pressed',String(l===selected));
    const balance=isObservation(l)&&l.remaining!=null;
    b.append(identity(l.sender,l.senderUid),literal('strong',balance?l.remaining+' / '+l.capacity:l.claims.length));
    if(balance)b.append(el('small','Remaining (estimate)'));
    if(category==='dig'){
     const desc=el('small',l.label);
     if(l.sharedBy||l.sharedByUid)desc.append(' · ',literal('bdi',l.sharedBy||l.sharedByUid));
     b.append(desc);
    }
    b.append(literal('time',when(l)));
    history.append(b);
   }
   results.append(records);
   if(selected)results.append(detail(selected,players,mode,profile,match,analyze,recorded));
   const chosen=history.querySelector('[aria-pressed=true]');
   if(chosen){
    history.scrollTop=chosen.offsetTop;
    if(history.scrollWidth>history.clientWidth)history.scrollLeft=chosen.offsetLeft-(document.documentElement.dir==='rtl'?history.clientWidth-chosen.offsetWidth:0);
   }
  }
  if(!selected&&!busy){
   const empty=box('rc-empty');
   empty.append(insignia(category),el('p',missing?'No matching records':dataset.length?'No matches':'No rewards received from Scout yet.'));
   if(dataset.length)empty.append(action('Reset',()=>{active='';search.value='';filter.value='all';render();}));
   results.append(empty);
  }
  if(!matching.length)return;
  if(screen){
   const summary=el('details',null,'rc-totals');summary.open=true;
   summary.append(el('summary','Appearances'),table(['Name','Appearances','Screen row'],totals.map(p=>{
    const trail=box('rc-history-rows');
    for(const a of p.appearances){
     const pair=box('rc-scope');pair.append(literal('bdi',a.sender),screenRow(a));trail.append(pair);
    }
    return [literal('bdi',p.name),reach(p.total,recorded),trail];
   })));
   bottom.append(summary);return;
  }
  if(category==='dig'){
   const review=dispatchReview(cohort,profile,term,match,mode);
   if(review){
    bottom.append(review);
    const jump=action('Squads before the first observed share',()=>{
     review.open=true;review.querySelector('summary').focus({preventScroll:true});
     review.scrollIntoView({block:'start'});
    },'rc-jump');
    jump.prepend(icon('filter'));
    results.querySelector('.rc-history').before(jump);
   }
  }
  const scope=box('rc-scope');
  scope.append(el('span','Claims across loaded records'),literal('b',recorded),el('span','Records'));
  if(!recorded)return;
  bottom.append(scope);
  const byPlayer=el('details',null,'rc-totals'),summary=el('summary','Claims by player');
  byPlayer.append(summary);
  byPlayer.ontoggle=()=>{
   if(!byPlayer.isConnected)return;
   totalsOpen=byPlayer.open;
   if(!totalsOpen||byPlayer.children.length>1)return;
   const grid=box('rc-summary-table');
   const sort=picker('Sort by',[['total','Claims'],['first','First without ties'],['name','Name']],show);
   sort.value=totalsSort;
   function show(){
    totalsSort=sort.value;
    const sorted=totals.slice();
    if(sort.value==='first')sorted.sort((a,b)=>b.first-a.first);
    if(sort.value==='name')sorted.sort((a,b)=>a.name.localeCompare(b.name));
    grid.replaceChildren(table(['Player','Claimed / recorded','First without ties','Timed lists'],sorted.map(p=>[
      identity(p.name,p.uid,profile),participationButton(p,recorded,analyze),literal('span',p.timed?p.first:'—'),literal('span',p.timed)])));
   }
   byPlayer.append(sort,grid);show();
  };
  bottom.append(byPlayer);byPlayer.open=totalsOpen;
 }
 async function load(requestedRef=''){
  const ticket=++revision;
  historyReady=false;
  busy=true;status.textContent='Loading…';refresh.disabled=true;
  const keepScreens=screen&&screens.length>0;
  observations=[];
  lists=[];screens=[];screen=false;profiles={};
  render();
  try{
   const result=await periodData({category,days:0,analysis:false,call,current:()=>ticket===revision});
   if(ticket!==revision)return;
   if(result.denied){
    lists=[];screens=[];screen=false;sources.hidden=true;profiles={};selection=null;metrics.replaceChildren();menu.hidden=true;
    results.replaceChildren();bottom.replaceChildren();status.textContent='Access denied';return;
   }
   if(Array.isArray(result.screens)){
    screens=result.screens.filter(l=>l.category===category&&/^\d{4}-\d\d-\d\d$/.test(l.day)&&
     Array.isArray(l.claims)&&l.claims.length&&l.claims.every(r=>r.name&&Number.isInteger(r.row)&&!r.uid&&r.time==null));
    screen=!watching&&screens.length>0&&(keepScreens||!result.lists.length);
   }
   profiles=result.profiles;lists=result.lists;observations=result.observations;
   historyReady=true;
   watching=!!observations.length&&(watching||(!lists.length&&!screen));
   status.textContent='';busy=false;render();
   if(requestedRef)results.querySelector('.rc-detail,.rc-empty')?.scrollIntoView({block:'nearest'});
  }catch{
   if(ticket!==revision)return;
   busy=false;status.textContent='Could not load rewards.';render();status.append(action('Try Again',()=>load(requestedRef)));
  }finally{
   if(ticket===revision){busy=false;refresh.disabled=false;}
  }
 }
 function open(tab,{fair=false,uid='',observer}={}){
  if(preview.open)preview.close();
  const returning=comparing&&tab===category&&!fair;
  reviewing=tab==='patterns';
  comparing=fair;focusUID=uid;
  if(category!==tab||uid)days=0;
  if(category!==tab){screens=[];screen=false;watching=false;historyReady=false;}
  if(observer!=null)watching=observer;
  category=Object.hasOwn(types,tab)?tab:category;
  change(reviewing?'patterns':category);menu.open=false;
  if(!returning&&!fair){
   search.value='';active='';filter.value='all';order.value='new';
   totalsOpen=false;totalsSort='total';
  }
  for(const option of filter.options){
   if(['regular','drone'].includes(option.value))option.hidden=category!=='dig';
   if(option.value==='pending')option.hidden=!['dig','party'].includes(category);
  }
  art.replaceChildren(insignia(reviewing?'gift':category));
  for(const b of tabs.children)b.setAttribute('aria-pressed',String(!reviewing&&b.dataset.category===category));
  if(app.parentNode!==root)root.replaceChildren(app);
  switchView();return reviewing?loadReview():comparing?loadComparison(!!uid):load();
 }
 function close(){
  revision++;
  if(preview.open)preview.close();
  preview.replaceChildren();settings={};reviewing=false;comparing=false;days=0;historyReady=false;
  watching=false;observations=[];focusUID='';lists=[];screens=[];screen=false;selection=null;profiles={};
  comparison.replaceChildren();results.replaceChildren();bottom.replaceChildren();root.replaceChildren();
 }
 return {open,close};
}
