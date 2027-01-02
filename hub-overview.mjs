import {reviewQueue} from './hub-eligibility.mjs?v=1';
import {duration,nextChange} from './chat-deadline.mjs?v=1';
import {watchShields} from './hub-shields.mjs?v=1';
import {enterResult,enterOverview,enterCard,enterBars} from './hub-content-flow.mjs?v=2';
import {catalogue,widgetNames,starterLayout,layoutFor,overviewReader,recentScores,bansFor,activeChatReport} from './hub-overview-data.mjs?v=names-1';
import {day} from './battle-core.mjs';
import {serverDay} from './member-absences-core.mjs?v=server-utc2-1';
import {scoreWeekLabel} from './score-week-navigation.mjs?v=dashboard-1';
import {icon as discordIcon} from './discord-ui.mjs';

const art={absences:'notice-art/planning.webp',penalties:'notice-art/canyon.webp',conduct:'notice-art/declaration.webp',vs:'event-art/alliance-duel-vs.svg',trains:'notice-art/train.webp',week:'notice-art/train.webp',
 canyon:'event-art/canyon-storm-small.webp',desert:'event-art/desert-storm-small.webp',
 donations:'event-art/alliance-donations-small.webp',meteorite:'event-art/meteorite-small.webp',
 targets:'assets/sign-in/alliance-hub.webp',events:'notice-art/planning.webp',news:'notice-art/declaration.webp',bans:'notice-art/canyon.webp'};
const paths={
 chatBans:'M8 4h10a3 3 0 0 1 3 3v8m-3 2H9l-5 4V7M3 3l18 18',
 refresh:'M20 10a8.2 8.2 0 1 0-1 6M20 4v6h-6',
 edit:'M3 6h4m4 0h10M3 18h10m4 0h4M7 4h4v4H7zM13 16h4v4h-4z',
 right:'M4 12h16m-6-6 6 6-6 6',up:'M12 20V4m-6 6 6-6 6 6',down:'M12 4v16m-6-6 6 6 6-6',
 close:'M6 6l12 12M6 18 18 6',pin:'m8 3 11 0-2 3v5l3 4H6l3-4V6L7 3zM13 15v6',
 bans:'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0m3-6 12 12',
 targets:'M3 21h18M6 17v-5m6 5V4m6 13V8',
 donations:'M4 7a8 4 0 1 0 16 0 8 4 0 1 0-16 0v10a8 4 0 0 0 16 0V7M4 12a8 4 0 0 0 16 0',
 absences:'M2 12a10 10 0 0 1 20 0q-2-2-5 0-2-2-5 0-3-2-5 0-2-2-5 0M12 2V1M12 12v7a2 2 0 0 1-4 0',
 week:'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4',
 image:'M3 4h18v16H3zM3 17l5-5 3 3 4-5 6 7M8 8h.1',
 copy:'M8 8h12v13H8zM15 5V3H4v13h1'
};
function el(tag,cls,...children){
 const n=document.createElement(tag);
 if(cls)n.className=cls;
 for(const child of children)if(child!=null)n.append(child);
 return n;
}
function icon(key){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.classList.add('ov-icon');
 const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',paths[key]);svg.append(path);
 return svg;
}
const tr=text=>window.NovaHubI18n?.t(text)??text;
const language=()=>document.documentElement.lang||'en';
const raw=(text,cls='')=>{const n=el('bdi',cls,String(text??'—'));n.translate=false;return n;};
const span=(text,cls)=>el('span',cls,text);
const box=(cls,...children)=>el('div',cls,...children);
const small=text=>el('small','',text);
const label=text=>span(text,'ov-label');
const message=text=>el('p','ov-message',text);
const number=n=>n==null?'—':n.toLocaleString(language());
const compact=n=>n==null?'—':n.toLocaleString(language(),{notation:'compact',maximumFractionDigits:2});
const date=(d,weekday=false)=>new Date(d+'T12:00Z').toLocaleDateString(language(),{timeZone:'UTC',weekday:weekday?'short':undefined,day:'numeric',month:'short'});
const clock=instant=>new Date(instant).toLocaleTimeString(language(),{timeZone:'Etc/GMT+2',hourCycle:'h23',hour:'2-digit',minute:'2-digit'});
const weekday=d=>new Date(d+'T12:00Z').toLocaleDateString(language(),{weekday:'short',timeZone:'UTC'});
const modeName=mode=>({canyon:'CS',desert:'DS',both:'CS + DS'})[mode];
const planName=mode=>({win:'Win (push)',hold:'Save week',conserve:'Win (conserve)',unset:'Not set'})[mode];
function button(text,fn,cls='',symbol){
 const b=el('button',cls,symbol?icon(symbol):null,text?span(text):null);b.type='button';b.onclick=fn;return b;
}
function tool(key,title,fn){
 const b=button('',fn,'ov-tool',key);b.title=title;b.setAttribute('aria-label',title);return b;
}
function link(text,fn){
 const b=button(text,fn,'ov-link');b.append(icon('right'));return b;
}
const badge=(text,kind='')=>span(text,'ov-badge '+kind);
const row=(...values)=>box('ov-row',...values);
const metric=(title,value)=>box('ov-metric',raw(value),small(title));
function illustration(id){
 if(id==='chatBans')return icon('chatBans');
 if(id==='discord')return box('ov-discord-art',discordIcon('discord',44));
 const img=el('img','ov-art');img.alt='';img.src='./'+art[id];img.decoding='async';
 return img;
}

