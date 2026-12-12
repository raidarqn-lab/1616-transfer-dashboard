const modes={desert:'Desert Storm',canyon:'Canyon Storm'};
const locations={info:'Info Center',arsenal:'Arsenal',fh:'Field Hospital',oil:'Oil Refinery',
 silo:'Nuclear Silo',merc:'Mercenary Factory',science:'Science Hub',dc:'Data Center',
 sf:'Serum Factory',ds:'Defense System',tower:'Power Tower',viro:'Viro Lab',sw:'Sample Warehouse'};
const statuses={attended:'Attended',noShow:'No-show',withdrew:'Withdrew'};
const outcomes={win:'Win',loss:'Loss',tie:'Draw',draw:'Draw'};
const roles={def:'Defense',sup:'Support',jump:'Jump'};
const locale=()=>document.documentElement.lang||'en';
const number=n=>Number.isFinite(n)?n.toLocaleString(locale()):'—';

export function summary(events){
 const finished=events.filter(e=>e.status==='done'&&!e.conflict);
 const scores=finished.map(e=>e.score).filter(Number.isFinite);
 return {
  attended:finished.filter(e=>e.presence==='attended').length,
  absent:finished.filter(e=>e.presence==='noShow').length,
  scored:scores.length,
  average:scores.length?Math.round(scores.reduce((a,b)=>a+b,0)/scores.length):null,
  best:scores.length?Math.max(...scores):null
 };
}

export function profileReader(call,playerKey){
 let request,expires=0;
 return (refresh=false)=>{
  if(refresh||!request||Date.now()>=expires){
   expires=Date.now()+20000;
   request=call({action:'hub-content-list',kind:'nvsp-player',playerKey}).then(data=>{
    if(!Array.isArray(data?.events)||!Object.hasOwn(data,'uid'))throw Error('Invalid profile');
    return data;
   });
   const current=request;
   current.catch(()=>{if(current===request)request=null;});
  }
  return request;
 };
}

