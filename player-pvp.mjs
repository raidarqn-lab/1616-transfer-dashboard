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
function display(root,data,options){
 const {overview,open}=options;
 const events=data.events.filter(e=>Object.hasOwn(modes,e.mode));
 const empty=data.uid?'No events yet':'No linked PvP player';
 if(overview){
  const link=button(null,overview,'pp-link');
  link.append(node('strong','PvP Events'));
  if(events.some(e=>e.status==='done'&&!e.conflict)){
   const s=summary(events);
   link.append(metric('Attended',s.attended),metric('No-show',s.absent),metric('Average score',s.average));
  }else link.append(node('small',events.some(e=>e.conflict)?'Review':events.length?'Upcoming':empty));
  link.append(node('span','Explore →','pp-more'));root.replaceChildren(link);return;
 }
 const tools=node('div',null,'pp-tools'),filters=node('div',null,'pp-filters'),panel=node('div');
 const select=mode=>{
  for(const b of filters.children)b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
  const rows=events.filter(e=>!mode||e.mode===mode);
  panel.replaceChildren();
  if(!rows.length){panel.append(node('p',empty));return;}
  const s=summary(rows),stats=node('div',null,'pp-stats');
  stats.append(metric('Attended',s.attended),metric('No-show',s.absent),metric('Average score',s.average),metric('Best score',s.best));
  panel.append(stats,parts(node('p',null,'pp-hint'),['Recorded scores',String(s.scored),'Server time']));
  if(rows.some(e=>e.conflict))panel.append(node('p','Overlapping events are excluded from totals.','pp-warning'));
  for(const [label,completed] of [['Upcoming',false],['History',true]]){
   const group=rows.filter(e=>(e.status==='done')===completed);
   if(!group.length)continue;
   if(!completed)group.reverse();
   panel.append(node('h3',label));
   for(const e of group)panel.append(eventRow(e,open));
  }
 };
 for(const [mode,label] of Object.entries({'':'All events',...modes})){
  const b=button(label,()=>select(mode));b.dataset.mode=mode;filters.append(b);
 }
 if(events.length)tools.append(filters);
 if(data.uid)tools.append(button('Statistics',()=>open({player:data.uid})));
 tools.append(button('Refresh',()=>renderProfile(root,options,true)));
 root.replaceChildren(tools,panel);select('');
}
export async function renderProfile(root,options,refresh=false){
 root.className='pp-profile';
 root.replaceChildren(node('small','Loading…'));
 try{
  const data=await options.read(refresh);
  if(root.isConnected)display(root,data,options);
 }catch{
  root.replaceChildren(node('small','PvP Events'),button('Try Again',()=>renderProfile(root,options,true)));
 }
}