export function createOverview(root,context){
 const {access,uid,openDiscord,navigate}=context;
 let catalog=catalogue(access,context.canReview?.());
 const recent=recentScores();
 for(const name of ['nova-scores-changed','nova-roster-imported','nova-passport-saved','nova-vs-protection','nova-penalty-updated','pagehide'])
  window.addEventListener(name,recent.clear);
 const shieldFilters={search:''};
 const presented=new Set();
 const key='nova-hub-overview-v1:'+uid;
 const reportsByPlayer=new WeakMap();
 let chatTimer;
 function tickChat(){
  clearTimeout(chatTimer);
  const list=root.querySelector('.ov-chat-list');
  if(!list||!current||document.hidden||root.hidden)return;
  const {at,received}=reportsByPlayer.get(list);
  const now=at+Math.max(0,Date.now()-received),lang=language();
  let next=Infinity;
  for(const b of [...list.children]){
   const item=reportsByPlayer.get(b);
   if(!item)continue;
   if(!activeChatReport(item,now)){
    if(b===document.activeElement)root.querySelector('#ov-chatBans')?.focus({preventScroll:true});
    b.remove();continue;
   }
   const time=b.querySelector('time');
   const text=duration(item.end-now,lang);
   if(time.textContent!==text)time.textContent=text;
   time.dataset.state='active';
   next=Math.min(next,nextChange(item.end,now));
  }
  if(!list.children.length)list.append(message('No active chat restrictions reported'));
  const count=list.closest('article').querySelector('.ov-chat-count');
  const total=number(list.querySelectorAll('button').length);
  if(count.textContent!==total)count.textContent=total;
  if(Number.isFinite(next))chatTimer=setTimeout(tickChat,Math.max(15,next-now+5));
 }
 document.addEventListener('visibilitychange',tickChat);
 function chatRows({rows,at,received},caption,body){
  const exact=new Intl.DateTimeFormat(language(),{dateStyle:'medium',timeStyle:'long',timeZone:'Etc/GMT+2'});
  caption.append(raw(rows.length,'ov-badge ov-chat-count'),span('Active chat restrictions'),raw('·'),span('Last updated'),raw(clock(at)+' UTC−2'));
  const list=box('ov-chat-list');
  reportsByPlayer.set(list,{at,received});
  for(const item of rows){
   const {key,name,server,alliance,end,observed}=item;
   const b=button('',()=>context.openRecord({key,name}),'ov-chat-player');
   const info=box('ov-inline',raw('#'+server),alliance?raw('['+alliance+']'):null);
   const time=el('time');time.translate=false;
   time.dateTime=new Date(end).toISOString();
   const lines=[[tr('Reported end'),end],[tr('Recorded'),observed]];
   b.title=lines.map(([label,value])=>label+' · '+exact.format(value)).join('\n');
   b.setAttribute('aria-description',b.title);
   b.append(box('ov-chat-identity',raw(name),info),time,icon('right'));
   reportsByPlayer.set(b,item);list.append(b);
  }
  body.append(list);
 }
 let current,layout,dialog,refreshTimer,warning,updateChoices,stopShields;
 window.addEventListener('nova-navigation-updated',()=>{
  const next=catalogue(access,context.canReview?.());
  if(next.available.length===catalog.available.length)return;
  catalog=next;
  if(current&&!catalog.available.includes('penalties'))updateReviews();
  const oldLayout=JSON.stringify(layout),known=new Set(layout.map(item=>item.id));
  try{if(!warning)layout=layoutFor(localStorage.getItem(key),catalog);}catch{}
  updateChoices?.(layout.filter(item=>!known.has(item.id)));
  if(current&&oldLayout!==JSON.stringify(layout))renderGrid();
 });
 try{layout=layoutFor(localStorage.getItem(key),catalog);}catch{layout=layoutFor(null,catalog);}
 function save(next){
  layout=next;
  try{localStorage.setItem(key,JSON.stringify({version:5,widgets:next}));warning=false;}catch{warning=true;}
  render();
 }
 function dismiss(){updateChoices=null;dialog?.close();dialog?.remove();dialog=null;}
 function go(view,tab,options={}){dismiss();navigate(view,{tab,...options});}
 function modal(title,kind=''){
  dismiss();
  const d=dialog=el('dialog','ov-modal '+kind);
  const body=box('ov-scroll'),foot=box('ov-foot');
  const heading=el('h2','',title);heading.id='ov-dialog-title';d.setAttribute('aria-labelledby',heading.id);
  d.append(box('ov-head',heading,tool('close','Close',dismiss)),body,foot);
  d.onclose=()=>{d.remove();if(dialog===d){dialog=null;updateChoices=null;}};
  root.append(d);d.showModal();
  return {d,body,foot};
 }
 function customize(){
  const {body,foot}=modal('Customize overview','ov-custom');
  let draft=layout.map(item=>({...item}));
  const stack=box('ov-stack'),apply=button('Save changes',()=>{dismiss();save(draft);},'primary');
  body.append(message('Pin, resize and reorder widgets for this browser.'));
  if(catalog.nvsp){
   const choices=box('ov-period');
   for(const [id,name] of [['lead','Leadership'],['trains','Trains'],['storms','Canyon/Desert Storm']]){
    choices.append(button(name,()=>{draft=starterLayout(id,catalog);paint();}));
   }
   body.append(el('h3','','Starter layouts'),choices);
  }
  body.append(stack);
  foot.append(button('Reset to default',()=>{draft=layoutFor(null,catalog);paint();},'ov-reset'),button('Cancel',dismiss),apply);
  function paint(focus,control){
   stack.replaceChildren(el('h3','','Pinned'));
   apply.disabled=!draft.length;
   const move=(i,offset)=>{
    const [item]=draft.splice(i,1);draft.splice(i+offset,0,item);paint(item.id,offset<0?'up':'down');
   };
   for(const [i,item] of draft.entries()){
    const {id,size}=item;
    const up=tool('up','Move up',()=>move(i,-1)),down=tool('down','Move down',()=>move(i,1));
    up.disabled=!i;down.disabled=i===draft.length-1;
    const pin=tool('pin','Unpin',()=>{draft.splice(i,1);paint(id,'pin');});
    pin.setAttribute('aria-pressed','true');
    const sizes=box('ov-sizes');
    for(const [index,title] of ['Compact','Wide','Full width'].entries()){
     const b=button(title,()=>{item.size=index+1;paint(id,'size'+index);});
     b.setAttribute('aria-pressed',String(size===index+1));b.dataset.control='size'+index;sizes.append(b);
    }
    const group=box('ov-choice',pin,el('strong','',widgetNames[id]),sizes,up,down);
    group.dataset.id=id;up.dataset.control='up';down.dataset.control='down';pin.dataset.control='pin';
    group.setAttribute('role','group');group.setAttribute('aria-label',widgetNames[id]);
    stack.append(group);
   }
   const available=catalog.available.filter(id=>!draft.some(item=>item.id===id));
   if(available.length)stack.append(el('h3','','Available widgets'));
   for(const id of available){
    const b=button(widgetNames[id],()=>{draft.push({id,size:1});paint(id,'pin');},'ov-add','pin');
    b.dataset.id=id;b.dataset.control='pin';b.append(label('Pin'));stack.append(b);
   }
   if(!draft.length)stack.prepend(message('Pin at least one widget.'));
   const target=[...stack.querySelectorAll('[data-id]')].find(n=>n.dataset.id===focus);
   if(target)(target.matches('button')?target:target.querySelector('[data-control="'+control+'"]:enabled')||target.querySelector('button')).focus();
  }
  updateChoices=added=>{
   draft=draft.filter(item=>catalog.available.includes(item.id));
   for(const item of added)if(!draft.some(x=>x.id===item.id))draft.push({...item});
   paint();
  };
  paint();
 }

 function authorized(){
  if(context.currentSession?.()!==false)return true;
  recent.clear();context.onExpired?.();
  return false;
 }
 function open(force=false){
  if(!authorized())return;
  // Only carry already-visible results across a refresh in the same session
  // and server day. No stored copies, off-screen access or stale shield timers.
  const previous=new Map();
  if(force&&current?.today===serverDay(Date.now())){
   for(const card of root.querySelectorAll('article[data-loaded]')){
    if(Date.now()-Number(card.dataset.loaded)<600000)previous.set(card.dataset.widget,card);
   }
  }
  const restoreFocus=root.querySelector('.ov-actions button')===document.activeElement;
  current?.close();current=overviewReader({...context,force,recent});
  render(previous);
  if(!force)enterOverview(root);
  if(restoreFocus)root.querySelector('.ov-actions button')?.focus({preventScroll:true});
  clearInterval(refreshTimer);
  refreshTimer=setInterval(checkClock,30000);
 }
 function close(){
  clearTimeout(chatTimer);stopShields?.();dismiss();clearInterval(refreshTimer);current?.close();current=null;root.replaceChildren();
 }
 function checkClock(){
  if(!current||!authorized()||dialog||document.hidden||root.hidden||root.contains(document.activeElement)&&document.activeElement.matches(':focus-visible'))return;
  const now=Date.now(),start=current.now;
  const next=Number(root.querySelector('.ov-next')?.dataset.departure);
  if(serverDay(now)!==current.today||(start<next&&next<=now)||now-start>=300000)open(true);
 }
 document.addEventListener('visibilitychange',checkClock);
 window.addEventListener('nova-language-change',()=>{if(current&&!dialog)render();});
 window.addEventListener('nova-discord-linked',()=>{if(current&&!dialog)open(true);});

 let reviewToken=0;
 function updateReviews(){
  const trigger=root.querySelector('.eq-trigger'),reader=current;
  if(!trigger||!reader||!authorized())return;
  const token=++reviewToken;
  const active=()=>current===reader&&trigger.isConnected&&authorized();
  const deny=()=>{
   if(!active())return;
   trigger.hidden=true;trigger.replaceChildren();trigger.onclick=null;
   if(dialog?.classList.contains('eq-reviews'))dismiss();
  };
  const paint=(total,names=[])=>{
   if(!active())return;
   trigger.classList.toggle('has-reviews',total>0);
   trigger.replaceChildren(span('Penalty reviews'),badge(raw(total??'—'),total?'warn':''),
    raw(names.filter(Boolean).slice(0,2).join(' · '),'eq-names'),icon('right'));
  };
  trigger.hidden=false;
  paint('…');
  trigger.onclick=()=>{
   if(!active())return;
   const view=modal('Penalty reviews','eq-reviews');
   reviewQueue({...view,deny,current:()=>active()&&dialog===view.d,
    read:()=>reader.reviews(),
    resolve:async change=>{
     const result=await context.call({action:'save-review',operation:'eligibility-resolve',...change});
     if(result?.allowed===true)window.dispatchEvent(new CustomEvent('nova-eligibility-updated',{detail:{source:'overview'}}));
     return result;
    },
    openPlayer:player=>{dismiss();context.openRecord(player,true);},
    count:(total,names)=>{++reviewToken;paint(total,names);}
   });
  };
  reader.reviews(true).then(data=>{
   if(token!==reviewToken||!active())return;
   if(data?.allowed!==true)return deny();
   paint(Number.isInteger(data.count)?data.count:null,data.names||[]);
  }).catch(error=>{
   if(token!==reviewToken||!active())return;
   if(error.status===403||error.status===401)deny();else paint(null);
  });
 }
 window.addEventListener('nova-eligibility-updated',event=>{if(current&&(event.detail?.source!=='overview'||!dialog))updateReviews();});
 function render(previous){
  const reader=current;
  const grid=box('ov-grid');
  const header=box('ov-top',
   box('ov-title',box('ov-date',raw(catalog.nvsp?'NvSP':'1616'),raw(scoreWeekLabel(reader.week,language()))),
    el('h1','','Alliance overview')),
   box('ov-actions',button('Refresh',()=>open(true),'','refresh'),button('Customize',customize,'primary','edit')));
  const reports=box('ov-reports',label('Quick reports'));
  for(const id of ['targets','donations','bans','week','absences']){
   if(catalog.available.includes(id))reports.append(button(widgetNames[id],()=>report(id),'',id));
  }
  if(!catalog.nvsp)reports.append(button('Event schedule',()=>go('events','schedule'),'','week'),button('All Players',()=>go('records'),'','targets'));
  if(catalog.nvsp&&['r4','master','alliance_admin'].includes(access.role))reports.append(button('',null,'eq-trigger'));
  reports.append(box('ov-time',span('Server time'),raw('UTC−2')));
  root.replaceChildren(header,reports);
  if(warning)root.append(message('Changes only last until you reload.'));
  root.append(grid);
  renderGrid(previous);
  updateReviews();
 }
 function renderGrid(previous){
  const reader=current,grid=root.querySelector('.ov-grid');
  clearTimeout(chatTimer);stopShields?.();stopShields=null;
  grid.replaceChildren();
  const primary=[];
  const deferred=[];
  for(const {id,size} of layout){
   if(id==='shields'){
    const watch=el('section','ov-card sh-watch');
    watch.dataset.widget=id;watch.dataset.size=size;
    watch.setAttribute('aria-label',widgetNames[id]);
    grid.append(watch);
    const shieldRead=async body=>{
     try{return await context.call(body);}
     catch(error){
      if(error.status===401&&reader===current&&watch.isConnected)context.onExpired?.();
      throw error;
     }
    };
    stopShields=watchShields(watch,shieldRead,{openRecord:context.openRecord,filters:shieldFilters});
    continue;
   }
   const prior=previous?.get(id);
   const content=prior?.querySelector('.ov-body')||box('ov-body');
   const foot=box('ov-links');
   const title=el('h2','',widgetNames[id]);title.id='ov-'+id;title.tabIndex=-1;
   const caption=prior?.querySelector('.ov-caption')||box('ov-caption');
   const status=box('ov-status');status.setAttribute('role','status');
   const activity=id==='moves'||id==='names';
   const card=el('article','ov-card',box('ov-card-head',box('',title,caption),activity?null:illustration(id)),status,content,foot);
   card.dataset.widget=id;card.dataset.size=size;card.setAttribute('aria-labelledby',title.id);
   if(prior)card.dataset.loaded=prior.dataset.loaded;
   grid.append(card);
   if(id==='chatBans'&&prior)tickChat();
   async function fill(){
    if(!card.isConnected||card.hasAttribute('aria-busy')||reader!==current||!authorized())return;
    const focused=status.contains(document.activeElement);
    if(focused)title.focus({preventScroll:true});
    const last=card.dataset.loaded;
    const stamp=()=>box('ov-inline',small('Last updated'),raw(clock(Number(last))+' UTC−2'));
    status.replaceChildren(span('Loading…'));
    if(last)status.append(stamp());
    // Leave successful figures visible. Never invoke stale row callbacks.
    content.inert=!!last;
    card.setAttribute('aria-busy','true');
    try{
     const data=await reader.get(id);
     if(reader!==current||!card.isConnected||!authorized())return;
     const fresh=box('ov-body'),tags=box('ov-caption');
     draw(id,data,tags,fresh,foot,size);
     caption.replaceChildren(...tags.childNodes);
     content.replaceWith(fresh);
     if(id==='chatBans')tickChat();
     card.dataset.loaded=String(Date.now());
     status.replaceChildren();
     if(!presented.has(id)){
      presented.add(id);
      enterCard(caption,fresh,foot);
      if(id==='vs')enterBars(fresh.querySelector('.ov-bars'));
     }
    }catch(error){
     if(reader===current&&card.isConnected&&authorized()){
      foot.replaceChildren();
      status.replaceChildren(span('Could not load the report.'));
      if(last&&error.transient&&Date.now()-Number(last)<600000&&reader.today===serverDay(Date.now())){
       status.replaceChildren(span('Refresh failed.'),stamp());
      }else{
       delete card.dataset.loaded;
       caption.replaceChildren();content.replaceChildren();delete content.dataset.requests;
      }
      if(['moves','names','chatBans'].includes(id)&&[401,403].includes(error.status)){
       status.replaceChildren(span('Access denied'));return;
      }
      const retry=button('Try Again',fill,'ov-link','refresh');
      status.append(retry);
      if(focused&&document.activeElement===title)retry.focus({preventScroll:true});
     }
    }finally{card.removeAttribute('aria-busy');}
   }
   if(id==='chatBans'&&document.hidden){
    status.append(span('Loading…'));
    document.addEventListener('visibilitychange',fill,{once:true,signal:reader.signal});
   }else if(!activity)primary.push(fill());
   else{
    card.setAttribute('aria-busy','true');
    status.append(span('Loading…'));
    const start=()=>{
     if(reader!==current||!card.isConnected)return;
     if(document.hidden){
      document.addEventListener('visibilitychange',start,{once:true,signal:reader.signal});
      return;
     }
     card.removeAttribute('aria-busy');
     void fill();
    };
    deferred.push(start);
   }
  }
  // Give operational reports the first slots, including on a saved layout
  // that puts server activity first. Activity-only layouts load immediately.
  if(deferred.length)(primary.length?Promise.race(primary):Promise.resolve()).then(()=>deferred.forEach(start=>start()));
 }
 function draw(id,data,caption,body,foot,size){
  const {today,week}=current;
  const limit=size===1?3:6;
  const more=(title='View report')=>link(title,()=>report(id));
  switch(id){
   case 'vs':{
    const {own,other,opponent,results,wins,losses,mode}=data;
    caption.append(badge(planName(mode)),raw(opponent?'vs. '+opponent.tag+' · #'+opponent.server:'NvSP'));
    const result=box('ov-total',raw(compact(own.total)),small('NvSP'));
    if(other)result.append(raw('/','ov-slash'),raw(compact(other.total)),small(raw(opponent.tag)));
    result.title=[number(own.total),other&&number(other.total)].filter(Boolean).join(' / ');
    body.append(result);
    const bars=box('ov-bars');
    const max=Math.max(1,...own.days.map(d=>d.total),...(other?.days||[]).map(d=>d.total));
    for(const [i,d] of own.days.entries()){
     const rival=other?.days[i],state=results[i];
     const group=box('ov-day'),chart=box('ov-bar');
     for(const item of [d,rival].filter(Boolean)){
      const bar=el('i',item.total==null?'ov-none':'');bar.style.height=item.total==null?'0':Math.max(2,100*item.total/max)+'%';chart.append(bar);
     }
     const description=[date(d.date),number(d.total),rival&&number(rival.total),state&&tr(state.label)].filter(Boolean).join(' · ');
     group.setAttribute('role','img');group.setAttribute('aria-label',description);group.title=description;
     group.append(chart,small(raw(weekday(d.date))));bars.append(group);
    }
    body.append(bars);
    if(other)body.append(box('ov-inline',badge(raw(wins+'–'+losses),'good'),small('Wins / losses'),raw(own.recordedDays+'/6'),small('Days recorded')));
    else body.append(small('Opponent not set'));
    foot.append(link('Alliance Duel / VS',()=>go('vs')),link('VS by player',()=>report('targets')));break;
   }
   case 'targets':case 'donations':{
    const {rows}=data;
    const low=rows.filter(r=>r.status==='below'),met=rows.filter(r=>['above','met'].includes(r.status));
    caption.append(span(id==='targets'?'Daily limits':'35,000 per week'));
    body.append(box('ov-stats',metric('Target met',met.length),metric('Below target',low.length),metric('Not recorded',rows.filter(r=>r.status==='missing').length)));
    for(const item of low.sort((a,b)=>a.total-b.total).slice(0,limit))body.append(row(raw(item.name),raw(number(item.total))));
    foot.append(more(),link(id==='targets'?'Alliance Duel / VS':'Alliance Donations',()=>go(id==='targets'?'vs':'donations')));break;
   }
   case 'trains':case 'week':{
    const weekly=id==='week';
    caption.append(span(weekly?'Published schedule':'Server time'),raw(weekly?date(current.trainMonday):'UTC−2'));
    if(!data.trips.length)body.append(message(data.draft?'Draft saved · not published':'No published departures'));
    if(weekly)drawWeek(body,data.trips);
    else for(const [i,t] of data.trips.entries()){
     const line=row(box('ov-when',raw(weekday(t.date)),raw(t.time)),
      box('ov-name',t.name?raw(t.name):span('To be announced'),small(t.label)));
     if(!i){line.classList.add('ov-next');line.dataset.departure=t.at;}
     body.append(line);
    }
    foot.append(weekly?link('Schedule',()=>go('trains','Schedule')):link('Weekly trains',()=>report('week')),link('Stats',()=>go('trains','Stats')));break;
   }
   case 'canyon':case 'desert':{
    const {storm,conflicts}=data;
    if(!storm){
     body.append(message(conflicts?'Check conflicting events':'No upcoming time set'));
     foot.append(link('Draft Board',()=>go('pvp','board')));break;
    }
    caption.append(raw(date(storm.date,true)),raw(storm.next.time));
    const starters=storm.lineups.reduce((total,slot)=>total+slot.start.length,0);
    body.append(box('ov-stats',metric('Registered',storm.registered),metric('Starters',starters),metric('Substitutes',storm.placed-starters)));
    for(const slot of storm.lineups)body.append(row(box('ov-inline',span('Team'),raw(slot.team),raw(slot.time)),raw(slot.start.length+' + '+slot.sub.length)));
    const reminder=storm.blocked.length?'Review lineup':!storm.placed?'Set the lineup':storm.published===true?'Published to Passport':storm.published===false?'Publish lineup':'Review lineup';
    body.append(box('ov-inline',badge(reminder,storm.published&&!storm.blocked.length?'good':'warn')));
    if(storm.blocked.length)body.append(box('ov-inline',badge('On ban','bad'),raw(storm.blocked.map(b=>b.name).join(' · '))));
    foot.append(more('Lineups'));
    if(canPost())foot.append(button('Post with image',()=>compose(storm),'ov-link','image'));
    else foot.append(link('Draft Board',()=>board(storm)));
    break;
   }
   case 'bans':{
    caption.append(raw(date(today,true)));
    if(data.schedule.conflicts)body.append(message('Check conflicting events'));
    const names=new Set(data.rows.map(r=>r.id));
    body.append(box('ov-total',raw(names.size),small('On ban')));
    for(const item of data.rows.slice(0,limit))body.append(row(raw(item.name),badge(raw(modeName(item.mode)),'warn')));
    foot.append(more(),link('Draft Board',()=>go('pvp','board')));break;
   }
   case 'discord':{
    caption.append(badge(raw(data.pending),'warn'),span('Pending'),raw('· '+(data.rows.length-data.pending)),span('Unmatched'));
    const shown=data.rows.slice(0,limit);
    body.dataset.requests=shown.filter(a=>a.pending).map(a=>a.id+':'+a.revision).join(' ');
    for(const a of shown)body.append(discordLine(a));
    if(!shown.length)body.append(message('All caught up'));
    foot.append(more('Review queue'),link('Discord members',()=>go('admin','discord')));break;
   }
   case 'chatBans':chatRows(data,caption,body);foot.append(link('Chat Ban Intelligence',()=>go('chat-intelligence')));break;
   case 'names':
   case 'moves':{
    caption.append(span('Server 1616'),raw('·'),span('Last 14 days'));
    for(const item of data.rows.slice(0,3))body.append(moveLine(item,id==='names'));
    if(!data.rows.length)body.append(message('No confirmed activity yet'));
    foot.append(id==='names'?link('View report',()=>go('name-history')):more());
    break;
   }
   case 'meteorite':{
    if(data.date)caption.append(raw(date(data.date,true)));
    if(!data.rows.length)body.append(message('No confirmed activity yet'));
    else for(const round of [1,2]){
     const standings=data.rows.filter(r=>r.board==='alliance'&&r.round===round).sort((a,b)=>a.rank-b.rank);
     const home=standings.find(r=>r.tag==='NvSP');
     const group=box('ov-round',row(small(round===1?'Round 1':'Round 2'),raw('NvSP')));
     if(home)group.append(row(raw('#'+home.rank,'ov-rank'),raw(number(Number(home.score)))));
     else group.append(small(standings.length?'Rank unavailable':'Awaiting Result'));
     body.append(group);
    }
    foot.append(link('Alliance standings',()=>go('meteorite','alliance')),link('Individual standings',()=>go('meteorite','player')));break;
   }
   case 'absences':case 'penalties':case 'conduct':{
    caption.append(badge(raw(data.length)),span(historyCaption(id)));
    if(!data.length)body.append(message('No results'));
    for(const item of data.slice(0,limit))body.append(recordLine(item,id));
    foot.append(more(),id==='penalties'?link('Penalties',()=>go('penalties')):link('NvSP Roster',()=>go('roster')));
    break;
   }
   case 'events':case 'news':{
    const news=id==='news';
    if(!data.length)body.append(message(news?'No leadership announcements yet':'No upcoming events'));
    for(const item of data.slice(0,limit)){
     const when=new Date(news?item.createdAt:item.startsAt);
     const line=row(box('ov-name',raw(item.title),small(raw(news?item.author:date(serverDay(when),true)))),news?(item.pinned?badge('Pinned'):null):raw(clock(when)));
     body.append(line);
    }
    foot.append(news?link('R4 announcements',()=>go('home')):link('Event schedule',()=>go('events','schedule')));break;
   }
  }
 }
 function moveStamp(at){
  return raw(date(serverDay(at))+' · '+clock(at));
 }
 function moveLine(item,rename=false){
  const name=rename?item.after:item.name;
  const b=button('',()=>{
   if(!authorized())return;
   dismiss();
   context.openRecord({key:item.key,name},false);
  },'ov-person ov-move');
  const route=box('ov-inline ov-route',raw(item.before),raw('→'),item.after===null?span('Departed'):raw(item.after));
  route.dir='ltr';
  if(rename){
   route.className='ov-rename';
   const info=small(moveStamp(item.at));
   if(item.tag)info.prepend(raw('['+item.tag+']'),' · ');
   b.append(box('ov-name',route,info));
  }else b.append(box('ov-name',raw(name),small(moveStamp(item.at))),route);
  b.title=(rename?item.before+' → '+name:name)+' · '+tr('Observed')+' '+date(serverDay(item.at))+' '+clock(item.at)+' UTC−2';
  return b;
 }
 function movesReport(body,foot,data){
  const route=id=>()=>{
   if(!authorized())return;
   dismiss();
   location.hash='movement-report'+(id?'/'+id:'');
  };
  body.append(message('Up to 10 confirmed changes in the last 14 days. Times are observation times.'),
   box('ov-inline ov-move-info',badge('Server 1616'),box('ov-inline',span('Server time'),raw('UTC−2')),box('ov-inline',small('Last updated'),moveStamp(data.asOf))));
  const edit=(access.role==='master'||(['r4','alliance_admin'].includes(access.role)&&access.alliances?.includes('NvSP')));
  for(const item of data.rows){
   const line=box('ov-move-detail',moveLine(item));
   if(edit)line.append(button('Edit reason',route(item.moveId),'ov-link'));
   body.append(line);
  }
  if(!data.rows.length)body.append(message('No confirmed activity yet'));
  if(edit)foot.append(link('Movement report',route()));
 }
 function historyCaption(id){
  return {absences:'Next 14 days',penalties:'Last 28 days',conduct:'Open or added in the last 28 days'}[id];
 }
 function recordLine(item,id){
  const b=button('',()=>{dismiss();context.openRecord(item,id==='penalties');},'ov-person');
  let state,detail;
  if(id==='absences'){
   state=item.start<=current.today?'Away Now':'Upcoming';
   detail=raw(date(item.start)+' – '+date(item.end));
  }else if(id==='penalties'){
   state=item.automatic?'Automatic':'Applied by leadership';
   detail=span(item.reason||'Penalty');detail.append(raw(' · '+date(item.date)));
  }else{
   state=item.status==='Resolved'?'Closed':item.status==='Open'?'Follow-up':item.status;
   detail=raw(date(item.date));
   if(item.status!=='Resolved'&&item.due){
    detail=span(item.due<current.today?'Overdue':'Follow-up');detail.append(raw(' · '+date(item.due)));
   }
  }
  b.append(box('ov-name',raw(item.name),small(detail)),badge(state),icon('right'));return b;
 }
 function canPost(){return access.announcements===true||access.role==='master';}
 function board(storm){go('pvp',undefined,{pvpTarget:{event:storm.id}});}
 function compose(storm){
  const title=tr(widgetNames[storm.mode])+' · '+date(storm.date,true);
  const body=[tr('Server time')+' UTC−2',...storm.lineups.map(s=>tr('Team')+' '+s.team+' · '+s.time)].join('\n');
  go('announcements',undefined,{notice:{title,body,category:'events'}});
 }
 function discordLine(a){
  const b=button('',()=>{dismiss();openDiscord(a.id);},'ov-person');
  b.append(raw(a.name.slice(0,1).toUpperCase(),'ov-avatar'),box('ov-name',raw(a.name),small(raw([a.ign||'@'+a.username,a.alliance].filter(Boolean).join(' · ')))),
   box('ov-end',small(a.pending?'Pending':'Unmatched'),Number.isFinite(Date.parse(a.joined))?raw(date(serverDay(a.joined))):null),icon('right'));
  return b;
 }
 function drawWeek(body,trips){
  if(!trips.length)return;
  const varied=trips.some((t,i)=>t.time!==trips[i%2].time);
  const table=box('ov-week',small('Server time'),raw(varied?'1':trips[0].time),raw(varied?'2':trips[1].time));
  for(const [i,t] of trips.entries()){
   if(i%2===0)table.append(raw(weekday(t.date),t.date===current.trainDay?'ov-today':''));
   const name=raw(t.name||'—');
   if(varied)name.prepend(t.time,document.createElement('br'));
   table.append(name);
  }
  body.append(table);
 }

 async function report(id){
  const {d,body,foot}=modal(widgetNames[id]);
  const reader=current;
  let start=id==='week'?reader.trainMonday:reader.week,version=0;
  const retry=()=>load();
  async function load(){
   const request=++version;
   body.replaceChildren(message('Loading…'));foot.replaceChildren();
   try{
    const data=await reader.get(id,start);
    if(!d.open||reader!==current||request!==version)return;
    body.replaceChildren();
    if(id==='targets'||id==='donations'){
     const isVs=id==='targets';
     const previous=button('Previous week',()=>{start=day(reader.week,-7);load();});
     const now=button('This week',()=>{start=reader.week;load();});
     previous.setAttribute('aria-pressed',String(start!==reader.week));
     now.setAttribute('aria-pressed',String(start===reader.week));
     body.append(box('ov-period',previous,now,raw(scoreWeekLabel(start,language()))));
     scoreReport(body,foot,data,isVs);
    }else if(['absences','conduct','penalties'].includes(id)){
     body.append(message(historyCaption(id)));
     const filters=[['All',()=>true]];
     if(id==='absences')filters.push(['Away Now',r=>r.start<=reader.today],['Upcoming',r=>r.start>reader.today]);
     if(id==='conduct')filters.push(['Follow-up',r=>r.status!=='Resolved'],['Overdue',r=>r.status!=='Resolved'&&r.due&&r.due<reader.today],['Closed',r=>r.status==='Resolved']);
     if(id==='penalties')filters.push(['Applied by leadership',r=>!r.automatic],['Automatic',r=>r.automatic]);
     searchable(body,foot,filters,data,r=>recordLine(r,id),false);
     if(id==='penalties')foot.append(link('Penalties',()=>go('penalties')));
    }else if(id==='moves')movesReport(body,foot,data);
    else if(id==='bans')banReport(body,foot,data);
    else if(id==='discord'){
     body.append(message('Pending requests and unmatched arrivals in the last 7 days.'));
     if(!data.rows.length)body.append(message('All caught up'));
     for(const item of data.rows)body.append(discordLine(item));
     foot.append(link('Discord members',()=>go('admin','discord')));
    }else if(id==='week'){
     body.append(raw(scoreWeekLabel(start,language())));
     drawWeek(body,data.trips);
     if(!data.trips.length)body.append(message(data.draft?'Draft saved · not published':'No published departures'));
     foot.append(link('Schedule',()=>go('trains','Schedule')),link('Stats',()=>go('trains','Stats')));
    }else{
     const {storm}=data;
     body.append(box('ov-inline',raw(date(storm.date,true)),span('Server time'),raw('UTC−2')));
     const section=(title,names)=>{
      const block=box('ov-lineup',el('h4','',span(title),raw(names.length)));
      block.append(names.length?raw(names.join(' · ')):raw('—'));body.append(block);
     };
     for(const slot of storm.lineups){
      body.append(el('h3','',span('Team'),raw(slot.team+' · '+slot.time)));
      section('Starters',slot.start);section('Substitutes',slot.sub);
     }
     if(storm.blocked.length)section('On ban',storm.blocked.map(b=>b.name));
     section('Registered without a seat',storm.unassigned);
     if(canPost())body.append(message('Export the lineup image from the Draft Board and attach it to the announcement.'));
     foot.append(button('Draft Board',()=>board(storm),'primary'));
     if(canPost())foot.append(button('Post with image',()=>compose(storm),'','image'));
    }
    if(request===1)enterResult(body);
   }catch{
    if(d.open&&request===version)body.replaceChildren(message('Could not load the report.'),button('Try Again',retry));
   }
  }
  await load();
 }
 function searchable(body,foot,filters,items,draw,allowCopy=true){
  const input=el('input');input.type='search';input.placeholder='Search players';input.setAttribute('aria-label','Search players');
  const options=box('ov-filters'),list=box('ov-list'),status=small('');
  status.setAttribute('role','status');
  const copy=button('Copy list',async()=>{
   const text=[dialog.querySelector('h2').innerText,...Array.from(body.querySelectorAll('.ov-period bdi,.ov-filters [aria-pressed=true]'),n=>n.innerText),list.innerText].join('\n');
   try{await navigator.clipboard.writeText(text);status.textContent='Copied';}catch{status.textContent='Copy failed';}
  },'','copy');
  body.append(options,input,list);if(allowCopy)foot.append(status,copy);
  let selected=0;
  const groups=filters.map(([name,test],i)=>{
   const rows=items.filter(test);
   const choice=button(name,()=>{selected=i;paint();});
   choice.append(raw(rows.length));options.append(choice);return rows;
  });
  function paint(){
   [...options.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===selected)));
   const term=input.value.trim().toLocaleLowerCase();
   const rows=groups[selected].filter(r=>r.name.toLocaleLowerCase().includes(term));
   list.replaceChildren(...rows.map(draw));status.textContent='';copy.disabled=!rows.length;
   if(!rows.length)list.append(message('No results'));
  }
  input.oninput=paint;paint();return {list,paint};
 }
 function scoreReport(body,foot,{rows,mode},vs){
  const labels={below:'Below target',met:'At target',above:'Above target',missing:'Incomplete',excused:'Excused'};
  const filters=[['All',()=>true],...Object.entries(labels).map(([status,name])=>[name,r=>r.status===status])];
  if(vs){
   body.append(message('Daily limits apply to the selected week.'));
   filters.push(['Low days',r=>r.below.length],['Above maximum',r=>r.over.length]);
   if(['hold','conserve'].includes(mode)){
    filters.push(['Rotation delay',r=>r.flagged]);
    body.append(message('One isolated VS or donation violation brings a warning. Repeated violations move you to the back of the queue once that week and suspend all Awards Trains for 7, 14 or 21 days from Monday.'));
   }
  }else body.append(message('35,000 per week'));
  const list=[...rows].sort((a,b)=>(b.total??-1)-(a.total??-1)||a.name.localeCompare(b.name));
  searchable(body,foot,filters,list,item=>{
   const color={below:'bad',met:'good',above:'good'}[item.status];
   const main=box('ov-score',row(raw(item.name),badge(labels[item.status],color)),
    row(raw(number(item.total)),small(item.status==='excused'?'Excused':raw('/ '+number(item.target)))));
   if(vs){
    const days=(title,dates)=>{
     if(dates.length)main.append(box('ov-inline',small(title),raw(dates.map(d=>weekday(d)+(item.values[d]!=null?' '+number(Number(item.values[d])):'')).join(' · '))));
    };
    days('Low days',item.below);days('Not recorded',item.missing);days('Above maximum',item.over);days('Protected',item.protectedDays);
    if(item.flagged)main.append(badge('Rotation delay','warn'));
   }
   return main;
  });
  foot.append(link(vs?'Alliance Duel / VS':'Alliance Donations',()=>go(vs?'vs':'donations')));
 }
 function banReport(body,foot,{schedule,rows}){
  const {week,today}=current;
  const end=day(week,6);
  const dates=box('ov-period'),details=box('');
  body.append(message('Check eligibility today or on a scheduled Storm date.'),dates,details);
  if(schedule.conflicts)body.append(message('Check conflicting events'));
  const events=schedule.events.filter(e=>e.date>=week&&e.date<=end);
  const options=[null,...events];
  for(const event of options){
   const b=button(event?modeName(event.mode):'Today',()=>show(event));
   b.append(raw(date(event?.date||today)));dates.append(b);
  }
  function show(event){
   [...dates.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(options[i]===event)));
   const items=event?bansFor(schedule,event.date).filter(item=>item.mode==='both'||item.mode===event.mode):rows;
   details.replaceChildren();foot.replaceChildren();
   const filters=[['All',()=>true]];
   if(!event)for(const mode of ['canyon','desert'])filters.push([widgetNames[mode],r=>r.mode===mode||r.mode==='both']);
   if(items.length)searchable(details,foot,filters,items,r=>{
    const term=r.until?box('ov-inline',small('Eligible again'),raw(date(r.until))):box('ov-inline',small('Events remaining'),raw(r.left));
    return box('ov-score',row(raw(r.name),badge(raw(modeName(r.mode)),'warn')),
     box('ov-inline',small(r.reason),raw(modeName(r.cause)+' · '+date(r.date))),term);
   });
   else details.append(message('No active bans'));
   foot.append(link('Draft Board',()=>event?board(event):go('pvp','board')));
  }
  show(null);
 }
 return {open,close};
}