function node(tag,text,cls){
 const n=document.createElement(tag);
 if(cls)n.className=cls;
 if(text!=null)n.textContent=text;
 return n;
}
function button(text,click,cls){
 const n=node('button',text,cls);n.type='button';n.onclick=click;return n;
}
function parts(parent,values){
 for(const value of values.filter(Boolean)){
  if(parent.childNodes.length)parent.append(' · ');
  parent.append(node('span',value));
 }
 return parent;
}
function metric(label,value){
 const n=node('span',null,'pp-metric');
 n.append(node('small',label),node('strong',number(value)));
 return n;
}
function eventRow(e,open){
 const row=button(null,()=>open({event:e.id}),'pp-event');
 const date=node('span',null,'pp-date'),seat=node('span',null,'pp-seat'),score=node('span',null,'pp-score');
 const when=new Date(e.date+'T12:00:00Z');
 const day=Number.isFinite(+when)?when.toLocaleDateString(locale(),{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):e.date;
 date.append(node('strong',modes[e.mode]),parts(node('small'),[day,e.time]));
 const role={start:'Starter',sub:'Substitute'}[e.lane];
 const assignment=node('strong');
 if(e.team){
  assignment.append(node('span','Team'),' '+e.team);
  if(role)assignment.append(' · ',node('span',role));
 }else assignment.append(node('span','Registered'));
 seat.append(assignment);
 const [,code,num]=/^([a-z]+)(\d*)$/.exec(e.place||'')||[];
 const place=parts(node('small'),[roles[e.role],locations[code]]);
 if(num&&locations[code])place.append(' '+num);
 if(place.childNodes.length)seat.append(place);
 const state=statuses[e.presence]||(e.status==='done'?'Unconfirmed':e.status==='locked'?'Locked':'Planning');
 const pill=node('span',e.conflict?'Review':state,'pp-state');
 pill.dataset.state=e.conflict?'review':e.presence||'';
 score.append(node('strong',number(e.score)),node('small',outcomes[e.outcome]||''));
 row.append(date,seat,pill,score,node('span','›','pp-arrow'));
 return row;
}
export function participation(events){
 const finished=events.filter(e=>e.status==='done'&&!e.conflict);
 const played=finished.filter(e=>e.presence==='attended');
 const noShows=finished.filter(e=>e.presence==='noShow').length;
 const confirmed=played.length+noShows;
 return {
  rate:confirmed?Math.round(played.length*100/confirmed):null,confirmed,
  starters:finished.filter(e=>e.lane==='start').length,
  subs:finished.filter(e=>e.lane==='sub').length,
  wins:played.filter(e=>e.outcome==='win').length,
  losses:played.filter(e=>e.outcome==='loss').length,
  scores:finished.filter(e=>Number.isFinite(e.score)).slice(0,10).reverse()
 };
}
function dashboard(rows,open){
 const s=summary(rows),p=participation(rows);
 const board=node('div',null,'pp-board'),attendance=node('div',null,'pp-attendance'),scores=node('div',null,'pp-performance');
 const ring=node('strong',p.rate==null?'—':number(p.rate)+'%','pp-ring');
 ring.style.setProperty('--rate',(p.rate||0)+'%');
 const details=node('div');
 details.append(node('strong','Attendance rate'),parts(node('small'),['Attended',number(s.attended)]),
  parts(node('small'),['No-show',number(s.absent)]));
 attendance.append(ring,details);
 const stats=node('div',null,'pp-numbers');
 stats.append(metric('Average score',s.average),metric('Best score',s.best));
 scores.append(stats,parts(node('small'),['Recorded scores',number(s.scored)]));
 if(p.scores.length){
  const chart=node('div',null,'pp-chart');
  for(const e of p.scores){
   const bar=button(null,()=>open({event:e.id}));
   bar.dataset.mode=e.mode;
   bar.title=[modes[e.mode],e.date,number(e.score)].join(' · ');
   bar.setAttribute('aria-label',bar.title);
   bar.style.setProperty('--height',Math.max(4,s.best?e.score*100/s.best:0)+'%');
   const label=node('span',e.mode==='desert'?'DS':'CS');label.translate=false;
   bar.append(label);chart.append(bar);
  }
  scores.append(chart);
 }
 const counts=node('div',null,'pp-counts');
 for(const [label,value] of [['Starter',p.starters],['Substitute',p.subs],['Wins',p.wins],['Losses',p.losses]])counts.append(metric(label,value));
 board.append(attendance,scores,counts);
 return board;
}
function display(root,data,options){
 const {overview,open}=options;
 const events=data.events.filter(e=>Object.hasOwn(modes,e.mode));
 const empty=data.uid?'No events yet':'No linked PvP player';
 if(overview){
  const link=button(null,overview,'pp-link');
  link.append(node('strong','Canyon/Desert Storm'));
  if(events.some(e=>e.status==='done'&&!e.conflict)){
   const s=summary(events);
   link.append(metric('Attended',s.attended),metric('No-show',s.absent),metric('Average score',s.average));
  }else link.append(node('small',events.some(e=>e.conflict)?'Review':events.length?'Upcoming':empty));
  link.append(node('span','Explore →','pp-more'));root.replaceChildren(link);return;
 }
 const tools=node('div',null,'pp-tools'),filters=node('div',null,'pp-filters'),panel=node('div');
 let active=options.active||'';
 const select=mode=>{
  active=mode;
  for(const b of filters.children)b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
  const rows=events.filter(e=>!mode||e.mode===mode);
  panel.replaceChildren();
  if(!rows.length){panel.append(node('p',empty));return;}
  panel.append(dashboard(rows,open));
  if(rows.some(e=>e.conflict))panel.append(node('p','Overlapping events are excluded from totals.','pp-warning'));
  const controls=node('div',null,'pp-history-tools'),search=node('input');
  search.type='search';search.placeholder='Search events';search.setAttribute('aria-label','Search events');
  controls.append(parts(node('small'),['Server time','UTC−2']),search);panel.append(controls);
  const groups=[];
  for(const [label,completed] of [['Upcoming',false],['History',true]]){
   const group=rows.filter(e=>(e.status==='done')===completed);
   if(!group.length)continue;
   if(!completed)group.reverse();
   const header=node('h3',label),items=[];
   panel.append(header);
   for(const e of group){
    const item=eventRow(e,open);item.dataset.mode=e.mode;panel.append(item);
    items.push({item,keywords:[e.date,e.mode,e.mode==='desert'?'ds':'cs',e.team,e.score].join(' ')});
   }
   groups.push({header,items});
  }
  const none=node('p','No results');none.hidden=true;panel.append(none);
  search.oninput=()=>{
   const terms=search.value.trim().toLocaleLowerCase().split(/\s+/);
   for(const {header,items} of groups){
    for(const {item,keywords} of items){
     const text=(keywords+' '+item.textContent).toLocaleLowerCase();
     item.hidden=!terms.every(t=>text.includes(t));
    }
    header.hidden=items.every(({item})=>item.hidden);
   }
   none.hidden=groups.some(({header})=>!header.hidden);
  };
 };
 for(const [mode,label] of Object.entries({'':'All events',...modes})){
  const b=button(label,()=>select(mode));b.dataset.mode=mode;filters.append(b);
 }
 if(events.length)tools.append(filters);
 if(data.uid)tools.append(button('Statistics',()=>open({player:data.uid})));
 tools.append(button('Refresh',()=>renderProfile(root,{...options,active},true)));
 root.replaceChildren(tools);
 if(options.aliases?.length){
  const names=node('small',null,'pp-nicknames'),value=node('span',options.aliases.join(' · '));
  value.translate=false;names.append(node('strong','Nicknames / aliases'),value);root.append(names);
 }
 root.append(panel);select(active);
}
export async function renderProfile(root,options,refresh=false){
 root.className='pp-profile';
 root.replaceChildren(node('small','Loading…'));
 try{
  const data=await options.read(refresh);
  if(root.isConnected)display(root,data,options);
 }catch{
  root.replaceChildren(node('small','Canyon/Desert Storm'),button('Try Again',()=>renderProfile(root,options,true)));
 }
}
