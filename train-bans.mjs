// Match the scheduler's half-open award windows. Rotation membership comes
// from the same projected queue used by the selected week's regular seats.
import {validDate} from './member-absences-core.mjs?v=server-utc2-1';
import {penaltyReason} from './hub-eligibility.mjs?v=1';
const shift=(d,n)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10);
export function trainRestrictions({data,week,rotationQueue=[]}){
 if(!validDate(week))return [];
 const end=shift(week,7),nextEnd=shift(week,14),players=new Map(data.players.map(p=>[String(p.key),p])),result=new Map();
 function find(key){
  const id=String(key),p=players.get(id);
  if(!p||!p.name)return;
  if(!result.has(id))result.set(id,{key:p.key,name:p.name,bans:[],rotation:null});
  return result.get(id);
 }
 for(const b of data.awardBans||[]){
  if(!validDate(b.start)||!validDate(b.end)||b.start>=b.end||b.end<=week||b.start>=nextEnd||b.active===false)continue;
  const start=b.award==='top-vs'?[week,end].find(d=>d>=b.start&&d<b.end):b.start;
  if(!start)continue;
  const item=find(b.playerKey);
  if(!item)continue;
  const reasons=new Map();
  for(const i of b.incidents||[]){
   const date=i.incidentOn||i.date;
   if(validDate(date))reasons.set(date+'|'+i.reason,{date,reason:penaltyReason(i.reason)});
  }
  item.bans.push({next:start>=end,start:b.start,end:b.end,through:shift(b.end,-1),scope:b.award==='top-vs'?'Top VS':'All awards',
   reason:penaltyReason(b.reason),incidents:[...reasons.values()].sort((a,b)=>a.date.localeCompare(b.date))});
 }
 for(const [index,p] of rotationQueue.entries()){
  const move=p.holdOver;
  if(move?.policy!=='eligibility'||!validDate(move.date)||move.date>=end)continue;
  const item=find(p.key);
  if(item)item.rotation={position:index+1,date:move.date,incidentOn:move.incidentOn,reason:penaltyReason(move.reason)};
 }
 // Repeated violation weeks renew the same restriction. Show one return
 // date for contiguous windows while retaining each contributing incident.
 for(const item of result.values()){
  const merged=[];
  for(const ban of item.bans.sort((a,b)=>a.scope.localeCompare(b.scope)||a.start.localeCompare(b.start))){
   const prior=merged.at(-1);
   if(prior&&prior.scope===ban.scope&&prior.end>=ban.start){
    if(prior.end<ban.end){prior.end=ban.end;prior.through=ban.through;}
    const evidence=b=>b.incidents.length?b.incidents:[{date:b.start,reason:b.reason}];
    prior.incidents=[...new Map([...evidence(prior),...evidence(ban)].map(i=>[i.date+'|'+i.reason,i])).values()];
   }else merged.push(ban);
  }
  item.bans=merged;
 }
 return [...result.values()].sort((a,b)=>Number(!!b.bans.length)-Number(!!a.bans.length)||a.name.localeCompare(b.name));
}
function el(tag,...children){
 const n=document.createElement(tag);n.append(...children);return n;
}
function raw(value){
 const n=el('bdi',String(value));n.translate=false;return n;
}
function button(label,fn){
 const b=el('button',label);b.type='button';b.className='eq-button';b.onclick=fn;return b;
}
function line(name,value){
 return el('div',el('span',name),raw(value));
}
export function mountTrainBans(host,context){
 const {data,openPlayer}=context;
 if(!Array.isArray(data?.players))return;
 const rows=trainRestrictions(context),section=el('section');
 section.className='eq train-restrictions';
 const header=el('header',el('strong','Train penalties'),raw(rows.length));
 if(!Array.isArray(data.awardBans)||!Array.isArray(data.rotationPenalties)){
  header.lastChild.remove();header.append(el('small','Unavailable'));
 }else if(!rows.length)header.append(el('small','No active bans'));
 section.append(header);
 const list=el('div');list.className='eq-people';
 for(const entry of rows){
  const trigger=button(raw(entry.name),()=>open(entry));
  trigger.setAttribute('aria-haspopup','dialog');
  if(entry.bans.length){
   const scope=el('span','Awards Train');
   if(entry.bans.every(b=>b.next))scope.append(' · ',el('span','Next week'));
   trigger.append(scope);
  }
  if(entry.rotation)trigger.append(el('span','Train rotation'),raw('#'+entry.rotation.position));
  list.append(trigger);
 }
 if(rows.length>8){
  const search=el('input');search.type='search';search.placeholder='Search players';search.setAttribute('aria-label','Search players');
  const controls=el('div');controls.className='eq-train-tools';
  const buttons=Array.from(list.children);
  const empty=el('small','No results');list.append(empty);
  let expanded=false;
  const toggle=button('Show more',()=>{
   expanded=!expanded;
   if(!expanded)search.value='';
   show();
  });
  function show(){
   const needle=search.value.trim().normalize('NFKC').toLowerCase();
   const visible=expanded||!!needle;
   list.hidden=!visible;toggle.textContent=visible?'Show less':'Show more';
   toggle.setAttribute('aria-expanded',String(visible));
   let matches=0;
   buttons.forEach((b,i)=>{
    b.hidden=!!needle&&!rows[i].name.normalize('NFKC').toLowerCase().includes(needle);
    if(!b.hidden)matches++;
   });
   empty.hidden=matches>0;list.scrollTop=0;
  }
  search.oninput=()=>{if(search.value.trim())expanded=true;show();};
  controls.append(search,toggle);section.append(controls);show();
 }
 if(rows.length)section.append(list);
 host.append(section);
 function open(entry){
  const dialog=el('dialog'),dismiss=()=>dialog.close(),heading=el('h2',raw(entry.name));
  heading.id='train-ban-player';dialog.className='eq train-restriction';
  dialog.setAttribute('aria-labelledby',heading.id);
  dialog.onclose=()=>dialog.remove();
  dialog.append(el('header',heading,button('Close',dismiss)));
  for(const ban of entry.bans){
   const group=el('section',el('h3','Awards Train'),line(ban.scope,ban.start+' – '+ban.through),line('First eligible date',ban.end));
   if(ban.incidents.length){
    for(const i of ban.incidents)group.append(line(i.reason,i.date));
   }else group.append(el('p',ban.reason));
   dialog.append(group);
  }
  if(entry.rotation){
   const m=entry.rotation;
   const group=el('section',el('h3','Alliance Rotation Train'),line('Position',m.position),line('Start date',m.date));
   group.append(validDate(m.incidentOn)?line(m.reason,m.incidentOn):el('p',m.reason));
   dialog.append(group);
  }
  if(openPlayer)dialog.append(button('Player profile',()=>{dismiss();openPlayer({name:entry.name,key:entry.key},true);}));
  section.append(dialog);dialog.showModal();
 }
}
